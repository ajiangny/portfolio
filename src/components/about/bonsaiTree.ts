// bonsaiTree.ts — prints the bonsai in the site's dither
//
// The artwork (six levels in /public/animation/bonsai, 8 swaying frames of
// 128×128 each) is never shown as it is: it is read as light and shade, scaled
// smoothly to the size asked for, and printed as bone dots through the 8×8 Bayer
// matrix on the background's 2px grid, orange pushed one way and blue the other.
// A change of level fades the light underneath, so the dots themselves regroup.
// The pot sits on the same pixels in every level, so it never moves.

export const TREE_PX = 128
export const HEADROOM = 10 // rows no level reaches; the layout may overlap them
export const FOOTROOM = 8  // and rows under the pot
export const DOT = 2       // css px, as GRADIENT.DITHER_CSS_PX

const FRAMES = 8
const LEVELS = 6
const RIM = 105            // the pot's top row; level 0 is the pot alone
const FRAME_MS = 190
const CHANGE_MS = 650
const SHADE = 0.2          // light on the darkest parts: enough dots to hold a thin branch together
const SPLIT = 0.3          // orange/blue offset in dots, at rest and mid-change
const SPLIT_CHANGE = 2.2

const BAYER = (() => {
  const m = new Float32Array(64)
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    let v = 0
    for (let b = 0; b < 3; b++) v = (v << 2) | ((((x >> b) ^ (y >> b)) & 1) << 1) | ((y >> b) & 1)
    m[y * 8 + x] = ((v + 0.5) / 64) * 255
  }
  return m
})()

/** Both 0..1, TREE_PX square: where there is tree, and how brightly lit it is. */
interface Art { mask: Float32Array; light: Float32Array }

const blur = (src: Float32Array, side: number) => {
  const N = TREE_PX
  const mid = 1 - 2 * side
  const a = new Float32Array(src.length)
  const b = new Float32Array(src.length)
  for (let i = 0; i < src.length; i++) {
    const x = i % N
    a[i] = src[i] * mid + ((x ? src[i - 1] : 0) + (x < N - 1 ? src[i + 1] : 0)) * side
  }
  for (let i = 0; i < src.length; i++) b[i] = a[i] * mid + ((a[i - N] ?? 0) + (a[i + N] ?? 0)) * side
  return b
}

const loadLevel = (level: number) => new Promise<Art[]>((resolve, reject) => {
  const img = new Image()
  img.onload = () => {
    const c = document.createElement('canvas')
    c.width = TREE_PX * FRAMES
    c.height = TREE_PX
    const ctx = c.getContext('2d', { willReadFrequently: true })
    if (!ctx) return reject(new Error('no 2d canvas'))
    ctx.drawImage(img, 0, 0)
    resolve(Array.from({ length: FRAMES }, (_, f) => {
      const { data } = ctx.getImageData(f * TREE_PX, 0, TREE_PX, TREE_PX)
      const solid = new Float32Array(TREE_PX * TREE_PX)
      const lit = new Float32Array(solid.length)
      for (let i = 0; i < solid.length; i++) {
        solid[i] = data[i * 4 + 3] > 127 ? 1 : 0
        lit[i] = solid[i] && data[i * 4] > 120 ? 1 : 0
      }
      // The art's own checkerboard shading averages out into real mid-tones.
      const near = blur(solid, 0.22)
      const light = blur(lit, 0.22).map((v, i) => (near[i] > 0.05 ? Math.min(1, v / near[i]) : 0))
      return { mask: blur(solid, 0.1), light }
    }))
  }
  img.onerror = () => reject(new Error(`bonsai level ${level} failed to load`))
  img.src = `/animation/bonsai/level-${level}.png`
})

export interface BonsaiTree {
  /** Head for a level; `now` skips the change. */
  set(level: number, now?: boolean): void
  /** Draw this moment on `n`×`n` dots, if it differs from the last one. */
  draw(time: number, n: number, still: boolean): void
}

export function createBonsaiTree(canvas: HTMLCanvasElement): BonsaiTree {
  const ctx = canvas.getContext('2d')
  const levels: Art[][] = []
  const tones = new Map<number, Uint8Array>() // level × frame, scaled to n
  let n = 0
  let image: ImageData | null = null
  let now = new Float32Array(0)    // the light as last drawn, 0..255
  let before = new Float32Array(0) // …and as it was when the change set off
  let target = 0
  let start = 0                    // of the change; 0: at the next draw, -1: none running
  let drawnFrame = -1

  Promise.all(Array.from({ length: LEVELS }, (_, i) => loadLevel(i + 1)))
    .then((l) => { levels.push(...l); start = -1; drawnFrame = -1 })
    .catch((e) => console.warn('[bonsai]', e))

  const toneOf = (level: number, frame: number) => {
    const key = level * FRAMES + frame
    const have = tones.get(key)
    if (have) return have
    const { mask, light } = levels[Math.max(1, level) - 1][frame]
    const out = new Uint8Array(n * n)
    for (let y = 0; y < n; y++) {
      const v = Math.max(0, Math.min(TREE_PX - 1.001, ((y + 0.5) * TREE_PX) / n - 0.5))
      if (level === 0 && v < RIM - 0.5) continue
      const v0 = v | 0
      const fy = v - v0
      for (let x = 0; x < n; x++) {
        const u = Math.max(0, Math.min(TREE_PX - 1.001, ((x + 0.5) * TREE_PX) / n - 0.5))
        const u0 = u | 0
        const fx = u - u0
        const i = v0 * TREE_PX + u0
        const at = (a: Float32Array) =>
          (a[i] * (1 - fx) + a[i + 1] * fx) * (1 - fy) + (a[i + TREE_PX] * (1 - fx) + a[i + TREE_PX + 1] * fx) * fy
        if (at(mask) > 0.5) out[y * n + x] = 255 * (SHADE + (1 - SHADE) * at(light))
      }
    }
    tones.set(key, out)
    return out
  }

  return {
    set(level, skip = false) {
      if (level === target) return
      target = level
      before.set(now)
      start = skip ? -1 : 0
      drawnFrame = -1
    },
    draw(time, size, still) {
      if (!ctx || !levels.length || size < 8) return
      if (size !== n) {
        n = canvas.width = canvas.height = size
        image = ctx.createImageData(n, n)
        now = new Float32Array(n * n)
        before = new Float32Array(n * n)
        tones.clear()
        start = -1
        drawnFrame = -1
      }
      const frame = still ? 0 : Math.floor(time / FRAME_MS) % FRAMES
      if (start < 0 && frame === drawnFrame) return
      if (start === 0) start = time
      const k = start < 0 ? 1 : Math.min(1, (time - start) / CHANGE_MS)
      if (k === 1) start = -1

      const tone = toneOf(target, frame)
      for (let i = 0; i < now.length; i++) now[i] = before[i] + (tone[i] - before[i]) * k
      if (k === 1) now.set(tone)

      const split = SPLIT + (SPLIT_CHANGE - SPLIT) * 4 * k * (1 - k)
      const whole = Math.floor(split)
      const part = split - whole
      const { data } = image!
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const i = y * n + x
        const th = BAYER[(y & 7) * 8 + (x & 7)]
        const at = (dx: number) => (x + dx < 0 || x + dx >= n ? 0 : now[i + dx])
        const red = at(whole) * (1 - part) + at(whole + 1) * part > th
        const cyan = at(-whole) * (1 - part) + at(-whole - 1) * part > th
        const o = i * 4
        const both = red && cyan
        data[o] = both ? 238 : red ? 255 : 92
        data[o + 1] = both ? 236 : red ? 112 : 146
        data[o + 2] = both ? 231 : red ? 48 : 255
        data[o + 3] = red || cyan ? 255 : 0
      }
      ctx.putImageData(image!, 0, 0)
      drawnFrame = frame
    },
  }
}
