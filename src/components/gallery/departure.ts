// departure.ts — when each part of Work → Gallery → Contact happens
//
// `k` runs 0..1 over the one screen of scroll in which the Gallery comes up over
// Work, which stays where it is: its type dissolves (Projects.tsx), the light ground
// drains away from the top (shaders.ts), the lines break into dots that settle round
// the prints (frameDots.ts), and each print gathers and fills (PrintWall.tsx).
// It is About → Work (projects/arrival.ts) told backwards.
import type { Rest } from '../../hooks/useRestSnap'
import { BREAK_LEN, FLIGHT } from '../projects/arrival'

const through = (v: number, from: number, to: number) => Math.max(0, Math.min(1, (v - from) / (to - from)))

/** How tall the Gallery is, in screens: one to arrive at, and a little to stay in. */
export const GALLERY_SCREENS = { DESKTOP: 1.6, PHONE: 1.25 }
export const galleryScreens = (phone: boolean) => (phone ? GALLERY_SCREENS.PHONE : GALLERY_SCREENS.DESKTOP)

/** k, from where the Gallery's box is on screen. Below 0 before, above 1 once it is there. */
export const departureOf = (box: { top: number; height: number }, phone: boolean) => 1 - box.top / (box.height / galleryScreens(phone))
/** 0..1 as Contact comes up. */
export const exitOf = (box: { bottom: number; height: number }, phone: boolean) => 1 - box.bottom / (box.height / galleryScreens(phone))

/** Where the page looks finished, in k: the end of Work, the Gallery, and Contact. */
export const restsFor = (phone: boolean): Rest[] => {
  const leaves = galleryScreens(phone)
  return [
    { from: -99, to: 0.03, at: 0 },
    { from: 0.985, to: leaves + 0.02, at: 1, back: leaves - 0.03 },
    { from: leaves + 0.99, to: 99, at: leaves + 1 },
  ]
}

/** How much of the light ground is left. */
export const light = (k: number) => 1 - through(k, 0.16, 0.66)
/** Work's type, the nth line of it on screen. */
export const typeLeft = (k: number, n: number) => 1 - through(k, 0.05 + Math.min(n, 7) * 0.01, 0.18 + Math.min(n, 7) * 0.01)
/** The nth line on screen. */
export const lineLeft = (k: number, n: number) => 1 - through(k, 0.1 + Math.min(n, 6) * 0.015, 0.24 + Math.min(n, 6) * 0.015)

/** When the last dot has landed on a print: the middle ones first. `far` 0..1 (wallGrid.ts). */
export const landed = (far: number) => 0.72 + 0.08 * far
/** The same for frameDots.ts, whose clock runs the other way: from the prints to the lines. */
export const leaveStart = (far: number) => 1 - landed(far)
export const DOTS_FROM = 1 - (leaveStart(0) + BREAK_LEN + FLIGHT)

/** The line round a print: bright where the dots land, quiet once the print fills it. */
export const outlineAt = (k: number, far: number) => through(k, landed(far) - BREAK_LEN, landed(far)) * (0.85 - 0.55 * fillAt(k, far))
/** Its grains, 0 loose .. 1 in place, and then the picture itself. */
export const formAt = (k: number, far: number) => through(k, 0.58 + 0.08 * far, 0.8 + 0.08 * far)
export const fillAt = (k: number, far: number) => through(k, 0.73 + 0.08 * far, 0.91 + 0.08 * far)

/** The slider's print has no grains of its own: it comes in as the dots land. */
export const sliderAt = (k: number) => through(k, 0.56, 0.9)

const GONE = 0.62
/** The clock on the way out: k run back from 1 to where nothing is left of the prints. */
export const leaving = (exit: number) => 1 - through(exit, 0.04, GONE) * 0.45
