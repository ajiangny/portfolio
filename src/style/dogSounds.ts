/**
 * dogSounds.ts — Chanel's and Coco's voices
 *
 * A bark each (ElevenLabs) and the talking: the spoken alphabet from Burrow &
 * Blade, all 26 letters end to end in one file, played a letter at a time
 * (about/dogBabble.ts) and pitched for each dog. They go through sfx.ts, so the
 * sound switch and the Effects volume cover them; nothing loads with it off.
 */
import { babble } from '../components/about/dogBabble'
import { output } from './sfx'

export type Voice = 'chanel' | 'coco'
const LETTER_S = 3969 / 22050
/** Pitch, letters a second, and how loud a bark is. */
export const VOICES: Record<Voice, { pitch: number; rate: number; bark: number }> = {
  chanel: { pitch: 1.25, rate: 17, bark: 1 },
  coco: { pitch: 2.1, rate: 23, bark: 0.7 },
}

const files = new Map<string, Promise<AudioBuffer | null>>()
function load(ctx: AudioContext, name: string) {
  let f = files.get(name)
  if (!f) {
    f = fetch(`/audio/dogs/${name}.wav`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => ctx.decodeAudioData(b))
      .catch(() => { files.delete(name); return null })
    files.set(name, f)
  }
  return f
}

/** Fetched ahead, so the first one isn't late. */
export function warmDogs() {
  const o = output()
  if (o) for (const n of ['chanel', 'coco', 'voice']) void load(o.ctx, n)
}

function play(o: NonNullable<ReturnType<typeof output>>, buffer: AudioBuffer, at: number, rate: number, loud: number, from = 0, long?: number) {
  const src = o.ctx.createBufferSource()
  const gain = o.ctx.createGain()
  src.buffer = buffer
  src.playbackRate.value = rate
  gain.gain.value = loud
  src.connect(gain).connect(o.out)
  src.start(at, from, long)
  return src
}

export function bark(v: Voice) {
  const o = output()
  if (!o) return
  const asked = o.ctx.currentTime
  void load(o.ctx, v).then((b) => {
    if (b && o.ctx.currentTime - asked < 0.15) play(o, b, 0, 0.95 + Math.random() * 0.1, VOICES[v].bark)
  })
}

/** Says a line, `soft` if nobody asked; returns how to cut it off. */
export function speak(v: Voice, text: string, soft = false) {
  const o = output()
  if (!o) return () => {}
  const start = o.ctx.currentTime + 0.03
  const { pitch, rate } = VOICES[v]
  let sounds: AudioBufferSourceNode[] = []
  let cut = false
  void load(o.ctx, 'voice').then((b) => {
    if (!b || cut) return
    for (const { slot, clip, semis, loud } of babble(text)) {
      const at = start + slot / rate
      if (at < o.ctx.currentTime) continue // it was still loading
      sounds.push(play(o, b, at, pitch * 2 ** ((semis + Math.random() * 2 - 1) / 12), (soft ? 0.4 : 0.8) * loud, clip * LETTER_S, LETTER_S - 0.004))
    }
  })
  return () => { cut = true; for (const s of sounds) s.stop(); sounds = [] }
}
