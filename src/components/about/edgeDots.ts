// edgeDots.ts — the photo's edge, still in grains
//
// As on the way in from the Hero (wallScene.ts), where bone grains gather into a
// 1-bit picture and that fills in with the real one. Here the sides never quite got
// there: going outwards the photo gives way to its own grains on ink, and those
// thin out and come loose. The cursor finishes it, from where it is outwards;
// afterwards it slowly comes apart again. Nothing leaves the picture's box.

import { bayer, DOT } from '../style/dither.ts'

const SHALLOW = 9     // dots in from the side, at least
const DEEP = 30       // and up to this many more
const FILL_S = 0.6    // a dot, to fill in
const SPREAD = 300    // dots a second the filling spreads
const BACK_S = [2, 4] // to come apart again: at the side, deepest in
const LOOSE = 9       // how far the outermost grains stray
const ASTRAY = 7      // and all of them, on their way
const INK = [14, 14, 16]
const BONE = [238, 236, 231]

const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s) }
function noise(x: number, y: number) {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const at = (a: number, b: number) => hash(a + b * 57.3 + 11)
  const ease = (t: number) => t * t * (3 - 2 * t)
  const a = ease(x - i)
  const b = ease(y - j)
  return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
}

/** A cell that is still ink, `out` from 0 (deepest in) to 1 (at the side). */
export interface EdgeDot { x: number; y: number; out: number }

/** The unfinished cells of a `w` × `h` (in dots) picture. */
export function edgeDots(w: number, h: number): EdgeDot[] {
  const dots: EdgeDot[] = []
  const reach = Math.min(1, Math.min(w, h) / 150) // less of it on a small picture
  const far = (SHALLOW + DEEP) * reach
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = Math.min(x, w - 1 - x)
      const dy = Math.min(y, h - 1 - y)
      if (dx > far && dy > far) continue
      const n = noise(x / 23, y / 23) * 0.7 + noise(x / 8 + 40, y / 8) * 0.3
      const deep = Math.min(far, (SHALLOW + DEEP * n * n * 1.5) * reach)
      const from = (d: number) => Math.max(0, 1 - d / deep)
      const out = 1 - (1 - from(dx)) * (1 - from(dy)) // the two sides pool in a corner
      if (out * 1.7 > 0.04 + hash(x * 3.7 + y * 91.3)) dots.push({ x, y, out })
    }
  }
  return dots
}

/** `light`: how bright the picture is at each dot, 0..1, once it has loaded. */
export function createPhotoEdge(canvas: HTMLCanvasElement, still: boolean, light: (w: number, h: number) => Float32Array | null) {
  const pen = canvas.getContext('2d')
  let w = 0
  let h = 0
  let dots: EdgeDot[] = []
  let grains: { i: number; x: number; y: number }[] = [] // which dots are bright, and where each strays to
  let full = new Float32Array(0) // each dot, 0 = in grains, 1 = the photo
  let px: ImageData | null = null
  let front = 0 // how far the filling has spread

  const shine = () => {
    const l = light(w, h)
    grains = []
    if (l) dots.forEach((d, i) => {
      if (l[d.y * w + d.x] ** 0.8 <= bayer(d.x, d.y) + 0.02 || hash(i + 0.9) > (1 - d.out) ** 0.7 + 0.05) return
      const turn = hash(i + 0.1) * Math.PI * 2
      const by = d.out ** 1.5 * LOOSE * (0.3 + hash(i + 0.6))
      grains.push({ i, x: Math.cos(turn) * by, y: Math.sin(turn) * by })
    })
  }

  return {
    /** In css px. */
    size(cw: number, ch: number) {
      const nw = Math.ceil(cw / DOT)
      const nh = Math.ceil(ch / DOT)
      if (!pen || nw < 1 || nh < 1) return
      canvas.style.clipPath = `inset(0 ${nw * DOT - cw}px ${nh * DOT - ch}px 0)`
      if (nw === w && nh === h) return
      const was = full.length ? Math.round(full.reduce((a, g) => a + g, 0) / full.length) : 1
      w = canvas.width = nw
      h = canvas.height = nh
      canvas.style.width = `${w * DOT}px`
      canvas.style.height = `${h * DOT}px`
      dots = edgeDots(w, h)
      full = new Float32Array(dots.length).fill(was)
      px = pen.createImageData(w, h)
      shine()
    },
    /** The picture has loaded. */
    shine,
    /** Moves on by `dt`: filling in from `at` (css px), or coming apart. True while it changes. */
    step(at: { x: number; y: number } | null, dt: number) {
      if (!pen || !px) return false
      const data = px.data
      front = at ? front + SPREAD * dt : 0
      let busy = false
      data.fill(0)
      const put = (x: number, y: number, c: number[]) => data.set([c[0], c[1], c[2], 255], (y * w + x) * 4)
      dots.forEach((d, i) => {
        const own = hash(i + 0.3)
        let g = full[i]
        if (!at) g = Math.max(0, g - dt / (BACK_S[0] + (BACK_S[1] - BACK_S[0]) * ((1 - d.out) * 0.7 + own * 0.3)))
        else if (Math.hypot(d.x - at.x / DOT, d.y - at.y / DOT) < front) g = Math.min(1, g + dt / (FILL_S * (0.6 + own * 0.8)))
        if (g !== (at ? 1 : 0)) busy = true
        full[i] = g
        if (g < 0.3 + hash(i + 0.7) * 0.5) put(d.x, d.y, INK)
      })
      for (const { i, x, y } of grains) {
        const g = full[i]
        if (g > 0.9) continue // the photo is there
        const d = dots[i]
        // Loose at rest; home as the photo arrives, drifting with their neighbours.
        const loose = still ? 1 : (1 - g / 0.9) ** 2
        const e = still ? 0 : Math.sin((g / 0.9) * Math.PI) * ASTRAY
        const turn = noise(d.x / 16, d.y / 16 + 90) * Math.PI * 4
        const gx = Math.round(d.x + x * loose + Math.cos(turn) * e)
        const gy = Math.round(d.y + y * loose + Math.sin(turn) * e)
        if (gx > 0 && gy > 0 && gx < w - 1 && gy < h - 1) put(gx, gy, BONE)
      }
      pen.putImageData(px, 0, 0)
      return busy
    },
  }
}
