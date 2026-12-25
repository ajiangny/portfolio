// ditherMask.ts — part of an element, as a CSS mask of the site's dots

import { bayer, DOT } from './dither'

const STEPS = 32
const CELL = 8 * DOT // css px

const masks: string[] = []
/** The 8×8 dots lit at `v` (0..1), one pixel each: a pattern for a canvas. */
export function ditherCell(v: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 8
  const pen = canvas.getContext('2d')
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (bayer(x, y) < v) pen?.fillRect(x, y, 1, 1)
  return canvas
}

/** The mask for step 1..STEPS-1, drawn at 2× so its dots stay square on any screen. */
function maskOf(step: number) {
  if (masks[step]) return masks[step]
  const px = DOT * 2
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 8 * px
  const pen = canvas.getContext('2d')
  if (!pen) return 'none'
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (bayer(x, y) < step / STEPS) pen.fillRect(x * px, y * px, px, px)
  return (masks[step] = `url(${canvas.toDataURL()})`)
}

/** Show `v` (0..1) of an element. */
export function ditherTo(el: HTMLElement | SVGElement, v: number, fade = false) {
  if (fade) { el.style.opacity = String(v); return }
  const step = v <= 0 ? 0 : v >= 1 ? STEPS : Math.max(1, Math.min(STEPS - 1, Math.round(v * STEPS)))
  if (el.dataset.dither === String(step)) return
  el.dataset.dither = String(step)
  el.style.visibility = step === 0 ? 'hidden' : ''
  const image = step === 0 || step === STEPS ? '' : maskOf(step)
  for (const k of ['mask', '-webkit-mask']) {
    el.style.setProperty(`${k}-image`, image)
    el.style.setProperty(`${k}-size`, image && `${CELL}px ${CELL}px`)
  }
}
