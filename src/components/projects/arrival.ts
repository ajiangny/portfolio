// arrival.ts — when each part of About → Projects happens
//
// `k` runs 0..1 over the one screen of scroll in which Projects comes up over
// About, which stays where it is: its frames break into dots (AboutBento), the
// dark ground turns to bone from the bottom up (shaders.ts), the dots settle
// along the list's lines (Handoff.tsx), and the type forms on them (Projects).

import { screenHeight } from '../../style/screen.ts'

const through = (v: number, from: number, to: number) => Math.max(0, Math.min(1, (v - from) / (to - from)))

/** Screens of scroll per unit of About's progress. */
export const UNIT = 6
/** The progress at which About starts to turn into Projects on desktop, a short scroll after
 *  the page has come to rest at 0.45. On phones it is wherever the page ends (`phoneEnd`). */
export const ABOUT_END = 0.52
/** How many screens tall About is on desktop. The last one is the one Projects comes up over. */
export const ABOUT_SCREENS = 1 + ABOUT_END * UNIT

// Phones: from the art wall to the finished page in fewer screens, and then the page scrolls like any other.
const QUICK = { FROM: 0.115, TO: 0.39, SCREENS: 0.8 }
const LANDED = QUICK.FROM * UNIT + QUICK.SCREENS
/** Phones: how many screens the tiles hold still for, while the photo comes to its place. */
export const HOLD = LANDED + 0.06
/** About's progress, so many screens past its top. Below 0 the Hero is still leaving. */
export const progressAt = (screens: number, phone: boolean) => {
  if (!phone || screens <= QUICK.FROM * UNIT) return screens / UNIT
  if (screens < LANDED) return QUICK.FROM + (QUICK.TO - QUICK.FROM) * (screens - QUICK.FROM * UNIT) / QUICK.SCREENS
  return QUICK.TO + (screens - LANDED) / UNIT
}
/** The other way round. */
export const screensAt = (p: number, phone: boolean) => {
  if (!phone || p <= QUICK.FROM) return p * UNIT
  if (p < QUICK.TO) return QUICK.FROM * UNIT + QUICK.SCREENS * (p - QUICK.FROM) / (QUICK.TO - QUICK.FROM)
  return LANDED + (p - QUICK.TO) * UNIT
}
/** Phones: how many screens the last tile stays put before the page turns into Projects, so that a flick doesn't run past it. */
export const DWELL = 0.35
/** Phones: how tall About is, in px, with a column of tiles this tall. */
export const phoneHeight = (column: number, screen: number) => (HOLD + DWELL) * screen + column
/** Phones: ABOUT_END, there. The last tile has been all on screen for DWELL. */
export const phoneEnd = (column: number, screen: number) => progressAt(phoneHeight(column, screen) / screen - 1, true)

/** Upright phones: where each of its two screens of tiles stands still, from and to, in progress. `second`:
 *  px from the column's top to the second one's, more than a screen if the first doesn't fit. */
export const phoneStops = (column: number, second: number, screen: number) => ({
  one: [progressAt(HOLD, true), progressAt(HOLD + Math.max(0, second / screen - 1), true)],
  two: [Math.min(progressAt(HOLD + second / screen, true), phoneEnd(column, screen)), phoneEnd(column, screen)],
})

/** k, from where About's box is on screen. Below 0 and above 1 outside the transition. */
export const arrivalOf = (about: { bottom: number; height: number }, phone: boolean, screen = phone ? screenHeight() : about.height / ABOUT_SCREENS) => 1 - about.bottom / screen

/** One swipe that comes in this far stops at the section that is arriving, for this long at most
 *  (hooks/useCatch.ts): Projects here, and the Gallery after it. */
export const CATCH = { AT: 0.7, MS: 900 }

/** When a tile starts to break up: the outer ones first. In the order of `turn` (AboutBento.tsx). */
const TILES = [0.08, 0.02, 0.06, 0.03, 0.14, 0.11, 0]
const PHOTO = 0.17
export const BREAK_LEN = 0.17
/** `turn` -1 is the photo. */
export const breakStart = (turn: number) => (turn < 0 ? PHOTO : TILES[turn])
/** 0 whole .. 1 all dots. */
export const broken = (k: number, turn: number) => through(k, breakStart(turn), breakStart(turn) + BREAK_LEN)
export const ALL_BROKEN = PHOTO + BREAK_LEN

export const FLIGHT = 0.4 // from leaving a frame to landing on a line

const RISE = [0.2, 0.74]
/** How far the light ground has come up. */
export const rise = (k: number) => through(k, RISE[0], RISE[1])

/** How solid the nth line on screen is. */
export const lineSolid = (k: number, n: number) => through(k, 0.7 + Math.min(n, 6) * 0.02, 0.84 + Math.min(n, 6) * 0.02)

/** How far the type has formed: `n` 0 for the heading, then its text and the rows. */
export const typeFormed = (k: number, n: number) => {
  if (n === 0) return through(k, 0.58, 0.94) // large, so it takes its time
  const from = 0.62 + Math.min(n, 7) * 0.025
  return through(k, from, from + 0.18)
}

export interface Line { x: number; y: number; w: number }
export const MAX_LINES = 14

/** The lines the dots go to: those that will be on screen once Projects has arrived. */
export function linesFor(rules: { left: number; top: number; width: number }[], k: number, screen: number): Line[] {
  const rest = (1 - k) * screen // still to come up
  return rules
    .filter((r) => r.top - rest > 0 && r.top - rest < screen && r.width > 0)
    .slice(0, MAX_LINES)
    .map((r) => ({ x: r.left, y: r.top, w: r.width }))
}

// The front of the light ground, for both the background and the dots over it:
// p in css px from the top left, → 0 dark .. 1 light.
export const RISE_GLSL = `
float riseHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float riseNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(riseHash(i), riseHash(i + vec2(1.0, 0.0)), f.x), mix(riseHash(i + vec2(0.0, 1.0)), riseHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float riseAt(vec2 p, vec2 screen, float k) {
  vec2 n = p / screen.y;
  float rough = riseNoise(n * 3.1 + 7.0) * 0.65 + riseNoise(n * 9.0) * 0.35;
  return clamp((k * 1.72 - (1.0 - n.y) - rough * 0.32) / 0.36, 0.0, 1.0);
}
`
