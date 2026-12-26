// campNow.ts — the camp's sky, kept up to date for all that depend on it
//
// The scene and the words (Contact.tsx), the page's ground (FluidGradient.tsx) and the
// nav (SiteHeader.tsx). In development ?hour=14 in the address stands in for New York's clock,
// and ?day=60 lets a whole day go by in 60 seconds (from ?hour, or noon).
import { useSyncExternalStore } from 'react'
import { newYorkAt } from '../about/newYork'
import { lookAt, skyFor, type CampSky, type Look } from './campSky'

const EVERY_MS = 60_000
const TURN_S = 2.4 // for the words to go from ink to bone, or back, before someone who is there
const EASE_S = 1.2 // for the sky to follow the clock's steps

export interface Moment { sky: CampSky; at: Date; look: Look }

const query = new URLSearchParams(import.meta.env.DEV ? location.search : '')
const quick = Number(query.get('day')) || 0 // seconds to a day
const asked = query.get('hour') ?? (quick ? '12' : null)
const began = Date.now()

/** The time, or today at the hour asked for. */
function clock() {
  const now = new Date()
  if (!asked) return now
  const ny = newYorkAt(now)
  const is = (+ny.hour % 12) + (ny.half === 'PM' ? 12 : 0) + +ny.minute / 60
  return new Date(now.getTime() + (Number(asked) - is) * 36e5 + (quick ? (Date.now() - began) * (86400 / quick - 1) : 0))
}
function read(): Moment {
  const at = clock()
  const sky = skyFor(at)
  return { at, sky, look: lookAt(sky.up) }
}

let now = read()
let nightOnly = false
const listeners = new Set<() => void>()
function update() {
  const next = read()
  if (nightOnly) { next.sky = { ...next.sky, up: -90 }; next.look = lookAt(-90) }
  now = next
  listeners.forEach((l) => l())
}
let timer = 0
function subscribe(l: () => void) {
  listeners.add(l)
  if (listeners.size === 1) {
    update()
    timer = window.setInterval(update, quick ? 100 : EVERY_MS)
  }
  return () => {
    listeners.delete(l)
    if (!listeners.size) window.clearInterval(timer)
  }
}

export const campNow = () => now
export const useCampNow = () => useSyncExternalStore(subscribe, campNow)
/** Without WebGL2 there is only a picture of the night. */
export function keepNight() { if (!nightOnly) { nightOnly = true; update() } }

const unseen = () => document.documentElement.scrollHeight - window.scrollY > window.innerHeight * 2

// How much the words are ink, 0..1: that turns over by itself, once the paper is dark or light enough.
let ink = now.look.light ? 1 : 0
let last = 0
export function campInk(t = performance.now()) {
  const to = now.look.light ? 1 : 0
  const dt = Math.max(0, t - last) / 1000
  last = Math.max(last, t)
  ink = unseen() ? to : ink + Math.max(-dt / TURN_S, Math.min(dt / TURN_S, to - ink))
  return ink
}

// The look, between one reading of the clock and the next.
let up = now.sky.up
let shown = now.look
let seen = 0
export function campLook(t = performance.now()) {
  const dt = Math.max(0, t - seen) / 1000
  seen = Math.max(seen, t)
  if (up === now.sky.up) return shown
  up = unseen() || Math.abs(now.sky.up - up) < 0.002 ? now.sky.up : up + (now.sky.up - up) * (1 - Math.exp(-dt / (quick ? 0.15 : EASE_S)))
  return (shown = lookAt(up))
}
