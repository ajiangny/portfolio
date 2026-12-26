// dogLight.ts — a dog, or its ball, by the light of a fire and the moon, or the sun
//
// The sprite is white fur with grey in its folds. Each px of it gets a direction, as if
// every part of the dog were round, and then its share of the two lights: warm
// where it faces the fire, more the nearer that is, and cool in the shade.
// A few flat tones, with dither where one goes over into the next.

import { bayer } from '../style/dither'

const FRAMES = 8
const REACH = 210       // px from the fire at which half its light is left
const FRONT = 46        // px it is nearer to us than the dogs
const STEPS = 20        // it is drawn again when the fire has changed by one of these
const MOON = [0.5, 0.62, 0.6]
/** Four tones of white, from the shade up. */
export const COOL = [[70, 70, 80], [128, 127, 134], [184, 182, 181], [238, 236, 231]]
export const WARM = [[104, 56, 32], [196, 112, 54], [255, 178, 98], [255, 226, 178]]

// The same by day: white, and slate in the shade; the fire is only a touch of warmth.
const DAY = [[148, 159, 174], [190, 198, 208], [226, 229, 231], [250, 249, 245]]
const DAY_WARM = [[166, 152, 146], [218, 194, 174], [248, 222, 192], [255, 242, 224]]
const STAGES = 24
const between = (a: number[][], b: number[][]) => Array.from({ length: STAGES + 1 }, (_, n) => a.map((c, i) => c.map((v, j) => Math.round(v + (b[i][j] - v) * (n / STAGES)))))
const COOLS = between(COOL, DAY)
const WARMS = between(WARM, DAY_WARM)

/** `day`: how far it is day, 0..1. */
export interface Fire { x: number; y: number; power: number; day?: number }
/** `right`: how far the fire is to the right of the dog as drawn, `up`, above its feet, in css px. `side`: which way it is drawn. */
export interface Lit { right: number; up: number; power: number; side: number; day?: number }
interface Sprite { id: string; w: number; h: number; mid: number; trickW: number; body: { w: number; h: number } }

export interface Light {
  draw(sheet: string, frame: number, at: Lit | null): void
  /** Lights a frame's px where they are. */
  tint(data: Uint8ClampedArray, w: number, at: Lit): void
}

/** The fire's light on something facing (nx, ny, nz), when it is dx to the right and dy above, in css px. */
export function fireOn(nx: number, ny: number, nz: number, dx: number, dy: number, power: number) {
  const far = Math.hypot(dx, dy, FRONT)
  return (Math.min(1.5, power) * 1.15 * Math.max(0, (nx * dx + ny * dy + nz * FRONT) / far)) / (1 + (far / REACH) ** 2)
}
/** The moon's, or by day the sun's, from the same side. */
export const moonOn = (nx: number, ny: number, nz: number, day = 0) => 0.3 + 0.12 * day + (0.42 + 0.16 * day) * Math.max(0, nx * MOON[0] + ny * MOON[1] + nz * MOON[2])
/** Which of four tones, and whether of the warm ones; `t` is the dither, -0.5..0.5, `shade` how light the thing is. */
export const toneOf = (fire: number, moon: number, t: number, shade = 1) => ({
  warm: fire / (fire + moon) + t * 0.16 > 0.42,
  tone: Math.max(0, Math.min(3, Math.round((moon + fire) * shade * 3.3 + t * 0.7))),
})

/** Which way each px faces: x to the right and y up, two to a px. */
export function facing(data: Uint8ClampedArray, w: number, h: number) {
  const solid = (i: number) => data[i * 4 + 3] > 127
  const fur = (i: number) => solid(i) && data[i * 4] > 90
  const out = new Float32Array(w * h * 2)
  /** Along each row or column: -1 at one end of a run .. 1 at the other. */
  const across = (is: (i: number) => boolean, share: number, axis: 0 | 1) => {
    const [lines, length] = axis ? [w, h] : [h, w]
    const at = (l: number, n: number) => (axis ? n * w + l : l * w + n)
    for (let l = 0; l < lines; l++) {
      for (let n = 0; n < length; n++) {
        if (!is(at(l, n))) continue
        let end = n
        while (end < length && is(at(l, end))) end++
        for (let k = n; k < end; k++) out[at(l, k) * 2 + axis] += share * (axis ? -1 : 1) * (((k - n + 0.5) / (end - n)) * 2 - 1)
        n = end
      }
    }
  }
  for (const axis of [0, 1] as const) { across(solid, 0.7, axis); across(fur, 0.35, axis) }
  // Smoothed, so that it doesn't jump from row to row.
  const soft = new Float32Array(out.length)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!solid(y * w + x)) continue
      let [sx, sy, n] = [0, 0, 0]
      for (let v = Math.max(0, y - 2); v <= Math.min(h - 1, y + 2); v++) {
        for (let u = Math.max(0, x - 2); u <= Math.min(w - 1, x + 2); u++) {
          const i = v * w + u
          if (solid(i)) { sx += out[i * 2]; sy += out[i * 2 + 1]; n++ }
        }
      }
      soft[(y * w + x) * 2] = sx / n
      soft[(y * w + x) * 2 + 1] = sy / n
    }
  }
  return soft
}

export function createLight(canvas: HTMLCanvasElement, sprite: Sprite, px: number): Light {
  const ctx = canvas.getContext('2d')
  const sheets = new Map<string, { img: HTMLImageElement; w: number; frames: Map<number, { art: ImageData; way: Float32Array }> }>()
  let shown = ''

  const frameOf = (name: string, frame: number) => {
    let s = sheets.get(name)
    if (!s) {
      const img = new Image()
      img.src = `/animation/${sprite.id}/${name}.png`
      s = { img, w: name === 'trick' ? sprite.trickW : sprite.w, frames: new Map() }
      sheets.set(name, s)
    }
    if (!s.img.complete || !s.img.naturalWidth) return null
    let f = s.frames.get(frame)
    if (!f) {
      const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
      if (!pen) return null
      pen.canvas.width = s.w
      pen.canvas.height = sprite.h
      pen.drawImage(s.img, -frame * (s.img.naturalWidth / FRAMES), 0)
      const art = pen.getImageData(0, 0, s.w, sprite.h)
      f = { art, way: facing(art.data, s.w, sprite.h) }
      s.frames.set(frame, f)
    }
    return f
  }

  const light = (data: Uint8ClampedArray, way: Float32Array, w: number, at: Lit) => {
    const h = data.length / 4 / w
    const day = at.day ?? 0
    const [cools, warms] = [COOLS[Math.round(day * STAGES)], WARMS[Math.round(day * STAGES)]]
    const mid = w === sprite.trickW && w !== sprite.w ? w / 2 : sprite.mid
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x
        const fur = data[i * 4]
        if (data[i * 4 + 3] < 128 || fur < 90) continue // its outline, eyes and nose stay dark
        const nx = way[i * 2]
        const ny = way[i * 2 + 1]
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny))
        const fire = fireOn(nx, ny, nz, at.right - (x - mid) * px, at.up - (h - y) * px, at.power)
        const { warm, tone: n } = toneOf(fire, moonOn(nx * at.side, ny, nz, day), bayer(x & 7, y & 7) - 0.5, fur > 200 ? 1 : 0.62)
        const tone = (warm ? warms : cools)[n]
        data[i * 4] = tone[0]
        data[i * 4 + 1] = tone[1]
        data[i * 4 + 2] = tone[2]
      }
    }
  }

  return {
    tint(data, w, at) { light(data, facing(data, w, data.length / 4 / w), w, at) },
    draw(sheet, frame, at) {
      if (!ctx) return
      const f = at ? frameOf(sheet, frame) : null
      if (!at || !f) {
        if (shown) { ctx.clearRect(0, 0, canvas.width, canvas.height); shown = '' }
        return
      }
      const near = { ...at, right: Math.round(at.right / 6) * 6, up: Math.round(at.up / 6) * 6, power: Math.round(at.power * STEPS) / STEPS, day: Math.round((at.day ?? 0) * STAGES) / STAGES }
      const key = `${sheet} ${frame} ${Object.values(near).join(' ')}`
      if (key === shown) return
      shown = key
      const { width: w, height: h } = f.art
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
        Object.assign(canvas.style, { width: `${w * px}px`, height: `${h * px}px`, left: `${(sprite.body.w / 2 - sprite.mid) * px}px`, bottom: '0' })
      }
      const lit = new ImageData(new Uint8ClampedArray(f.art.data), w, h)
      light(lit.data, f.way, w, near)
      ctx.putImageData(lit, 0, 0)
    },
  }
}
