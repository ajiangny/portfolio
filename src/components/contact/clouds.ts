// clouds.ts — the camp's clouds: heaps of billows, printed in dots, that go by without end
//
// Each is built once: balls on balls on balls over a flat foot, lit from one side, as a sheet
// of how much cloud and how much shade there is. campScene.ts prints it through the dither,
// which stays where it is on the screen while the cloud goes by under it, so nothing flickers.
// The cursor's draught blows the dots along (createDraught). All in dots. Pure.
import type { Cloud } from './campLayout'

const SPEED = [2.2, 5.2]  // dots/s: the far, low ones .. the near, high ones
const CELL = 4            // dots to a cell of the draught
const DRAUGHT = {
  WIDE: 17,               // dots either side of the cursor's way
  FAST: 520,              // dots/s: as fast as it counts
  ALONG: 5.5, ASIDE: 3.2, // of its speed, /s: carried along with it, and pushed aside
  MOST: 26,               // dots from its place, at most
  K: 26, C: 6.4,          // the way back: a little past, and to rest
}

const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

interface Ball { x: number; y: number; z: number; r: number; nx: number; ny: number }

/** The billows of a cloud, in widths of it: across from the middle, up from the foot, towards us. */
function billows(shape: number): Ball[] {
  const rnd = (i: number, j: number) => hash(i + shape * 17.3, j + shape * 5.1)
  const peak = [-0.12, 0.16, 0.02][shape % 3]
  const tall = [0.46, 0.34, 0.2][shape % 3]
  const top = (x: number) => tall * Math.exp(-(((x - peak) / 0.21) ** 2)) + 0.11 * Math.sqrt(Math.max(0, 1 - (x / 0.47) ** 2))
  const out: Ball[] = []
  for (let i = 0; i < 9; i++) {
    const x = -0.4 + 0.1 * i + (rnd(i, 1) - 0.5) * 0.05
    const high = top(x)
    for (let y = 0, j = 0; y < high - 0.02; j++) {
      const r = (0.075 + 0.045 * rnd(i, j + 9)) * (1 - 0.25 * (y / (tall + 0.1)))
      out.push({ x: x + (rnd(i, j + 30) - 0.5) * 0.05, y: Math.min(y + r * 0.35, high - r * 0.5), z: 0.05 * rnd(i, j + 50) - 0.12 * y, r, nx: 0, ny: 0 })
      y += r * 0.95
    }
  }
  // On each, smaller ones all round its near side, and on those again.
  let from = 0
  for (const [n, size] of [[8, 0.52], [6, 0.5]]) {
    const end = out.length
    for (let i = from; i < end; i++) for (let j = 0; j < n; j++) {
      const p = out[i]
      const a = -0.5 + ((j + rnd(i, j + 70)) / n) * (Math.PI + 1)
      const off = 0.45 + 0.5 * rnd(i, j + 90)
      const [nx, ny] = [Math.cos(a) * off, Math.sin(a) * off]
      out.push({ x: p.x + nx * p.r, y: p.y + ny * p.r, z: p.z + p.r * Math.sqrt(1 - off * off) * 0.8, r: p.r * size * (0.75 + 0.5 * rnd(i, j + 110)), nx: (p.nx + nx) * 0.6, ny: (p.ny + ny) * 0.6 })
    }
    from = end
  }
  return out
}

export interface Sheet {
  /** Its size, and where in it the middle of the foot is. */
  w: number
  h: number
  foot: { x: number; y: number }
  /** Cloud, shade by day and light by night for each dot, 0..255 (and one to spare). */
  data: Uint8Array
}

/** A cloud: always the same one. */
export function sheetOf(c: Cloud): Sheet {
  const foot = { x: Math.ceil(c.w * 0.64), y: Math.ceil(c.w * 0.68) }
  const [w, h] = [foot.x * 2, foot.y + 4]
  const data = new Uint8Array(w * h * 4)
  const near = new Float32Array(w * h).fill(-1e3)
  const light = new Float32Array(w * h)
  const to = [0.5, 0.68, 0.54] // the way to the sun
  for (const b of billows(c.shape)) {
    const [cx, cy, r] = [foot.x + b.x * c.w, foot.y - b.y * c.w, b.r * c.w]
    for (let y = Math.max(0, Math.ceil(cy - r)); y <= Math.min(h - 1, cy + r); y++) for (let x = Math.max(0, Math.ceil(cx - r)); x <= Math.min(w - 1, cx + r); x++) {
      const [dx, dy] = [(x - cx) / r, (cy - y) / r]
      const d = dx * dx + dy * dy
      if (d >= 1) continue
      const z = Math.sqrt(1 - d)
      const i = y * w + x
      if (b.z * c.w + z * r <= near[i]) continue
      near[i] = b.z * c.w + z * r
      const n = [0.5 * dx + b.nx, 0.5 * dy + b.ny, 0.45 + 0.4 * z]
      light[i] = (n[0] * to[0] + n[1] * to[1] + n[2] * to[2]) / Math.hypot(...n)
    }
  }
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { // nothing on the very edge
    const i = y * w + x
    if (near[i] < -100) continue
    const up = (foot.y - y) / c.w
    const low = 1 - smooth(0, 0.24, up)
    const shade = 0.66 * (1 - smooth(0.1, 0.84, Math.max(0, light[i]))) + 0.14 * low - 0.035
    data[i * 4] = 255 * smooth(-0.012, 0.05, up + 0.05 * (Math.sin(x / 7) * 0.5 + Math.sin(x / 2.9) * 0.3)) // the foot breaks up
    data[i * 4 + 1] = 255 * Math.max(0, shade)
    data[i * 4 + 2] = 255 * Math.max(0, light[i]) ** 3 * (1 - 0.5 * low)
  }
  return { w, h, foot, data }
}

/** Where its middle is at `time`, on a screen `wide`: out at the right, in again at the left. */
export function acrossAt(c: Cloud, time: number, wide: number, high: number, scale: number) {
  const half = c.w * 0.66
  const span = wide + 2 * half
  const speed = (SPEED[1] + (SPEED[0] - SPEED[1]) * Math.max(0, Math.min(1, c.y / high))) * scale
  return (((c.x + half + time * speed) % span) + span) % span - half
}

export interface Draught {
  cols: number
  rows: number
  /** For each cell, how far what is there has been blown, in dots: x, y. */
  data: Float32Array
  /** Whether anything still moves. */
  live: boolean
  /** On by dt; `at` is the cursor, or null. Only a moving one stirs anything. */
  blow: (at: { x: number; y: number } | null, dt: number) => void
}

/** The air of a sky this large, which the cursor stirs. */
export function createDraught(w: number, h: number): Draught {
  const [cols, rows] = [Math.ceil(w / CELL) + 1, Math.ceil(h / CELL) + 1]
  const speed = new Float32Array(cols * rows * 2)
  let was: { x: number; y: number } | null = null
  const d: Draught = {
    cols, rows, data: new Float32Array(cols * rows * 2), live: false,
    blow(at, dt) {
      const from = was
      was = at && { ...at }
      let [gx, gy] = at && from && dt > 0 ? [(at.x - from.x) / dt, (at.y - from.y) / dt] : [0, 0]
      const fast = Math.hypot(gx, gy)
      const k = Math.min(1, DRAUGHT.FAST / Math.max(1, fast))
      gx *= k
      gy *= k
      if (fast > 1 && at && from) {
        d.live = true
        // All along the way it came, so that a quick one leaves no gaps.
        const [lx, ly] = [at.x - from.x, at.y - from.y]
        const far = DRAUGHT.WIDE * 2.6
        for (let j = Math.max(0, Math.floor((Math.min(at.y, from.y) - far) / CELL)); j < Math.min(rows, (Math.max(at.y, from.y) + far) / CELL); j++) {
          for (let i = Math.max(0, Math.floor((Math.min(at.x, from.x) - far) / CELL)); i < Math.min(cols, (Math.max(at.x, from.x) + far) / CELL); i++) {
            const [x, y] = [i * CELL - from.x, j * CELL - from.y]
            const on = Math.max(0, Math.min(1, (x * lx + y * ly) / (lx * lx + ly * ly)))
            const [ox, oy] = [x - lx * on, y - ly * on]
            const off = Math.hypot(ox, oy) / DRAUGHT.WIDE
            const much = Math.exp(-off * off) * dt
            const aside = Math.min(fast, DRAUGHT.FAST) * DRAUGHT.ASIDE * Math.min(1, off * 1.5) / Math.max(off * DRAUGHT.WIDE, 0.001)
            const n = (j * cols + i) * 2
            speed[n] += (gx * DRAUGHT.ALONG + ox * aside) * much
            speed[n + 1] += (gy * DRAUGHT.ALONG + oy * aside) * much
          }
        }
      }
      if (!d.live) return
      let most = 0
      const drag = Math.exp(-DRAUGHT.C * dt)
      for (let n = 0; n < speed.length; n += 2) {
        let [x, y] = [d.data[n], d.data[n + 1]]
        if (!x && !y && !speed[n] && !speed[n + 1]) continue
        speed[n] = (speed[n] - x * DRAUGHT.K * dt) * drag
        speed[n + 1] = (speed[n + 1] - y * DRAUGHT.K * dt) * drag
        x += speed[n] * dt
        y += speed[n + 1] * dt
        const long = Math.hypot(x, y)
        if (long > DRAUGHT.MOST) { x *= DRAUGHT.MOST / long; y *= DRAUGHT.MOST / long }
        d.data[n] = x
        d.data[n + 1] = y
        most = Math.max(most, long, Math.hypot(speed[n], speed[n + 1]) * 0.2)
      }
      if (most < 0.05) { d.live = false; d.data.fill(0); speed.fill(0) }
    },
  }
  return d
}
export const DRAUGHT_CELL = CELL
