/**
 * music.ts — the site's background music (public/audio/bgm.mp3)
 *
 * Follows the sound switch in style/sfx: Sound on fades the track in, Sound
 * off fades it out. While the Spotify player is playing the track steps
 * aside (duck), and fades back in when Spotify stops, so the two never play
 * over each other. Every start, stop and loop seam is a gain ramp through
 * Web Audio (an <audio>'s own volume is read-only on iOS), so nothing cuts
 * in or out abruptly. It also fades out while the tab is in the background.
 *
 * Holds the one music volume, remembered, for this track and the Spotify player
 * alike: the slider in the nav's Settings and the one on the player are the same.
 * (Effects have theirs in sfx.)
 */
import { isSoundOn, onSoundChange, setSound } from './sfx'

const SRC = '/audio/bgm.mp3'
// Gains at full volume. The track measures about 1 dB louder than the typical
// preview clip, so with these the two play equally loud.
const LEVEL = 0.54
export const CLIP_LEVEL = 0.6

/** Quiet, so nobody is startled; what a visitor sets themselves is remembered. */
export const START_VOLUME = 0.25

/** A volume that is remembered and can be followed. */
function createVolume(key: string) {
  let value = START_VOLUME
  try {
    const v = parseFloat(localStorage.getItem(key) ?? '')
    if (v >= 0 && v <= 1) value = v
  } catch { /* storage blocked */ }
  const listeners = new Set<(v: number) => void>()
  return {
    get: () => value,
    set(v: number) {
      value = Math.max(0, Math.min(1, v))
      try { localStorage.setItem(key, String(value)) } catch { /* ignore */ }
      listeners.forEach((fn) => fn(value))
    },
    subscribe(fn: (v: number) => void) {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
  }
}
export const musicVolume = createVolume('riot-music-volume')

const level = () => LEVEL * musicVolume.get()
const FADE_IN = 1.6     // s
const FADE_OUT = 0.9    // s
const SEAM = 2.5        // s faded out before the end and back in after the loop

let el: HTMLAudioElement | null = null
let ctx: AudioContext | null = null
let gain: GainNode | null = null
let stopTimer: number | undefined
let ducked = false // the Spotify player is playing
let held = false   // only the player turned the sound on, so only it plays
let away = false   // the tab is in the background

function setup() {
  if (el) return true
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return false
  el = new Audio(SRC)
  el.preload = 'auto'
  ctx = new AC()
  gain = ctx.createGain()
  gain.gain.value = 0
  ctx.createMediaElementSource(el).connect(gain).connect(ctx.destination)

  // Manual loop so the seam can fade: dip before the end, restart, rise.
  el.addEventListener('timeupdate', () => {
    if (!el || !el.duration || el.paused) return
    if (el.duration - el.currentTime < SEAM && !seamOut) {
      seamOut = true
      ramp(0, SEAM * 0.9)
    }
  })
  el.addEventListener('ended', () => {
    if (!el) return
    seamOut = false
    el.currentTime = 0
    if (wanted()) { void el.play().catch(() => {}); ramp(level(), FADE_IN) }
  })
  return true
}
let seamOut = false

function ramp(to: number, secs: number) {
  if (!ctx || !gain) return
  const t = ctx.currentTime
  gain.gain.cancelScheduledValues(t)
  gain.gain.setValueAtTime(gain.gain.value, t)
  gain.gain.linearRampToValueAtTime(to, t + secs)
}

const wanted = () => isSoundOn() && !ducked && !held && !away
const follow = () => { if (wanted()) fadeIn(); else fadeOut() }

/** Bring the music in (or keep it); safe to call repeatedly. */
function fadeIn() {
  if (!setup() || !el || !ctx) return
  window.clearTimeout(stopTimer)
  if (ctx.state === 'suspended') void ctx.resume()
  if (el.paused && seamOut) { el.currentTime = 0; seamOut = false } // stopped mid-seam
  if (el.paused) {
    // play() is refused without a recent gesture; retry on the next one.
    el.play().catch(() => armRetry())
  }
  if (!seamOut) ramp(level(), FADE_IN)
}

/** Fade to silence, then pause so the element stops decoding. */
function fadeOut() {
  if (!el) return
  ramp(0, FADE_OUT)
  window.clearTimeout(stopTimer)
  stopTimer = window.setTimeout(() => el?.pause(), FADE_OUT * 1000 + 50)
}

let retryArmed = false
function armRetry() {
  if (retryArmed) return
  retryArmed = true
  const go = () => {
    window.removeEventListener('click', go, true)
    window.removeEventListener('keydown', go, true)
    retryArmed = false
    // After the click's own handler (it may have just turned sound off).
    setTimeout(() => { if (wanted()) fadeIn() }, 0)
  }
  window.addEventListener('click', go, true)
  window.addEventListener('keydown', go, true)
}

/** Step aside while another player (Spotify) is playing. */
export function duck(on: boolean) {
  if (ducked === on) return
  ducked = on
  follow()
}

/** Is there anything to dance to? */
export const isMusicOn = () =>
  isSoundOn() && !away && musicVolume.get() > 0 && (ducked || (!!el && !el.paused && wanted()))

/** Pressing play on the player with the sound off turns it on, but only for the player. */
export function soundForPlayer() {
  if (isSoundOn()) return
  held = true
  setSound(true, true)
}

/** Start following the sound switch; call once at app start. */
export function installMusic() {
  if (isSoundOn()) fadeIn()
  const offSound = onSoundChange((on) => { if (!on) held = false; follow() })
  const offVolume = musicVolume.subscribe(() => {
    // Drags glide to the new level instead of stepping.
    if (wanted() && el && !el.paused && !seamOut) ramp(level(), 0.12)
  })
  const onVisibility = () => { away = document.hidden; follow() }
  document.addEventListener('visibilitychange', onVisibility)
  return () => { offSound(); offVolume(); document.removeEventListener('visibilitychange', onVisibility) }
}
