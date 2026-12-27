// clockFace.ts — the clock tile's time, on a canvas
//
// Laid out like a wall clock: hours and minutes, then AM/PM over the seconds; or stacked for a
// narrow tile, the hours over the minutes over AM/PM and the seconds.
// Behind it, faintly, every segment unlit, as on a digital clock. Crisp at rest; what changes goes over in the site's dither: the background's
// 8×8 Bayer matrix on its 2px grid, orange and blue parting half-way.

import { bayer, BONE, DOT } from '../style/dither'
import { CLOCK_GLYPHS } from './clockGlyphs'

const CHANGE_MS = 480
const SPLIT = 1        // dots orange and blue part by, half-way: a fringe, as it ticks every second

export interface Face {
  hour: string; minute: string; second: string; half: string
  /** Whether the colon is lit: it blinks. */
  colon: boolean
}

// ── Layout, in glyph units (a digit of the time is 140 × 100) ────────────────
const FACE_W = 846
const FACE_H = 100

const GAP = 20         // between characters, at full size
const DIGIT = 140
const SMALL = 0.5      // seconds
const HALF = 0.36      // AM/PM

const STACK_W = 2 * DIGIT + GAP
const STACK_SMALL = 0.36 // what is under the minutes
const STACK_H = 240 + 100 * STACK_SMALL
/** Width over height, for the page's layout. */
export const faceRatio = (stacked: boolean) => (stacked ? STACK_W / STACK_H : FACE_W / FACE_H)

/** A piece of text that changes as one. `x` is its left edge, or its right if `end`. */
interface Field { x: number; y: number; scale: number; end?: boolean; text: string }

function fieldsOf(f: Face, stacked: boolean): Field[] {
  const digit = (text: string, right: number, y: number, scale: number): Field => ({ x: right, y, scale, end: true, text })
  const hour = f.hour.padStart(2, '0')
  const small = DIGIT * SMALL
  if (stacked) return [
    digit(hour[0], DIGIT, 0, 1), digit(hour[1], STACK_W, 0, 1),
    digit(f.minute[0], DIGIT, 120, 1), digit(f.minute[1], STACK_W, 120, 1),
    { x: 0, y: 240, scale: STACK_SMALL, text: f.half },
    digit(f.second[0], STACK_W - (DIGIT + GAP) * STACK_SMALL, 240, STACK_SMALL), digit(f.second[1], STACK_W, 240, STACK_SMALL),
  ]
  return [
    // Digits end where their place does, so a 1 stands where the 7's and 4's stroke is.
    digit(hour[0], DIGIT, 0, 1), digit(hour[1], 2 * DIGIT + GAP, 0, 1),
    { x: 2 * DIGIT + 2 * GAP, y: 0, scale: 1, text: f.colon ? ':' : '' },
    digit(f.minute[0], 3 * DIGIT + 3 * GAP + 30, 0, 1), digit(f.minute[1], 4 * DIGIT + 4 * GAP + 30, 0, 1),
    digit(f.half, FACE_W, 0, HALF),
    digit(f.second[0], FACE_W - small - GAP * SMALL, 100 - 100 * SMALL, SMALL), digit(f.second[1], FACE_W, 100 - 100 * SMALL, SMALL),
  ]
}

/** Every digit's segments and the colon; AM/PM has none. */
const ghostOf = (stacked: boolean) => fieldsOf({ hour: '88', minute: '88', second: '88', half: '', colon: true }, stacked)
const GHOST_ALPHA = 0.1

const PATHS = new Map<string, Path2D>()
function pathOf(c: string) {
  let p = PATHS.get(c)
  if (!p) PATHS.set(c, (p = new Path2D(CLOCK_GLYPHS[c].d)))
  return p
}
const widthOf = (f: Field) => ([...f.text].reduce((w, c) => w + CLOCK_GLYPHS[c].w + GAP, 0) - (f.text ? GAP : 0)) * f.scale
const leftOf = (f: Field) => (f.end ? f.x - widthOf(f) : f.x)

/** Fill the field with the face at `scale`, its corner at (ox, oy). */
function paint(ctx: CanvasRenderingContext2D, f: Field, scale: number, ox: number, oy: number) {
  const s = f.scale * scale
  let x = leftOf(f) * scale + ox
  for (const c of f.text) {
    ctx.setTransform(s, 0, 0, s, x, f.y * scale + oy)
    ctx.fill(pathOf(c))
    x += (CLOCK_GLYPHS[c].w + GAP) * s
  }
}

interface Change { x0: number; y0: number; cols: number; rows: number; a: Float32Array; b: Float32Array }

export interface ClockFace {
  /** Fields that differ change over, or simply switch if `still`. */
  show(face: Face, still: boolean): void
  destroy(): void
}

export function createClockFace(canvas: HTMLCanvasElement, stacked: boolean): ClockFace {
  const ghost = ghostOf(stacked)
  const ctx = canvas.getContext('2d')
  const sampler = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  let from: Field[] = []
  let to: Field[] = []
  let start = 0
  let raf = 0
  let changing: Change[] = []
  let built = 0 // the canvas width `changing` was sampled for

  /** A field before and after, as cover (0..1) on the canvas's grid of dots. */
  const sample = (a: Field, b: Field, scale: number): Change => {
    const x0 = Math.floor(Math.min(leftOf(a), leftOf(b)) * scale) - 1 // room for the split
    const y0 = Math.floor(b.y * scale)
    const cols = Math.ceil(Math.max(leftOf(a) + widthOf(a), leftOf(b) + widthOf(b)) * scale) + 1 - x0
    const rows = Math.ceil((b.y + 100 * b.scale) * scale) - y0
    const cover = (f: Field) => {
      const out = new Float32Array(cols * rows)
      if (!sampler) return out
      sampler.canvas.width = cols
      sampler.canvas.height = rows
      paint(sampler, f, scale, -x0, -y0)
      const { data } = sampler.getImageData(0, 0, cols, rows)
      for (let i = 0; i < out.length; i++) out[i] = data[i * 4 + 3] / 255
      return out
    }
    return { x0, y0, cols, rows, a: cover(a), b: cover(b) }
  }

  const draw = (now: number) => {
    if (!ctx || !to.length) return
    const dpr = window.devicePixelRatio || 1
    const w = Math.round(canvas.clientWidth * dpr)
    const h = Math.round(canvas.clientHeight * dpr)
    if (!w || !h) return
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    const scale = w / (stacked ? STACK_W : FACE_W)
    const k = from.length ? Math.min(1, Math.max(0, now - start) / CHANGE_MS) : 1

    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, w, h)
    ctx.fillStyle = BONE
    ctx.globalAlpha = GHOST_ALPHA
    for (const f of ghost) paint(ctx, f, scale, 0, 0)
    ctx.globalAlpha = 1
    to.forEach((f, i) => { if (k === 1 || from[i].text === f.text) paint(ctx, f, scale, 0, 0) })
    if (k === 1) { from = []; changing = []; built = 0; return }

    const dot = DOT * dpr
    if (built !== w) {
      built = w
      changing = to.flatMap((f, i) => (from[i].text === f.text ? [] : [sample(from[i], f, scale / dot)]))
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    const split = Math.round(SPLIT * 4 * k * (1 - k))
    for (const { x0, y0, cols, rows, a, b } of changing) {
      const on = (x: number, y: number, th: number) => {
        if (x < 0 || x >= cols) return false
        const i = y * cols + x
        return a[i] + (b[i] - a[i]) * k > th
      }
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const th = bayer((x + x0) & 7, (y + y0) & 7)
        const red = on(x + split, y, th)
        const cyan = on(x - split, y, th)
        if (!red && !cyan) continue
        ctx.fillStyle = red && cyan ? BONE : red ? 'rgb(255 112 48)' : 'rgb(92 146 255)'
        ctx.fillRect((x + x0) * dot, (y + y0) * dot, dot, dot)
      }
    }
  }

  const loop = (now: number) => {
    draw(now)
    raf = from.length ? requestAnimationFrame(loop) : 0
  }
  const ro = new ResizeObserver(() => draw(performance.now()))
  ro.observe(canvas)

  return {
    show(face, still) {
      const next = fieldsOf(face, stacked)
      if (to.length && next.every((f, i) => f.text === to[i].text)) return
      cancelAnimationFrame(raf)
      from = still ? [] : to
      to = next
      built = 0
      start = performance.now()
      loop(start)
    },
    destroy() { cancelAnimationFrame(raf); ro.disconnect() },
  }
}
