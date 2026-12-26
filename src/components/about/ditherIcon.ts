// ditherIcon.ts — a logo on a small canvas that changes in the site's dots
//
// Two things can happen to it: it dissolves into another logo, and it lights up
// (hover), when its red and blue part so the white is left with coloured edges.

import { bayer, BONE, DOT } from '../style/dither'
import { LOGOS, type Logo, type LogoId } from '../../data/logos'

const SWAP_MS = 620
const LIT_MS = 220
const SPLIT = 1.5 // css px the red and blue each move
const CELL = 24   // units, as in logos.ts

const [R, G, B] = [1, 3, 5].map((i) => parseInt(BONE.slice(i, i + 2), 16))

export interface DitherIcon {
  show(id: LogoId, still: boolean): void
  light(on: boolean, still: boolean): void
  destroy(): void
}

export function createDitherIcon(canvas: HTMLCanvasElement): DitherIcon {
  const ctx = canvas.getContext('2d')
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  let from: LogoId | null = null
  let to: LogoId | null = null
  let start = -Infinity
  let lit = 0
  let litTo = 0
  let last = 0
  let raf = 0
  const masks = new Map<string, Uint8ClampedArray>()

  /** The logo's coverage, with room at the sides for the split. */
  const mask = (id: LogoId | null, w: number, h: number, dpr: number) => {
    const key = `${id} ${w} ${h}`
    const had = masks.get(key)
    if (had) return had
    const out = new Uint8ClampedArray(w * h)
    if (id && pen) {
      const logo: Logo = LOGOS[id]
      pen.canvas.width = w
      pen.canvas.height = h
      const unit = (Math.min(w, h) - 2 * SPLIT * dpr) / CELL
      const k = unit * logo.s
      pen.setTransform(k, 0, 0, k, w / 2 - logo.x * k, h / 2 - logo.y * k)
      const shape = new Path2D(logo.d)
      pen.fill(shape, 'evenodd')
      if (logo.bold) { pen.lineWidth = logo.bold; pen.lineJoin = 'round'; pen.stroke(shape) }
      pen.globalCompositeOperation = 'destination-out'
      for (const c of logo.cut ?? []) pen.fill(new Path2D(c), 'evenodd')
      const { data } = pen.getImageData(0, 0, w, h)
      for (let i = 0; i < out.length; i++) out[i] = data[i * 4 + 3]
    }
    masks.set(key, out)
    return out
  }

  const draw = (now: number) => {
    if (!ctx) return
    const dpr = window.devicePixelRatio || 1
    const w = Math.round(canvas.clientWidth * dpr)
    const h = Math.round(canvas.clientHeight * dpr)
    if (!w || !h) return
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; masks.clear() }
    const k = Math.min(1, (now - start) / SWAP_MS)
    const a = mask(from, w, h, dpr)
    const b = mask(to, w, h, dpr)
    const image = ctx.createImageData(w, h)
    const { data } = image
    const dot = DOT * dpr
    const edge = Math.round(SPLIT * dpr)
    const part = Math.round(SPLIT * dpr * 4 * k * (1 - k)) // while dissolving
    for (let y = 0; y < h; y++) {
      const by = Math.floor(y / dot) & 7
      for (let x = 0; x < w; x++) {
        const at = bayer(Math.floor(x / dot) & 7, by)
        const src = at < k ? b : a
        const s = at < lit ? edge : part
        const red = x + s < w ? src[y * w + x + s] : 0
        const blue = x >= s ? src[y * w + x - s] : 0
        const mid = src[y * w + x]
        const alpha = Math.max(red, mid, blue)
        if (!alpha) continue
        const o = (y * w + x) * 4
        data[o] = (R * red) / alpha
        data[o + 1] = (G * mid) / alpha
        data[o + 2] = (B * blue) / alpha
        data[o + 3] = alpha
      }
    }
    ctx.putImageData(image, 0, 0)
  }

  const loop = (now: number) => {
    const step = (now - last) / LIT_MS
    last = now
    lit = litTo > lit ? Math.min(litTo, lit + step) : Math.max(litTo, lit - step)
    draw(now)
    raf = now - start < SWAP_MS || lit !== litTo ? requestAnimationFrame(loop) : 0
  }
  const wake = () => {
    if (raf) return
    last = performance.now()
    raf = requestAnimationFrame(loop)
  }
  const ro = new ResizeObserver(() => draw(performance.now()))
  ro.observe(canvas)

  return {
    show(id, still) {
      if (id === to) return
      from = to
      to = id
      start = still ? -Infinity : performance.now()
      wake()
    },
    light(on, still) {
      litTo = on ? 1 : 0
      if (still) lit = litTo
      wake()
    },
    destroy() { cancelAnimationFrame(raf); raf = 0; ro.disconnect() },
  }
}
