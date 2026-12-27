// photoDots.ts — the photo hidden in its own dither, to be pushed clear
//
// As on the way in from the Hero (wallScene.ts), where a picture is first 1-bit
// dots, bone on ink. Here it stays that way until the cursor goes through it: every
// dot is a loose grain, shoved ahead of the cursor and out to its sides, where it
// hovers, and the photo shows in the gap. Once enough of them have been moved, the
// rest are blown right out of the frame. Left alone, they wait a moment and then drift
// back to where they belong.

import { bayer, DOT } from '../style/dither.ts'

export const BRUSH = 19  // dots, how far round the cursor it pushes
export const BALL_BRUSH = 11 // and round the dogs' ball
const RAGGED = 0.4       // how much of that is uneven
const BANK = 0.75        // how far past it they come to rest, as a share of it
const FLING = 0.35       // and further for a quick stroke, as a share of its length
const FLING_MAX = 16     // dots
const CHASE = [5, 11]    // how briskly a dot gets there, per second
export const HOLD_S = 1.2 // it hovers there
export const BACK_S = [3, 6] // then a dot takes between these to drift home
export const ENOUGH = 0.33 // of the picture pushed by hand, and the rest goes too
const SPREAD = 230       // dots a second, from the cursor outwards
export const CLEAR_HOLD_S = 10 // all of it stays clear longer
export const CLEAR_BACK_S = [9, 18] // and takes its time
const SWAY = 1.6         // dots, how far a hovering one bobs
const INK = [14, 14, 16]
const BONE = [238, 236, 231]

const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s) }
const ease = (t: number) => t * t * (3 - 2 * t)

/** The loose dots of a picture of `w` × `h`. */
export function createGrains(w: number, h: number) {
  const n = w * h
  const x = new Float32Array(n)    // how far each is from its place
  const y = new Float32Array(n)
  const toX = new Float32Array(n)  // and where it was pushed to
  const toY = new Float32Array(n)
  const away = new Float32Array(n) // 1 = there, 0 = that place is home again
  const hold = new Float32Array(n) // seconds until it sets off back
  const byHand = new Uint8Array(n) // pushed, since it was last home or all of it went
  const out = new Uint8Array(n)    // blown out of the picture, and not on its way back yet
  const slow = new Uint8Array(n)   // was blown out, and not home since
  const own = Float32Array.from({ length: n }, (_, i) => hash(i + 0.3)) // its own pace
  let at = [0, 0]   // where it was last pushed
  let front = -1    // how far from there the rest has gone; -1 when it isn't going

  const send = (i: number, gx: number, gy: number, s: number) => {
    toX[i] = gx - (i % w)
    toY[i] = gy - Math.floor(i / w)
    away[i] = 1
    hold[i] = Math.max(hold[i], s)
  }
  return {
    x, y, own, away,
    /** Its own place is empty. */
    clear: (i: number) => Math.abs(x[i]) > 0.5 || Math.abs(y[i]) > 0.5,
    /** Pushes from one point to the next, `wide` to each side, all in dots. */
    push(x0: number, y0: number, x1: number, y1: number, wide = BRUSH) {
      if (front < 0) at = [Math.max(0, Math.min(w, x1)), Math.max(0, Math.min(h, y1))]
      const dx = x1 - x0
      const dy = y1 - y0
      const long = Math.hypot(dx, dy)
      const fling = Math.min(FLING_MAX, long * FLING)
      const xa = Math.min(x0, x1) - wide
      const xb = Math.max(x0, x1) + wide
      const ya = Math.min(y0, y1) - wide
      const yb = Math.max(y0, y1) + wide
      for (let i = 0; i < n; i++) {
        if (out[i]) continue
        // Where it is bound for, not where it is: one already on its way out is left to it.
        const k = away[i] && ease(away[i])
        const gx = (i % w) + toX[i] * k
        if (gx < xa || gx > xb) continue
        const gy = Math.floor(i / w) + toY[i] * k
        if (gy < ya || gy > yb) continue
        const t = long ? Math.max(0, Math.min(1, ((gx - x0) * dx + (gy - y0) * dy) / (long * long))) : 0
        const cx = x0 + dx * t
        const cy = y0 + dy * t
        const far = Math.hypot(gx - cx, gy - cy)
        const reach = wide * (1 - RAGGED * own[i])
        if (far > reach) continue
        // Straight out from the cursor, a little to either side so that none is ploughed along for ever.
        const r = hash(i + 0.7)
        const turn = (far > 0.5 ? Math.atan2(gy - cy, gx - cx) : r * Math.PI * 2) + (r - 0.5) * 0.9
        const go = reach * 1.04 + wide * BANK * r * r + fling * r
        send(i, cx + Math.cos(turn) * go, cy + Math.sin(turn) * go, HOLD_S * (0.7 + 0.6 * r))
        if (long) byHand[i] = 1 // a resting cursor only keeps its own spot clear
      }
    },
    /** All of it goes, from this dot outwards. */
    burst(px: number, py: number) { if (front < 0) { at = [px, py]; front = 0 } },
    /** Moves on by `dt`. True while anything is out of place. */
    step(dt: number) {
      let busy = false
      let pushed = 0
      if (front >= 0) front += SPREAD * dt
      for (let i = 0; i < n; i++) {
        if (front >= 0) {
          const hx = i % w
          const hy = Math.floor(i / w)
          const dx = hx + x[i] - at[0]
          const dy = hy + y[i] - at[1]
          const far = Math.hypot(dx, dy) || 1
          if (!out[i] && far < front) {
            // On in the same direction and right out over the nearest edge, every one.
            const ux = dx / far
            const uy = dy / far
            const tx = ux > 0 ? (w - at[0]) / ux : ux < 0 ? -at[0] / ux : Infinity
            const ty = uy > 0 ? (h - at[1]) / uy : uy < 0 ? -at[1] / uy : Infinity
            const t = Math.min(tx, ty)
            const past = 4 + own[i] * 24
            send(i, at[0] + ux * t + (tx <= ty ? Math.sign(ux) * past : 0), at[1] + uy * t + (ty < tx ? Math.sign(uy) * past : 0), CLEAR_HOLD_S)
            out[i] = slow[i] = 1
            byHand[i] = 0
          }
        }
        pushed += byHand[i]
        if (!away[i] && !x[i] && !y[i]) continue
        busy = true
        if (hold[i] > 0) hold[i] -= dt
        else { out[i] = 0; const [a, b] = slow[i] ? CLEAR_BACK_S : BACK_S; away[i] = Math.max(0, away[i] - dt / (a + (b - a) * own[i])) }
        const k = ease(away[i])
        const go = 1 - Math.exp(-dt * (CHASE[0] + (CHASE[1] - CHASE[0]) * own[i]))
        x[i] += (toX[i] * k - x[i]) * go
        y[i] += (toY[i] * k - y[i]) * go
        if (!away[i] && Math.abs(x[i]) + Math.abs(y[i]) < 0.3) x[i] = y[i] = byHand[i] = slow[i] = 0
      }
      if (front > Math.hypot(w, h) * 1.2) front = -1
      else if (front < 0 && pushed > n * ENOUGH) front = 0
      return busy
    },
  }
}

/** `light`: how bright the picture is at each dot, 0..1, once it has loaded. */
export function createPhotoDither(canvas: HTMLCanvasElement, still: boolean, light: (w: number, h: number) => Float32Array | null) {
  const pen = canvas.getContext('2d')
  let w = 0
  let h = 0
  let grains = createGrains(0, 0)
  let time = 0
  let bright: Uint8Array | null = null
  let px: ImageData | null = null

  const draw = () => {
    if (!pen || !px || !bright) return
    const { data } = px
    const { x, y, own, away, clear } = grains
    data.fill(0)
    const put = (o: number, c: number[]) => { data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = 255 }
    const loose: number[][] = [[], []] // ink, then bone over it
    for (let i = 0; i < x.length; i++) {
      if (still ? away[i] <= own[i] * 0.8 : !clear(i)) put(i * 4, bright[i] ? BONE : INK)
      else if (!still) loose[bright[i]].push(i)
    }
    loose.forEach((some, is) => {
      for (const i of some) { // over the rest
        const sway = SWAY * Math.min(1, (Math.abs(x[i]) + Math.abs(y[i])) / 8)
        const turn = own[i] * 97
        const pace = 0.7 + own[i] * 0.9
        const gx = Math.round((i % w) + x[i] + Math.sin(time * pace + turn) * sway)
        const gy = Math.round(Math.floor(i / w) + y[i] + Math.cos(time * pace * 0.8 + turn * 1.7) * sway)
        if (gx >= 0 && gy >= 0 && gx < w && gy < h) put((gy * w + gx) * 4, is ? BONE : INK)
      }
    })
    pen.putImageData(px, 0, 0)
  }
  const shine = () => {
    const l = light(w, h)
    bright = l && Uint8Array.from(l, (v, i) => +(v > bayer(i % w, Math.floor(i / w)) + 0.02))
    draw()
  }

  return {
    /** In css px. */
    size(cw: number, ch: number) {
      const nw = Math.ceil(cw / DOT)
      const nh = Math.ceil(ch / DOT)
      if (!pen || nw < 1 || nh < 1) return
      canvas.style.clipPath = `inset(0 ${nw * DOT - cw}px ${nh * DOT - ch}px 0)`
      if (nw === w && nh === h) return
      w = canvas.width = nw
      h = canvas.height = nh
      canvas.style.width = `${w * DOT}px`
      canvas.style.height = `${h * DOT}px`
      grains = createGrains(w, h)
      px = pen.createImageData(w, h)
      shine()
    },
    /** The picture has loaded. */
    shine,
    /** In css px, but `wide` in dots. */
    push: (x0: number, y0: number, x1: number, y1: number, wide?: number) => grains.push(x0 / DOT, y0 / DOT, x1 / DOT, y1 / DOT, wide),
    /** In css px. */
    burst: (px: number, py: number) => grains.burst(px / DOT, py / DOT),
    /** Moves on by `dt`. True while there is more to do. */
    step(dt: number) {
      time += dt
      const busy = grains.step(dt)
      draw()
      return busy
    },
  }
}
