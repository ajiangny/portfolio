// inkMask.ts — ink that spreads through a tile in dither dots
//
// Drops land in a few places and bleed outwards until they meet, their edge
// broken up by the site's Bayer matrix. The pattern repeats seamlessly, so the
// same small set of images masks a tile of any size. For each step there is the
// ink itself (the mask) and the dots just ahead of it, some orange or blue.

import { bayer, DOT } from '../style/dither'

const SIDE = 240     // dots; a multiple of the matrix's 8
export const INK_STEPS = 32
export const INK_TILE = SIDE * DOT // css px
const DROPS = 28
const GRAIN = 0.3    // how much of the edge is dither
const AHEAD = 0.07   // how far ahead the loose dots are
const INKS = [[14, 14, 16], [255, 112, 48], [92, 146, 255]] // ink, and the two ends of the colour split

const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s) }

/** Smooth noise that repeats every SIDE dots, `cells` bumps across. */
function noise(x: number, y: number, cells: number) {
  const u = (x / SIDE) * cells
  const v = (y / SIDE) * cells
  const at = (i: number, j: number) => hash((i % cells) + (j % cells) * 57 + cells * 131)
  const i = Math.floor(u)
  const j = Math.floor(v)
  const ease = (t: number) => t * t * (3 - 2 * t)
  const a = ease(u - i)
  const b = ease(v - j)
  return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
}

/** When the ink reaches each dot, 0..1, as much of it at every moment. */
function reach() {
  const drops = Array.from({ length: DROPS }, (_, i) => [hash(i + 1) * SIDE, hash(i + 40) * SIDE, hash(i + 80) * 14])
  const far = (a: number, b: number) => { const d = Math.abs(a - b); return Math.min(d, SIDE - d) }
  const raw = new Float32Array(SIDE * SIDE)
  for (let y = 0; y < SIDE; y++) {
    for (let x = 0; x < SIDE; x++) {
      const d = Math.min(...drops.map(([dx, dy, late]) => Math.hypot(far(x, dx), far(y, dy)) + late))
      raw[y * SIDE + x] = d + noise(x, y, 15) * 22 + noise(x, y, 38) * 9
    }
  }
  const order = Array.from(raw.keys()).sort((a, b) => raw[a] - raw[b])
  const out = new Float32Array(raw.length)
  order.forEach((dot, rank) => {
    out[dot] = (rank / raw.length) * (1 - GRAIN) + bayer(dot % SIDE, Math.floor(dot / SIDE)) * GRAIN
  })
  return out
}

export interface InkStep { ink: string; edge: string }
const steps: InkStep[] = []
const keep: HTMLImageElement[] = [] // so the browser has them ready
let when: Float32Array | null = null
let pen: CanvasRenderingContext2D | null = null

function image(color: (dot: number) => number[] | null) {
  // One pixel a dot; the browser enlarges them (.ink-in, .ink-edge).
  if (!pen) {
    pen = document.createElement('canvas').getContext('2d')
    if (!pen) return 'none'
    pen.canvas.width = pen.canvas.height = SIDE
  }
  const px = pen.createImageData(SIDE, SIDE)
  for (let dot = 0; dot < SIDE * SIDE; dot++) {
    const c = color(dot)
    if (c) px.data.set([c[0], c[1], c[2], 255], dot * 4)
  }
  pen.putImageData(px, 0, 0)
  const img = new Image()
  img.src = pen.canvas.toDataURL()
  keep.push(img)
  return `url(${img.src})`
}

/** Step 0 (nothing yet) to INK_STEPS - 1; after that there is no mask. */
export function inkStep(i: number): InkStep {
  if (steps[i]) return steps[i]
  const at = (when ??= reach())
  const k = i / INK_STEPS
  return (steps[i] = {
    ink: image((d) => (at[d] < k ? INKS[0] : null)),
    edge: image((d) => (i > 0 && at[d] >= k && at[d] < k + AHEAD && hash(d) < 0.5 ? INKS[Math.floor(hash(d + 0.5) * 3)] : null)),
  })
}

let warming = false
/** Draw them all ahead of time, one after another so nothing stutters. */
export function warmInk(i = 0) {
  if (i === 0 && warming) return
  warming = true
  if (i < INK_STEPS) window.setTimeout(() => { inkStep(i); warmInk(i + 1) }, 30)
}
