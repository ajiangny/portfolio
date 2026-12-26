// stars.ts — the camp's stars, which the cursor draws in as if it were heavy
//
// Each has its place in the sky. Those near the cursor fall towards it, and round it
// they go, the near ones faster, each on an orbit of its own; let go, they swing back
// home. All in dots. Pure, so it can be tested.

export const REACH = 185       // dots from the cursor at which a star's place is out of its hold
const CELL = 26                // a star to a cell, at most
const SHARE = 0.62             // of the cells have one
const PULL = 120000            // dots³/s²: the cursor's mass
const SOFT = 22                // dots: so that nothing is flung out from the middle
const ORBIT = [9, 46]          // dots, from the nearest orbit to the farthest
const HOLD = 4.2               // /s at which a fall turns into an orbit
const HOME = { K: 9, C: 3.6 }  // the way back: a little past, and to rest
const FASTEST = 420            // dots/s
const TAIL_S = 0.2             // of its way that one leaves behind it
export const MOST_DOTS = 40    // to a star, with its tail or its arms
const GLINT = 0.02             // of 1: the kinds that have four arms, up to
const ARM = [6, 9]             // dots, upwards; to the sides they are half as long

export interface Star { hx: number; hy: number; x: number; y: number; vx: number; vy: number; kind: number; orbit: number; held: number; ax: number; ay: number }

const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }

/** The stars of a sky this large: always the same ones. */
export function starsFor(w: number, h: number, scale = 1): Star[] {
  const out: Star[] = []
  for (let j = 0; j * CELL < h; j++) for (let i = 0; i * CELL < w; i++) {
    const kind = hash(i + 21, j + 3)
    if (kind > SHARE) continue
    const x = Math.floor((i + 0.1 + 0.8 * hash(i, j)) * CELL)
    const y = Math.floor((j + 0.1 + 0.8 * hash(i + 7, j + 7)) * CELL)
    const orbit = (ORBIT[0] + (ORBIT[1] - ORBIT[0]) * hash(i + 40, j + 9)) * Math.max(0.7, scale)
    out.push({ hx: x, hy: y, x, y, vx: 0, vy: 0, kind, orbit, held: 0, ax: 0, ay: 0 })
  }
  return out
}

/** Moves them on by dt. `hold` 0..1: how much of the cursor's pull there is. */
export function moveStars(stars: Star[], at: { x: number; y: number }, hold: number, dt: number) {
  const steps = Math.max(1, Math.ceil(dt / 0.009))
  const s = dt / steps
  for (const p of stars) {
    const far = Math.hypot(p.hx - at.x, p.hy - at.y) / REACH
    const near = Math.max(0, Math.min(1, (1 - far) / 0.45))
    const held = hold * near * near * (3 - 2 * near)
    p.held = held
    if (!held && p.x === p.hx && p.y === p.hy) continue
    for (let n = 0; n < steps; n++) {
      const free = 1 - held
      let ax = ((p.hx - p.x) * HOME.K - p.vx * HOME.C) * free
      let ay = ((p.hy - p.y) * HOME.K - p.vy * HOME.C) * free
      if (held) {
        const dx = p.x - at.x
        const dy = p.y - at.y
        const d = Math.max(0.5, Math.hypot(dx, dy))
        const [ux, uy] = [dx / d, dy / d]
        const g = (PULL * d) / (d * d + SOFT * SOFT) ** 1.5
        // Near its orbit it is caught: what is left of the fall is lost, and it goes round.
        const caught = Math.max(0, Math.min(1, (2.6 * p.orbit - d) / (1.6 * p.orbit)))
        const out = p.vx * ux + p.vy * uy
        const round = p.vx * -uy + p.vy * ux
        const want = Math.sqrt(g * d)
        const inward = -g - out * HOLD * (0.25 + caught) + (d < p.orbit ? (p.orbit - d) * 60 : 0)
        const along = (want - round) * HOLD * caught
        ax += held * (ux * inward - uy * along)
        ay += held * (uy * inward + ux * along)
      }
      p.ax = ax
      p.ay = ay
      p.vx += ax * s
      p.vy += ay * s
      const v = Math.hypot(p.vx, p.vy)
      if (v > FASTEST) { p.vx *= FASTEST / v; p.vy *= FASTEST / v }
      p.x += p.vx * s
      p.y += p.vy * s
    }
    if (!held && Math.abs(p.x - p.hx) + Math.abs(p.y - p.hy) < 0.3 && Math.hypot(p.vx, p.vy) < 1) Object.assign(p, { x: p.hx, y: p.hy, vx: 0, vy: 0 })
  }
}

/** For the drawing: x, y, kind and 1 (or less, along its tail) for each dot. Returns how many. */
export function starDots(stars: Star[], into: Float32Array, still: boolean, time = 0) {
  let n = 0
  for (const p of stars) {
    const long = still ? 0 : Math.min(MOST_DOTS - 1, Math.floor(Math.hypot(p.vx, p.vy) * TAIL_S))
    const kind = p.kind * (1 - 0.92 * p.held) // the lower, the brighter
    for (let i = 0; i <= long; i++) {
      const t = long ? (i / long) * Math.min(TAIL_S, long / Math.hypot(p.vx, p.vy)) : 0 // ago: its way bends as it did
      into.set(still ? [p.hx, p.hy, p.kind, 1] : [p.x - p.vx * t + (p.ax * t * t) / 2, p.y - p.vy * t + (p.ay * t * t) / 2, kind, i ? 0.75 * (1 - i / (long + 1)) : 1], n * 4)
      n++
    }
    // At rest the brightest have four arms, which come and go as they shine; drawn in, they lose them.
    if (p.kind > GLINT || long > 2) continue
    const shine = still ? 0.8 : 0.7 + 0.3 * Math.sin(time * 0.9 + p.kind * 900)
    const up = (ARM[0] + (ARM[1] - ARM[0]) * hash(p.hx, p.hy)) * shine * (1 - p.held)
    for (const [ax, ay, size] of [[0, -1, 1], [0, 1, 1.15], [-1, 0, 0.55], [1, 0, 0.55]]) for (let i = 1; i <= up * size; i++) {
      into.set([p.x + ax * i, p.y + ay * i, p.kind, 0.9 * (1 - i / (up * size + 1)) ** 0.8], n * 4)
      n++
    }
  }
  return n
}
