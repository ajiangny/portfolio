// dogBall.ts — draws the ball Chanel and Coco play with (dogGame.ts moves it)
//
// It is made of loose dots: they fly in from all round to form it, a few at its
// edge keep coming and going, and it sheds some behind it when it moves fast.
// Left lying, it crumbles where it is, from the top down. By a fire it is lit by that
// and the moon, as the dogs are (dogLight.ts).

import { bayer } from '../style/dither'
import { COOL, fireOn, moonOn, toneOf, WARM, type Fire } from './dogLight'
import type { Ball } from './dogGame'

export const BALL = 13   // across, in art pixels
const FIELD = 75         // and the canvas, with room for the loose dots
const FORM_S = 0.7
const CRUMBLE_S = 2.6
const FALL_S = 0.75      // one dot of it, from coming loose to gone
const SQUASH_S = 0.16
const TRAIL_S = 0.34
const TRAIL_MAX = 60
const INK = '#0e0e10'
const DARK = 'rgb(140 8 12)'
const RED = 'rgb(238 14 16)'
const BONE = '#eeece7'
const CYAN = 'rgb(14 236 231)'
const css = (tones: number[][]) => tones.map((c) => `rgb(${c.join(' ')})`)
// By the moon and by a fire, from the shade up.
const REDS = [css([[62, 10, 20], [118, 14, 26], [176, 20, 30], [218, 58, 60]]), css([[96, 16, 10], [200, 40, 16], [255, 88, 36], [255, 190, 120]])]
const WHITES = [css(COOL), css(WARM)]

interface Dot {
  x: number; y: number // from the middle
  light: number        // 0..1, a sphere lit from the upper left
  grain: number        // its place in the dither
  edge: boolean
  away: number         // the way it comes in
  far: number
  late: number
  beat: number
}
interface Crumb { x: number; y: number; vx: number; vy: number; left: number; ink: string }

// Always the same scatter, so it forms the same way each time.
export const hash = (n: number) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v) }

/** How a dot of something flies in: from which way, how far, how late (0–0.45), and a number of its own. */
export const flight = (x: number, y: number, n: number) => ({
  away: Math.atan2(y, x) + (hash(n) - 0.5) * 1.6,
  far: 9 + hash(n + 500) * 18,
  late: hash(n + 900) * 0.45,
  beat: hash(n + 1300),
})
/** Its colour while it is loose. */
export const DOT_INKS = (beat: number) => (beat < 0.16 ? CYAN : beat > 0.8 ? BONE : RED)

const DOTS: Dot[] = []
for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) {
  const d = Math.hypot(x, y) / (BALL / 2)
  if (d > 1) continue
  const n = (y + 6) * BALL + x + 6
  const z = Math.sqrt(1 - d * d)
  DOTS.push({
    x, y, edge: d > 0.8,
    light: Math.max(0, (-0.5 * x - 0.62 * y) / (BALL / 2) + 0.6 * z),
    grain: bayer((x + 6) & 7, (y + 6) & 7),
    ...flight(x, y, n),
  })
}

export function createBall(el: HTMLElement, px: number) {
  const canvas = el.querySelector('canvas')!
  const ctx = canvas.getContext('2d')
  const r = (BALL / 2) * px
  canvas.width = canvas.height = FIELD
  canvas.style.width = canvas.style.height = `${FIELD * px}px`
  canvas.style.transformOrigin = `0 ${r}px` // the ground under it
  const dpr = window.devicePixelRatio || 1
  const snap = (v: number) => Math.round(v * dpr) / dpr
  const mid = (FIELD - 1) / 2
  const crumbs: Crumb[] = []
  let k = 0
  let crumbling = -1 // seconds into it
  let there = false
  let t = 0
  let angle = 0
  let x = 0
  let y = 0
  let lastVy = 0
  let squash = 0
  let hit = 0
  let shed = 0
  let at = ''
  let shape = ''

  const put = (dx: number, dy: number, ink: string) => {
    ctx!.fillStyle = ink
    ctx!.fillRect(mid + Math.round(dx), mid + Math.round(dy), 1, 1)
  }

  const paint = (fire: Fire | null) => {
    if (!ctx) return
    ctx.clearRect(0, 0, FIELD, FIELD)
    for (const c of crumbs) put((c.x - x) / px, (c.y - y) / px, c.ink)
    const sin = Math.sin(angle)
    const cos = Math.cos(angle)
    for (const d of DOTS) {
      let slip = 0
      let drift = 0
      if (crumbling >= 0) {
        // The top goes first; each dot slides off and lies a moment on the floor.
        const age = crumbling - ((d.y + 6) / 12 * 0.45 + d.late * 1.2) * (CRUMBLE_S - FALL_S)
        if (age > FALL_S * (0.6 + d.beat * 0.4)) continue
        if (age > 0) { slip = 70 * age * age; drift = (d.beat - 0.5) * 16 * age }
      }
      const come = Math.max(0, Math.min(1, (k - d.late) / 0.55))
      if (come <= 0) continue
      // Now and then a dot at the edge lifts off and settles back.
      const beat = (t * 0.55 + d.beat) % 1
      const lift = d.edge && !slip && beat < 0.22 ? Math.sin((beat / 0.22) * Math.PI) * 2.6 : 0
      const out = (1 - come) ** 2 * d.far + lift
      const loose = out > 0.8
      // The stripe goes round with it, and is dithered into the red.
      const stripe = Math.max(0, 1 - Math.abs(d.y * cos - d.x * sin) / 2.1)
      const lit = () => {
        const [nx, ny] = [d.x / (BALL / 2), -d.y / (BALL / 2)]
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny))
        const { warm, tone } = toneOf(fireOn(nx, ny, nz, fire!.x - x - d.x * px, y + d.y * px - fire!.y, fire!.power), moonOn(nx, ny, nz, fire!.day), d.grain - 0.5)
        return (stripe > 0.35 + d.grain * 0.3 ? WHITES : REDS)[+warm][tone]
      }
      const ink = loose ? DOT_INKS(d.beat) : fire ? lit()
        : d.light * 1.15 - 0.62 + stripe * 0.4 > d.grain * 0.9 ? BONE
          : d.light * 1.1 + 0.3 > d.grain ? RED
            : d.edge ? DARK : INK
      put(d.x + drift + Math.cos(d.away) * out, Math.min(6, d.y + slip) + Math.sin(d.away) * out, ink)
    }
  }

  /** Where it is (its lowest point), and how much of it is there. */
  const now = () => ({ x, y: y + r, solid: crumbling >= 0 ? 1 - crumbling / CRUMBLE_S : k })

  return (b: Ball, dt: number, fire: Fire | null = null) => {
    const shown = b.mode !== 'none'
    if (shown && !there) { k = 0; crumbs.length = 0; crumbling = -1 }
    if (!shown && there && !b.swept) crumbling = 0
    there = shown
    const was = k
    if (crumbling >= 0 && !b.swept) { if ((crumbling += dt) > CRUMBLE_S) { crumbling = -1; k = 0 } }
    else k = Math.max(0, Math.min(1, k + (shown ? dt : -dt) / FORM_S))
    if (k <= 0) {
      if (was > 0) { el.style.visibility = 'hidden'; crumbs.length = 0 }
      return now()
    }
    if (was <= 0) { el.style.visibility = 'visible'; x = b.x; y = b.y - r }
    t += dt
    if (shown) {
      const dx = b.x - x
      const dy = b.y - r - y
      if (b.mode === 'loose' || b.mode === 'air') angle += dx / r
      x = b.x
      y = b.y - r
      // Dots left behind, more of them the faster it goes.
      const speed = dt > 0 ? Math.hypot(dx, dy) / dt : 0
      shed = speed > 140 ? shed + Math.min(speed, 1100) * dt * 0.11 : 0
      for (; shed >= 1; shed--) {
        if (crumbs.length >= TRAIL_MAX) continue
        const a = Math.random() * Math.PI * 2
        const far = Math.sqrt(Math.random()) * r * 0.95
        const back = Math.random()
        const pick = Math.random()
        crumbs.push({
          x: x - dx * back + Math.cos(a) * far, y: y - dy * back + Math.sin(a) * far,
          vx: (dx / dt) * 0.45, vy: (dy / dt) * 0.45,
          left: TRAIL_S * (0.4 + Math.random() * 0.6),
          ink: pick < 0.14 ? CYAN : pick > 0.82 ? BONE : RED,
        })
      }
      // A bounce: it was falling, and now it isn't.
      if (b.mode === 'loose' && lastVy > 120 && b.vy <= 0) { squash = 1; hit = Math.min(1, lastVy / 900) }
      lastVy = b.mode === 'loose' ? b.vy : 0
    }
    for (let i = crumbs.length - 1; i >= 0; i--) {
      const c = crumbs[i]
      c.x += c.vx * dt
      c.y += c.vy * dt
      if ((c.left -= dt) <= 0) crumbs.splice(i, 1)
    }
    squash = Math.max(0, squash - dt / SQUASH_S)
    paint(fire)
    const to = `translate(${snap(x)}px, ${snap(y)}px)`
    if (to !== at) el.style.transform = at = to
    const s = Math.sin(squash * Math.PI) * hit
    const sq = s > 0.01 ? `${(1 + s * 0.2).toFixed(3)} ${(1 - s * 0.26).toFixed(3)}` : ''
    if (sq !== shape) canvas.style.scale = shape = sq
    return now()
  }
}
