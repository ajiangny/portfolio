/**
 * previewPlayer.ts — plays Spotify's 30-second clips on the page itself
 *
 * Without a login Spotify only plays these clips anyway; playing them here
 * instead of in its embed gives them a volume, and fades instead of cuts. Same
 * interface as the embed and the SDK (SpotifyCard.tsx). Through Web Audio,
 * because an <audio>'s own volume is read-only on iOS.
 */
import { CLIP_LEVEL, loudness } from '../../style/music'
import type { PlaybackData } from './spotifySdk'

const IN_S = 0.35
const OUT_S = 0.25

export function createPreviewPlayer(clips: Map<string, string>, startVolume: number, on: { update: (d: PlaybackData) => void; error: () => void }) {
  const el = new Audio()
  el.crossOrigin = 'anonymous'
  el.preload = 'metadata'
  let ctx: AudioContext | null = null
  let gain: GainNode | null = null
  let volume = startVolume
  let playing = false
  let stop: number | undefined

  const emit = () => on.update({ position: el.currentTime * 1000, duration: (el.duration || 0) * 1000, isPaused: !playing })
  const ramp = (to: number, s: number) => {
    if (!ctx || !gain) return
    const t = ctx.currentTime
    gain.gain.cancelScheduledValues(t)
    gain.gain.setValueAtTime(gain.gain.value, t)
    gain.gain.linearRampToValueAtTime(to, t + s)
  }
  const halt = () => { playing = false; emit() }

  const play = () => {
    if (!ctx) {
      ctx = new AudioContext()
      gain = ctx.createGain()
      gain.gain.value = 0
      ctx.createMediaElementSource(el).connect(gain).connect(ctx.destination)
    }
    void ctx.resume()
    window.clearTimeout(stop)
    playing = true
    // An interrupted play() (the next song was picked) also rejects; only a refusal stops.
    el.play().catch((e: Error) => { if (e.name === 'NotAllowedError') halt() })
    ramp(CLIP_LEVEL * loudness(volume), IN_S)
    emit()
  }
  const pause = () => {
    ramp(0, OUT_S)
    window.clearTimeout(stop)
    stop = window.setTimeout(() => el.pause(), OUT_S * 1000)
    halt()
  }

  el.addEventListener('timeupdate', emit)
  el.addEventListener('loadedmetadata', emit)
  el.addEventListener('ended', halt)
  el.addEventListener('error', () => { if (el.src) { halt(); on.error() } })

  return {
    instant: true,
    loadUri(uri: string) {
      const src = clips.get(uri)
      window.clearTimeout(stop)
      if (src) el.src = src
      else on.error()
    },
    play,
    togglePlay() { if (playing) pause(); else play() },
    seek(seconds: number) { el.currentTime = seconds; emit() },
    setVolume(v: number) {
      volume = v
      if (playing) ramp(CLIP_LEVEL * loudness(v), 0.08)
    },
    destroy() {
      window.clearTimeout(stop)
      el.pause()
      el.removeAttribute('src')
      void ctx?.close()
    },
  }
}
