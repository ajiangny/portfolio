// arrival.ts — when each part of Gallery → Contact happens
//
// `k` runs 0..1 over the one screen of scroll in which Contact forms over the
// Gallery, which stays where it is: its prints come apart from the top row down
// (PrintWall.tsx), their dots fall and land as the dots of the camp, from the
// ground up (projects/frameDots.ts, campScene.ts), and then the fire catches.
import { BREAK_LEN, FLIGHT } from '../projects/arrival'

const through = (v: number, from: number, to: number) => Math.max(0, Math.min(1, (v - from) / (to - from)))

/** k, from where Contact's box, a screen high, is. Below 0 before, 1 once it is there. */
export const contactAt = (box: { top: number; height: number }) => 1 - box.top / box.height

/** The Gallery's hint, and the phone's name and counter: first to go. */
export const hintLeft = (k: number) => 1 - through(k, 0, 0.05)

/** When a print starts to come apart: `y` is its middle, 0 the top of the screen .. 1. */
export const printStart = (y: number) => 0.03 + 0.17 * Math.max(0, Math.min(1, y))
/** What is left of the picture, then of its grains, then of its outline. */
export const printLeft = (k: number, y: number) => {
  const s = printStart(y)
  return { fill: 1 - through(k, s, s + 0.1), form: 1 - through(k, s + 0.05, s + 0.2), line: 1 - through(k, s + 0.04, s + 0.14) }
}

/** The dots take this much longer to the top of the sky than to the ground. */
export const SWEEP = [0.72, 1.12]
export const ALL_LANDED = printStart(1) + BREAK_LEN + FLIGHT * SWEEP[1]

/** The camp itself, coming up under the dots that have landed: `up` 0 the ground .. 1 the top of the screen. */
export const FORM = { FROM: 0.42, UP: 0.2, LEN: 0.24 }
export const campFormed = (k: number, up: number) => through(k, FORM.FROM + FORM.UP * up, FORM.FROM + FORM.UP * up + FORM.LEN)
/** By day the light ground comes up under it (RISE_GLSL in projects/arrival.ts). */
export const dayRise = (k: number) => through(k, 0.26, 0.74)
/** The fire, 0 cold logs .. 1. */
export const fireLit = (k: number) => through(k, 0.84, 0.99)
/** The words: the heading, the email, the links. */
export const wordsFormed = (k: number, n: number) => through(k, 0.72 + 0.04 * n, 0.9 + 0.04 * n)
