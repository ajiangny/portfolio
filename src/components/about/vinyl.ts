// vinyl.ts — the record on the Spotify player, on a canvas
//
// Ink with bone grooves, and the song's cover as its label. The light on it is
// dithered on the site's 2px grid and stays put while the record turns, as it
// would. A new cover comes in through the same dither.

import { bayer, BONE, DOT } from '../style/dither'

const TURN_S = 3.6        // one turn; a real 33⅓ (1.8 s) is restless at this size
const EASE_S = 0.35       // getting up to speed, and slowing down
const LABEL = 0.7          // of the radius; far more than a real one, so the cover can be read
const GROOVES = [0.76, 0.82, 0.88, 0.94]
const LIGHT = -0.7        // rad, where the light falls
const LIGHT_W = 0.55      // rad, how wide
const CHANGE_MS = 700

export interface Vinyl {
  art(url: string | null, still: boolean): void
  /** Turn by itself, or not. */
  spin(on: boolean): void
  /** Turn by hand, in radians. */
  turn(by: number): void
  destroy(): void
}

export function createVinyl(canvas: HTMLCanvasElement): Vinyl {
  const ctx = canvas.getContext('2d')
  const layer = document.createElement('canvas').getContext('2d')
  let angle = 0
  let speed = 0
  let spinning = false
  let raf = 0
  let last = 0
  let seen = true
  let url: string | null = null
  let now: HTMLImageElement | null = null
  let next: HTMLImageElement | null = null
  let changed = 0

  const label = (c: CanvasRenderingContext2D, img: HTMLImageElement | null, mid: number, r: number) => {
    c.save()
    c.translate(mid, mid)
    c.rotate(angle)
    c.beginPath()
    c.arc(0, 0, r, 0, Math.PI * 2)
    c.fillStyle = BONE
    c.fill()
    if (img) {
      c.clip()
      const s = (2 * r) / Math.min(img.naturalWidth, img.naturalHeight)
      c.drawImage(img, (-img.naturalWidth * s) / 2, (-img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s)
    }
    c.restore()
  }

  const draw = (t: number) => {
    if (!ctx || !layer) return
    const dpr = window.devicePixelRatio || 1
    const w = Math.round(canvas.clientWidth * dpr)
    if (!w) return
    if (canvas.width !== w || canvas.height !== w) { canvas.width = w; canvas.height = w }
    const mid = w / 2
    const R = mid - dpr
    ctx.clearRect(0, 0, w, w)

    const ring = (r: number, alpha: number) => {
      ctx.globalAlpha = alpha
      ctx.beginPath()
      ctx.arc(mid, mid, r, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.arc(mid, mid, R, 0, Math.PI * 2)
    ctx.fillStyle = '#060607'
    ctx.fill()
    ctx.strokeStyle = ctx.fillStyle = BONE
    ctx.lineWidth = dpr
    for (const g of GROOVES) ring(R * g, 0.2)

    // The light: two opposite wedges, wavering a little as the record turns.
    ctx.globalAlpha = 0.8
    const dot = DOT * dpr
    const n = Math.ceil(w / dot)
    const lean = LIGHT + Math.sin(angle) * 0.06
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = (x + 0.5) * dot - mid
      const dy = (y + 0.5) * dot - mid
      const r = Math.hypot(dx, dy) / R
      if (r > 0.97 || r < LABEL) continue
      const off = Math.atan2(dy, dx) - lean
      const away = Math.abs(off - Math.PI * Math.round(off / Math.PI))
      if (0.62 * (1 - away / LIGHT_W) > bayer(x & 7, y & 7)) ctx.fillRect(x * dot, y * dot, dot, dot)
    }
    ring(R, 0.55)
    ctx.globalAlpha = 1

    const lr = R * LABEL
    label(ctx, now, mid, lr)
    if (next) {
      const k = Math.min(1, (t - changed) / CHANGE_MS)
      if (k === 1) { now = next; next = null; label(ctx, now, mid, lr) } else {
        layer.canvas.width = layer.canvas.height = w
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (bayer(x & 7, y & 7) < k) layer.fillRect(x * dot, y * dot, dot, dot)
        layer.globalCompositeOperation = 'source-in'
        // Into its own circle: the label would clear the dots outside its clip.
        const art = document.createElement('canvas')
        art.width = art.height = w
        const c = art.getContext('2d')
        if (c) label(c, next, mid, lr)
        layer.drawImage(art, 0, 0)
        ctx.drawImage(layer.canvas, 0, 0)
      }
    }
    // The hole.
    ctx.beginPath()
    ctx.arc(mid, mid, Math.max(2.5 * dpr, R * 0.05), 0, Math.PI * 2)
    ctx.fillStyle = '#060607'
    ctx.fill()
    ctx.lineWidth = dpr
    ctx.stroke()
  }

  const loop = (t: number) => {
    const dt = Math.min((t - last) / 1000, 0.05)
    last = t
    const full = (Math.PI * 2) / TURN_S
    speed += ((spinning ? full : 0) - speed) * (1 - Math.exp(-dt / EASE_S))
    angle += speed * dt
    draw(t)
    raf = seen && (spinning || speed > 0.02 || next) ? requestAnimationFrame(loop) : 0
    if (!raf && !spinning) speed = 0
  }
  const wake = () => {
    if (raf) return
    last = performance.now()
    raf = requestAnimationFrame(loop)
  }
  const ro = new ResizeObserver(() => draw(performance.now()))
  ro.observe(canvas)
  const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) wake() })
  io.observe(canvas)

  return {
    art(src, still) {
      if (src === url) return
      url = src
      if (!src) return
      const img = new Image()
      img.crossOrigin = 'anonymous' // or the canvas couldn't be handed to WebGL
      img.src = src
      img.decode().then(() => {
        if (url !== src) return
        if (next) now = next
        if (still || !now) { now = img; next = null } else { next = img; changed = performance.now() }
        wake()
      }).catch(() => { /* the last cover stays */ })
    },
    spin(on) { spinning = on; wake() },
    turn(by) { angle += by; speed = 0; wake() },
    destroy() { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); url = null },
  }
}
