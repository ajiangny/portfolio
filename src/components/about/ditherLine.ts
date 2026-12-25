// ditherLine.ts — one line of text that dissolves into the next, on a canvas
//
// The change runs along the line from the left. Each dot of the site's grid
// turns from the old text to the new when it passes the dot's threshold, so
// what is left of the letters stays sharp; red and cyan part where it is turning.

import { bayer, BONE, DOT } from '../style/dither'

const SWEEP = 0.55 // of the change, between the line's start and its end
const SPLIT = 0.5  // dots red and cyan part by, half-way; more would pull thin letters apart

const [R, G, B] = [1, 3, 5].map((i) => parseInt(BONE.slice(i, i + 2), 16))

export interface DitherLine {
  show(text: string, still: boolean): void
  destroy(): void
}

interface Options {
  align?: 'left' | 'center'
  /** How long a change takes. */
  ms?: number
}

export function createDitherLine(canvas: HTMLCanvasElement, { align = 'left', ms = 1000 }: Options = {}): DitherLine {
  const ctx = canvas.getContext('2d')
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  let from = ''
  let to = ''
  let start = 0
  let raf = 0
  let changing = false
  let sheet: { w: number; h: number; a: Uint8ClampedArray; b: Uint8ClampedArray; image: ImageData; starts: number; ends: number } | null = null

  /** Set the text in the canvas's own CSS font, smaller only if it wouldn't fit. */
  const write = (c: CanvasRenderingContext2D, text: string, w: number, h: number, dpr: number) => {
    const css = getComputedStyle(canvas)
    const set = (px: number) => { c.font = `${css.fontWeight} ${px}px ${css.fontFamily}` }
    const px = parseFloat(css.fontSize) * dpr
    set(px)
    const wide = c.measureText(text).width
    if (wide > w) set((px * w) / wide)
    c.fillStyle = BONE
    c.textBaseline = 'middle'
    const ink = Math.min(wide, w)
    const x = align === 'center' ? Math.round((w - ink) / 2) : 0
    c.fillText(text, x, Math.round(h * 0.52))
    return [x, x + ink]
  }

  const prepare = (w: number, h: number, dpr: number) => {
    if (!ctx || !pen) return null
    let starts = w
    let ends = 1
    const cover = (text: string) => {
      pen.canvas.width = w
      pen.canvas.height = h
      const [x0, x1] = write(pen, text, w, h, dpr)
      starts = Math.min(starts, x0)
      ends = Math.max(ends, x1)
      const { data } = pen.getImageData(0, 0, w, h)
      const out = new Uint8ClampedArray(w * h)
      for (let i = 0; i < out.length; i++) out[i] = data[i * 4 + 3]
      return out
    }
    const a = cover(from)
    const b = cover(to)
    return { w, h, a, b, starts, ends, image: ctx.createImageData(w, h) }
  }

  const draw = (now: number) => {
    if (!ctx || !to) return
    const dpr = window.devicePixelRatio || 1
    const w = Math.round(canvas.clientWidth * dpr)
    const h = Math.round(canvas.clientHeight * dpr)
    if (!w || !h) return
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    const p = changing ? Math.min(1, Math.max(0, now - start) / ms) : 1
    if (p === 1) {
      changing = false
      sheet = null
      if (!pen) return
      // Through the same canvas the change is read from, or the letters' weight would jump.
      pen.canvas.width = w
      pen.canvas.height = h
      write(pen, to, w, h, dpr)
      ctx.clearRect(0, 0, w, h)
      ctx.drawImage(pen.canvas, 0, 0)
      return
    }
    if (!sheet || sheet.w !== w || sheet.h !== h) sheet = prepare(w, h, dpr)
    if (!sheet) return

    const { a, b, image, starts, ends } = sheet
    const { data } = image
    const dot = DOT * dpr
    data.fill(0)
    for (let cx = 0; cx * dot < w; cx++) {
      const along = Math.min(1, Math.max(0, cx * dot - starts) / Math.max(1, ends - starts))
      const k = Math.min(1, Math.max(0, (p - along * SWEEP) / (1 - SWEEP)))
      const part = Math.round(SPLIT * dot * 4 * k * (1 - k))
      const x1 = Math.min(w, Math.round((cx + 1) * dot))
      for (let y = 0; y < h; y++) {
        const src = bayer(cx & 7, Math.floor(y / dot) & 7) < k ? b : a
        for (let x = Math.round(cx * dot); x < x1; x++) {
          const red = x + part < w ? src[y * w + x + part] : 0
          const cyan = x >= part ? src[y * w + x - part] : 0
          const alpha = Math.max(red, cyan)
          if (!alpha) continue
          const o = (y * w + x) * 4
          data[o] = (R * red) / alpha
          data[o + 1] = (G * cyan) / alpha
          data[o + 2] = (B * cyan) / alpha
          data[o + 3] = alpha
        }
      }
    }
    ctx.putImageData(image, 0, 0)
  }

  const loop = (now: number) => {
    draw(now)
    raf = changing ? requestAnimationFrame(loop) : 0
  }
  const redraw = () => draw(performance.now())
  const ro = new ResizeObserver(redraw)
  ro.observe(canvas)
  document.fonts.ready.then(redraw)

  return {
    show(text, still) {
      if (text === to) return
      cancelAnimationFrame(raf)
      from = to
      to = text
      changing = !still && !!from
      sheet = null
      start = performance.now()
      loop(start)
    },
    destroy() { cancelAnimationFrame(raf); ro.disconnect() },
  }
}
