// vinyl.ts — the record on the Spotify player, on a canvas
//
// A picture disc: the song's cover is the whole of it, right to the rim, where it
// breaks up into ink on the site's 2px dither grid. The light and shade on it are
// dithered too, and stay put while the record turns, as they would. A new cover
// comes in through the same dither. While it plays, or the mouse is on it, it gives
// off a soft glow in the colour of the cover's edge.

import { bayer, BONE, DOT } from '../style/dither'

const TURN_S = 3.6        // one turn; a real 33⅓ (1.8 s) is restless at this size
const EASE_S = 0.35       // getting up to speed, and slowing down
const INK = '#060607'
const GROOVES = [0.4, 0.52, 0.64, 0.76, 0.87] // of the radius
const RIM = 0.7           // from here out, more and more ink
const LIGHT = -0.7        // rad, where the light falls
const LIGHT_W = 0.5       // rad, how wide
const HALO = 16           // css px of glow round the record: .player-disc canvas is that much larger
const RING = 5            // css px off the record, and
const RING_W = 2.25       // wide, inwards: RING in Cursor.tsx
const GHOST = 0.14        // how much of it shows at rest
const RING_S = 0.14       // to open, from the rim
const GLOW_S = 0.25       // it comes and goes
const CHANGE_MS = 700

export interface Vinyl {
  art(url: string | null, still: boolean): void
  /** A song is on: it glows. */
  play(on: boolean): void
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

  const disc = canvas.parentElement
  // The glow
  let glow = 0
  let ringed = 0 // the ring round it while a song is on
  let over = false
  let playing = false
  let hue = [238, 236, 231]

  const cover = (c: CanvasRenderingContext2D, img: HTMLImageElement, mid: number, r: number) => {
    c.save()
    c.translate(mid, mid)
    c.rotate(angle)
    c.beginPath()
    c.arc(0, 0, r, 0, Math.PI * 2)
    c.clip()
    const s = (2 * r) / Math.min(img.naturalWidth, img.naturalHeight)
    c.drawImage(img, (-img.naturalWidth * s) / 2, (-img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s)
    c.restore()
  }

  /** What the cover's edge would give off. Lifted, so that a dark cover glows too. */
  const readHue = (img: HTMLImageElement) => {
    const N = 24
    const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    if (!c) return
    c.canvas.width = c.canvas.height = N
    c.imageSmoothingQuality = 'high'
    const s = N / Math.min(img.naturalWidth, img.naturalHeight)
    c.drawImage(img, (N - img.naturalWidth * s) / 2, (N - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s)
    let data: Uint8ClampedArray
    try { data = c.getImageData(0, 0, N, N).data } catch { return } // not ours to read: the glow stays as it is
    const sum = [0, 0, 0]
    for (let a = 0; a < Math.PI * 2; a += 0.13) {
      const o = (Math.floor(N / 2 + Math.sin(a) * N * 0.4) * N + Math.floor(N / 2 + Math.cos(a) * N * 0.4)) * 4
      const k = Math.min(4, Math.max(1, 225 / Math.max(data[o], data[o + 1], data[o + 2], 1)))
      for (let c = 0; c < 3; c++) sum[c] += data[o + c] * k
    }
    const top = Math.max(...sum, 1)
    hue = sum.map((v, c) => Math.round((v / top) * 225 * 0.8 + [238, 236, 231][c] * 0.2))
  }

  const draw = (t: number) => {
    if (!ctx || !layer) return
    const dpr = window.devicePixelRatio || 1
    const w = Math.round(canvas.clientWidth * dpr)
    if (!w) return
    if (canvas.width !== w || canvas.height !== w) { canvas.width = w; canvas.height = w }
    const mid = w / 2
    const halo = HALO * dpr
    const R = mid - halo - dpr
    if (R <= 0) return
    const dot = DOT * dpr
    const n = Math.ceil(w / dot)
    ctx.clearRect(0, 0, w, w)

    if (glow > 0.01) {
      // It breathes with the turning.
      const lit = glow * (0.88 + 0.12 * Math.cos(angle))
      const soft = ctx.createRadialGradient(mid, mid, R * 0.9, mid, mid, mid)
      const rgb = hue.join(' ')
      soft.addColorStop(0, `rgb(${rgb} / ${0.75 * lit})`)
      soft.addColorStop(0.5, `rgb(${rgb} / ${0.26 * lit})`)
      soft.addColorStop(1, `rgb(${rgb} / 0)`)
      ctx.fillStyle = soft
      ctx.fillRect(0, 0, w, w)
    }

    // The ring: a ghost until a song is on. While the cursor has it (Cursor.tsx) only
    // its place is kept, free of glow, since the cursor inverts what it lies on.
    const line = (r: number, alpha: number, color: string) => {
      ctx.globalAlpha = alpha
      ctx.beginPath()
      ctx.arc(mid, mid, r, 0, Math.PI * 2)
      ctx.strokeStyle = color
      ctx.lineWidth = RING_W * dpr
      ctx.stroke()
      ctx.globalAlpha = 1
    }
    const at = mid - halo + (RING - RING_W / 2) * dpr
    if (glow < 1) line(at, GHOST, BONE)
    if (glow > 0.01) line(at, glow, '#111318')
    if (ringed > 0.01 && !disc?.hasAttribute('data-held')) line(at - (1 - ringed) * RING * dpr, ringed, BONE)

    ctx.beginPath()
    ctx.arc(mid, mid, R, 0, Math.PI * 2)
    ctx.fillStyle = INK
    ctx.fill()

    if (now) cover(ctx, now, mid, R)
    if (next) {
      const k = Math.min(1, (t - changed) / CHANGE_MS)
      if (k === 1) { now = next; next = null; cover(ctx, now, mid, R) } else {
        layer.canvas.width = layer.canvas.height = w
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (bayer(x & 7, y & 7) < k) layer.fillRect(x * dot, y * dot, dot, dot)
        layer.globalCompositeOperation = 'source-in'
        // Into its own circle: the cover would clear the dots outside its clip.
        const art = document.createElement('canvas')
        art.width = art.height = w
        const c = art.getContext('2d')
        if (c) cover(c, next, mid, R)
        layer.drawImage(art, 0, 0)
        ctx.drawImage(layer.canvas, 0, 0)
      }
    }

    const ring = (r: number, alpha: number, color: string) => {
      ctx.globalAlpha = alpha
      ctx.strokeStyle = color
      ctx.beginPath()
      ctx.arc(mid, mid, r, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.lineWidth = dpr
    for (const g of GROOVES) { ring(R * g, 0.34, INK); ring(R * g + dpr, 0.1, BONE) }

    // Two opposite wedges of light, two of shade across them, wavering a little
    // as the record turns; all of it stronger towards the rim, which goes to ink.
    const lean = LIGHT + Math.sin(angle) * 0.06
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = (x + 0.5) * dot - mid
      const dy = (y + 0.5) * dot - mid
      const r = Math.hypot(dx, dy) / R
      if (r > 0.985) continue
      const off = Math.atan2(dy, dx) - lean
      const away = Math.abs(off - Math.PI * Math.round(off / Math.PI)) // 0 in the light, π/2 across it
      const b = bayer(x & 7, y & 7)
      const light = 0.62 * (1 - away / LIGHT_W) * Math.min(1, Math.max(0, (r - 0.2) / 0.6))
      const edge = Math.max(0, (r - RIM) / (1 - RIM))
      const shade = 0.72 * edge ** 1.3 + 0.3 * Math.max(0, away / (Math.PI / 2) - 0.4) * Math.max(0, r - 0.5) * 2
      if (light > b) { ctx.globalAlpha = 0.8; ctx.fillStyle = BONE } else if (shade > b + 0.03) { ctx.globalAlpha = 0.92; ctx.fillStyle = INK } else continue
      ctx.fillRect(x * dot, y * dot, dot, dot)
    }
    ring(R, 0.55, BONE)
    ctx.globalAlpha = 1

    // The hole.
    ctx.beginPath()
    ctx.arc(mid, mid, Math.max(2.5 * dpr, R * 0.05), 0, Math.PI * 2)
    ctx.fillStyle = INK
    ctx.fill()
    ctx.strokeStyle = BONE
    ctx.stroke()
  }

  const loop = (t: number) => {
    const dt = Math.min((t - last) / 1000, 0.05)
    last = t
    const full = (Math.PI * 2) / TURN_S
    speed += ((spinning ? full : 0) - speed) * (1 - Math.exp(-dt / EASE_S))
    angle += speed * dt
    const lit = +(playing || over)
    glow += (lit - glow) * (1 - Math.exp(-dt / GLOW_S))
    if (Math.abs(lit - glow) < 0.01) glow = lit
    ringed += (+playing - ringed) * (1 - Math.exp(-dt / RING_S))
    if (Math.abs(+playing - ringed) < 0.01) ringed = +playing
    draw(t)
    raf = seen && (spinning || speed > 0.02 || next || glow !== lit || ringed !== +playing) ? requestAnimationFrame(loop) : 0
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
  const enter = (e: PointerEvent) => { if (e.pointerType === 'mouse') { over = true; wake() } }
  const leave = () => { over = false; wake() }
  disc?.addEventListener('pointerenter', enter)
  disc?.addEventListener('pointerleave', leave)
  // In the same frame as the cursor takes the ring or gives it back.
  const hands = new MutationObserver(() => draw(performance.now()))
  if (disc) hands.observe(disc, { attributeFilter: ['data-held'] })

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
        readHue(img)
        wake()
      }).catch(() => { /* the last cover stays */ })
    },
    play(on) { playing = on; wake() },
    spin(on) { spinning = on; wake() },
    turn(by) { angle += by; speed = 0; wake() },
    destroy() { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); hands.disconnect(); disc?.removeEventListener('pointerenter', enter); disc?.removeEventListener('pointerleave', leave); url = null },
  }
}
