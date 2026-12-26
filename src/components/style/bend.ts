// bend.ts — how the ripple going past moves a letter: for the page's own type (RippleText.tsx, projects/rippleWork.ts)

import { GRADIENT } from '../gradient/gradientConfig'
import { pulseSignal } from '../gradient/pulseSignal'
import { rippleAt } from '../gradient/ripple'

export const FRINGE = 0.45 // of the headings' colours, for type this small
const STILL = 0.05 // px of push that doesn't show
/** The colours a letter parts into, and how far along the split each lies: as SPECTRUM in gradient/three/shaders.ts. */
export const SPECTRUM = [
  [-1, 'rgb(255 178 74 / 0.6)'], [-0.5, 'rgb(255 92 38 / 0.85)'],
  [1, 'rgb(186 150 255 / 0.6)'], [0.5, 'rgb(48 116 255 / 0.85)'],
] as const

/** The push at a point of the screen, in px. */
export function pushAt(x: number, y: number) {
  const h = window.innerHeight
  const p = rippleAt(pulseSignal.now, x, y, window.innerWidth, h)
  const push = h * GRADIENT.PULSE_PUSH
  return { x: p.x * push, y: p.y * push }
}
/** Of a push, how far colours part. */
export const PART = (GRADIENT.PULSE_SPLIT / GRADIENT.PULSE_PUSH) * FRINGE * 1.3

export interface Bent { sx: number; sy: number; x: number; y: number }

/**
 * Bends a letter whose left edge, unbent, is at x, `wide` across, with its middle at y.
 * Without `fringe` its colours are left to the caller, who gets how it is bent.
 */
export function bendLetter(el: HTMLElement | SVGElement, x: number, y: number, wide: number, fringe = true): Bent | null {
  const a = pushAt(x, y)
  const b = pushAt(x + wide, y)
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  if (Math.hypot(mx, my) < STILL) { if (el.style.transform) el.style.transform = el.style.textShadow = ''; return null }
  // As wide and as tilted as the wave has it between the letter's two sides.
  const sx = Math.max(0.35, Math.min(1.8, 1 + (b.x - a.x) / (wide || 1)))
  const sy = Math.max(-1.2, Math.min(1.2, (b.y - a.y) / (wide || 1)))
  el.style.transform = `matrix(${sx.toFixed(3)}, ${sy.toFixed(3)}, 0, 1, ${mx.toFixed(2)}, ${my.toFixed(2)})`
  const bent = { sx, sy, x: mx, y: my }
  if (!fringe) return bent
  const ox = mx * PART
  const oy = my * PART
  el.style.textShadow = [1, 0, 3, 2].map((i) => `${(SPECTRUM[i][0] * ox).toFixed(2)}px ${(SPECTRUM[i][0] * oy).toFixed(2)}px ${SPECTRUM[i][1]}`).join(', ')
  return bent
}
