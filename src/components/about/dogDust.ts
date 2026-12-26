// dogDust.ts — a dog as loose dots, on a small canvas round it
//
// Every pixel of the sprite is a dot of its own. As the dog forms they drift in
// from around it, some of them orange or blue until they settle, from the feet up;
// coming apart is the same thing backwards.

import { bayer } from '../style/dither'

const FRAMES = 8
const ROOM = 26      // art pixels round the sprite for the dots to drift in
const SPREAD = 0.55  // of the whole, between the first dot settling and the last
const INKS = ['rgb(255 112 48)', 'rgb(92 146 255)']

interface Sprite { id: string; w: number; h: number; mid: number; trickW: number; body: { w: number; h: number } }
interface Dot { x: number; y: number; ink: string; tint: string; from: number; dx: number; dy: number }

export interface Dust {
  /** Take the dots from a frame of a sheet. */
  pose(sheet: string, frame: number, tint?: (data: Uint8ClampedArray, w: number) => void): void
  /** 0..1 formed, or null for nothing. */
  draw(k: number | null): void
}

const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s) }

export function createDust(canvas: HTMLCanvasElement, sprite: Sprite, px: number): Dust {
  const ctx = canvas.getContext('2d')
  const sheets = new Map<string, HTMLImageElement>()
  const load = (name: string) => {
    let img = sheets.get(name)
    if (!img) { img = new Image(); img.src = `/animation/${sprite.id}/${name}.png`; sheets.set(name, img) }
    return img
  }
  load('idle')
  let dots: Dot[] = []
  let want: { sheet: string; frame: number; tint?: (data: Uint8ClampedArray, w: number) => void } | null = null
  let blank = true

  const read = () => {
    if (!want) return
    const img = load(want.sheet)
    if (!img.complete || !img.naturalWidth) return // next frame, then
    const w = want.sheet === 'trick' ? sprite.trickW : sprite.w
    const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    if (!pen) return
    pen.canvas.width = w
    pen.canvas.height = sprite.h
    pen.drawImage(img, -want.frame * (img.naturalWidth / FRAMES), 0)
    const { data } = pen.getImageData(0, 0, w, sprite.h)
    want.tint?.(data, w) // as it is lit
    dots = []
    for (let y = 0; y < sprite.h; y++) {
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4
        if (data[o + 3] < 128) continue
        const n = y * w + x
        const ink = `rgb(${data[o]} ${data[o + 1]} ${data[o + 2]})`
        const angle = hash(n) * Math.PI * 2
        const far = 6 + hash(n + 0.5) * (ROOM - 6)
        dots.push({
          x, y, ink,
          tint: hash(n + 0.25) < 0.45 ? INKS[n & 1] : ink,
          from: SPREAD * (0.55 * (1 - y / sprite.h) + 0.45 * bayer(x & 7, y & 7)),
          dx: Math.cos(angle) * far,
          dy: Math.sin(angle) * far * 0.6 - far * 0.4, // mostly from above
        })
      }
    }
    canvas.width = w + ROOM * 2
    canvas.height = sprite.h + ROOM * 2
    canvas.style.width = `${canvas.width * px}px`
    canvas.style.height = `${canvas.height * px}px`
    canvas.style.left = `${(sprite.body.w / 2 - sprite.mid - ROOM) * px}px`
    canvas.style.bottom = `${-ROOM * px}px`
    want = null
  }

  return {
    pose(sheet, frame, tint) { want = { sheet, frame, tint }; read() },
    draw(k) {
      if (!ctx || (k === null && blank)) return
      if (k !== null) read()
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      blank = k === null
      if (k === null) return
      for (const d of dots) {
        const t = Math.min(1, (k - d.from) / (1 - SPREAD))
        if (t <= 0) continue
        const off = (1 - t) ** 2
        ctx.fillStyle = t < 0.8 ? d.tint : d.ink
        ctx.fillRect(Math.round(d.x + ROOM + d.dx * off), Math.round(d.y + ROOM + d.dy * off), 1, 1)
      }
    },
  }
}
