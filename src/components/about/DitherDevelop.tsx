/**
 * DitherDevelop.tsx — a picture that develops out of the dither.
 *
 * Driven by `t` (0 → 1, usually scroll): first the image appears as 1-bit bone
 * dots on the ink, brightest tones first, like a print coming up in the tray
 * (t 0 → 0.55); then cells flip to full colour at random (t 0.45 → 1); at
 * t = 1 the real <img> takes over at full resolution. It runs both ways.
 *
 * The canvas works on a 2 CSS px grid to match the background dither, and only
 * redraws while 0 < t < 1. Under reduced motion it is just the <img>.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useMotionValueEvent, useReducedMotion, type MotionValue } from 'framer-motion'

const CELL = 2 // CSS px per dither cell
const BONE = [238, 236, 231]

// 8×8 ordered-dither matrix, 0..1.
const BAYER8 = (() => {
  const b2 = (x: number, y: number) => ((x & 1) * 2 + (y & 1) * 3) % 4 // 0 2 / 3 1
  const out = new Float32Array(64)
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    out[y * 8 + x] = (b2(x, y) * 16 + b2(x >> 1, y >> 1) * 4 + b2(x >> 2, y >> 2)) / 64
  }
  return out
})()

interface Prepared { cw: number; ch: number; rgb: Uint8ClampedArray; lum: Float32Array; rnd: Float32Array }

interface Props {
  src: string
  t: MotionValue<number>
  /** object-position for the cover crop, as 0..1 fractions (default centre). */
  focus?: [number, number]
  className?: string
  style?: CSSProperties
}

export default function DitherDevelop({ src, t, focus = [0.5, 0.5], className, style }: Props) {
  const reduced = useReducedMotion()
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const prepRef = useRef<Prepared | null>(null)
  const outRef = useRef<ImageData | null>(null)
  const [phase, setPhase] = useState<'hidden' | 'develop' | 'done'>(() =>
    reduced ? 'done' : t.get() >= 1 ? 'done' : t.get() <= 0 ? 'hidden' : 'develop',
  )

  const render = (v: number) => {
    const prep = prepRef.current
    const cv = canvasRef.current
    if (!prep || !cv) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    if (!outRef.current || outRef.current.width !== prep.cw || outRef.current.height !== prep.ch) {
      outRef.current = ctx.createImageData(prep.cw, prep.ch)
    }
    const out = outRef.current.data
    const a = Math.min(1, v / 0.55) // 1-bit exposure
    const c = Math.max(0, (v - 0.45) / 0.55) // colour
    const { cw, ch, rgb, lum, rnd } = prep
    for (let y = 0; y < ch; y++) {
      const row = (y & 7) * 8
      for (let x = 0; x < cw; x++) {
        const i = y * cw + x
        const o = i * 4
        if (rnd[i] < c) {
          out[o] = rgb[i * 3]; out[o + 1] = rgb[i * 3 + 1]; out[o + 2] = rgb[i * 3 + 2]; out[o + 3] = 255
        } else if (lum[i] * a > BAYER8[row + (x & 7)] + 0.02) {
          out[o] = BONE[0]; out[o + 1] = BONE[1]; out[o + 2] = BONE[2]; out[o + 3] = 255
        } else {
          out[o + 3] = 0
        }
      }
    }
    ctx.putImageData(outRef.current, 0, 0)
  }

  // Sample the image once per size into a cw×ch cover-cropped grid.
  useEffect(() => {
    if (reduced) return
    const wrap = wrapRef.current
    if (!wrap) return
    let img: HTMLImageElement | null = new Image()
    let loaded = false
    const prepare = () => {
      if (!img || !loaded || !canvasRef.current) return
      const W = wrap.clientWidth
      const H = wrap.clientHeight
      if (W < 2 || H < 2) return
      const cw = Math.ceil(W / CELL)
      const ch = Math.ceil(H / CELL)
      const off = document.createElement('canvas')
      off.width = cw; off.height = ch
      const octx = off.getContext('2d', { willReadFrequently: true })
      if (!octx) return
      const s = Math.max(cw / img.naturalWidth, ch / img.naturalHeight)
      const dw = img.naturalWidth * s
      const dh = img.naturalHeight * s
      octx.drawImage(img, (cw - dw) * focus[0], (ch - dh) * focus[1], dw, dh)
      const px = octx.getImageData(0, 0, cw, ch).data
      const n = cw * ch
      const rgb = new Uint8ClampedArray(n * 3)
      const lum = new Float32Array(n)
      const rnd = new Float32Array(n)
      let seed = 1234567
      for (let i = 0; i < n; i++) {
        const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2]
        rgb[i * 3] = r; rgb[i * 3 + 1] = g; rgb[i * 3 + 2] = b
        // Slight lift so mid-tones expose before the deep shadows.
        lum[i] = Math.pow((0.299 * r + 0.587 * g + 0.114 * b) / 255, 0.8)
        seed = (seed * 1103515245 + 12345) & 0x7fffffff
        rnd[i] = seed / 0x7fffffff
      }
      canvasRef.current.width = cw
      canvasRef.current.height = ch
      prepRef.current = { cw, ch, rgb, lum, rnd }
      const v = t.get()
      if (v > 0 && v < 1) render(v)
    }
    img.onload = () => { loaded = true; prepare() }
    img.src = src
    const ro = new ResizeObserver(prepare)
    ro.observe(wrap)
    return () => { ro.disconnect(); if (img) img.onload = null; img = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, reduced, focus[0], focus[1]])

  useMotionValueEvent(t, 'change', (v) => {
    if (reduced) return
    const next = v >= 1 ? 'done' : v <= 0 ? 'hidden' : 'develop'
    setPhase((p) => (p === next ? p : next))
    if (next === 'develop') render(v)
  })

  return (
    <div ref={wrapRef} className={className} style={style}>
      <img
        src={src}
        alt=""
        loading="eager"
        className="absolute inset-0 w-full h-full object-cover"
        style={{
          objectPosition: `${focus[0] * 100}% ${focus[1] * 100}%`,
          opacity: phase === 'done' ? 1 : 0,
        }}
      />
      {!reduced && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="absolute inset-0 w-full h-full"
          style={{ imageRendering: 'pixelated', opacity: phase === 'develop' ? 1 : 0 }}
        />
      )}
    </div>
  )
}
