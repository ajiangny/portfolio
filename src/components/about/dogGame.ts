// dogGame.ts — catch: one ball, two dogs, and a visitor who may join in
//
// Now and then two dogs in the same frame take their places and throw the ball
// to and fro, further and further apart, from one frame to another if they can;
// a missed one is run after. The visitor can pick the ball up and
// throw it anywhere, and whoever can get there fetches it and the game goes on.
// Plain functions, like dogBrain.ts, which moves the dogs.

import { BARK_S, airborne, asleep, clear, go, homeOf, hop, inView, rest, spotIn, TOSS_S, wake, type Dog, type Rng, type World } from './dogBrain.ts'

const G = 1500           // px/s²: a soft ball, slower than a dog
const LET_GO = 0.36      // seconds of a toss left when the ball leaves the paw
const MISS = 0.2
const BOUNCE = 0.55
const ROLL = 1.6         // how soon it stops rolling, 1/s
const DRAG = 26         // and what stops it for good, px/s²
const SETTLE = 0.055     // seconds for the ball to ease into a paw or a hand
const STEP = 1 / 240     // it bounces in small steps, the same at any frame rate
const EDGE = 13         // its middle keeps this far from the ends of a floor
const LIE_S = 3          // nobody wants it: it lies about this long, then crumbles
const THROW_MAX = 1700
const FAR = 9            // the longest throw, in dogs
const FURTHER = 0.45     // how often the one to catch goes further off first
const AND_ON = 0.75      // and once it is in another frame

export interface Ball {
  /** none: put away. paw: with a dog. air: on its way to one. loose: anywhere. */
  mode: 'none' | 'paw' | 'air' | 'loose' | 'held'
  x: number
  /** Its underside. */
  y: number
  /** Where a paw has it, from the dog's own spot, so it eases in and never lags. */
  px: number
  py: number
  vx: number
  vy: number
  /** The frame it lies in, once it has landed. */
  home: string
  /** Which dog has it, or threw it last. */
  by: 0 | 1
  left: number
  missed: boolean
  /** The one to catch has had its chance to go further off. */
  far: boolean
  /** Throws before they have had enough. */
  goes: number
  /** Nobody runs for it: the game is over. */
  over: boolean
  /** Gone at once, with the dogs, instead of crumbling where it lies. */
  swept: boolean
}
type Pair = [Dog, Dog]

export const makeBall = (): Ball => ({
  mode: 'none', x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, home: '', by: 0, left: 8, missed: false, far: false, goes: 0, over: false, swept: false,
})

const free = (d: Dog) => !d.busy && !airborne(d) && !asleep(d) && !d.leap && !d.chasing && !d.greets
  && (d.mode === 'idle' || d.mode === 'walk' || d.mode === 'bark')

const paw = (d: Dog, up: number) => ({ x: d.x + d.face * d.half * 0.85, y: d.y - d.half * up })
const ease = (dt: number, s: number) => 1 - Math.exp(-dt / s)

/** Taken from wherever it is now. */
function take(b: Ball, d: Dog) {
  b.mode = 'paw'
  b.px = b.x - d.x
  b.py = b.y - d.y
}

function drop(b: Ball, over: boolean) {
  if (b.mode === 'paw') b.vx = 0
  if (b.mode === 'paw' || !b.vy) b.vy = 1
  b.home = ''
  b.mode = 'loose'
  b.over = over
  b.left = LIE_S
}

function putAway(b: Ball, rng: Rng) {
  b.mode = 'none'
  b.swept = false
  b.left = 14 + rng() * 22
}

/** Gone with the dogs. */
export function hide(b: Ball, dogs: Pair) {
  if (b.mode === 'none') return
  for (const d of dogs) d.playing = false
  b.mode = 'none'
  b.swept = true
  b.left = 8
}

function quit(b: Ball, dogs: Pair) {
  for (const d of dogs) d.playing = false
  drop(b, true)
}

/** One can throw to the other from where they are. */
const inReach = (d: Dog, o: Dog, w: World) => d.home === o.home
  || (Math.hypot(o.x - d.x, o.y - d.y) < FAR * w.tall && inView(homeOf(d, w), w) && inView(homeOf(o, w), w))

/** Off to where the throw is longer: along its frame, or over to another. */
function goLong(o: Dog, d: Dog, w: World, rng: Rng) {
  const now = Math.abs(o.x - d.x)
  const longer = (x: number) => Math.abs(x - d.x) > now + w.tall * 0.8 && Math.abs(x - d.x) < FAR * w.tall * 0.9
  if (o.stay < 7) {
    const ways = w.frames.filter((f) => f.id !== o.home && f.id !== d.home && longer((f.x0 + f.x1) / 2))
      .map((f) => ({ f, by: rng() })).sort((p, q) => p.by - q.by)
    if (ways.some(({ f }) => hop(o, d, w, rng, f.id))) return true
  }
  const f = homeOf(o, w)
  const x = spotIn(f, o.half, null, rng, o.x > d.x ? f.hi : f.lo)
  if (!longer(x) || !clear(f, o.half, x)) return false
  go(o, 'run', x)
  return true
}

/** Places a throw apart, facing; or from where they are, in two frames. */
function begin(b: Ball, dogs: Pair, w: World, rng: Rng) {
  if (dogs[0].home !== dogs[1].home) {
    for (const d of dogs) { rest(d, 'idle', 0); d.playing = true }
    serve(b, dogs, rng)
    return
  }
  const f = homeOf(dogs[0], w)
  const [l, r] = dogs[0].x < dogs[1].x ? dogs : [dogs[1], dogs[0]]
  const mid = (l.x + r.x) / 2
  const xl = spotIn(f, l.half, null, rng, mid - w.tall * 1.3)
  const xr = spotIn(f, r.half, xl, rng, Math.max(mid, xl) + w.tall * 1.3)
  if (xr - xl < w.tall * 1.1 || !clear(f, l.half, xl) || !clear(f, r.half, xr)) { b.left = 6; return }
  go(l, 'walk', xl)
  go(r, 'walk', xr)
  l.playing = r.playing = true
  serve(b, dogs, rng)
}

function serve(b: Ball, dogs: Pair, rng: Rng) {
  b.by = rng() < 0.5 ? 0 : 1
  Object.assign(b, paw(dogs[b.by], 1.1))
  take(b, dogs[b.by])
  b.left = 0.6
  b.far = false
  b.goes = 6 + Math.floor(rng() * 6)
}

function fly(b: Ball, to: { x: number; y: number }, s: number) {
  b.vx = (to.x - b.x) / s
  b.vy = (to.y - b.y) / s - (G * s) / 2
  b.left = s
}

function roll(b: Ball, w: World, dt: number) {
  const lo = Math.min(...w.frames.map((f) => f.x0)) + EDGE
  const hi = Math.max(...w.frames.map((f) => f.x1)) - EDGE
  b.x += b.vx * dt
  if (b.x < lo || b.x > hi) { b.x = Math.max(lo, Math.min(hi, b.x)); b.vx *= -BOUNCE }
  const on = w.frames.find((f) => f.id === b.home)
  if (on && b.vy === 0) {
    b.y = on.floor
    b.vx *= Math.exp(-dt * ROLL)
    b.vx -= Math.sign(b.vx) * Math.min(Math.abs(b.vx), DRAG * dt)
    if (b.x < on.lo + EDGE || b.x > on.hi - EDGE) { b.x = Math.max(on.lo + EDGE, Math.min(on.hi - EDGE, b.x)); b.vx *= -BOUNCE }
    return
  }
  b.vy += G * dt
  const y = b.y + b.vy * dt
  const off = (x0: number, x1: number) => Math.max(0, x0 - b.x, b.x - x1)
  const under = w.frames.filter((f) => f.floor >= b.y - 0.5 && f.floor <= y && off(f.x0, f.x1) < 12).sort((p, q) => p.floor - q.floor)[0]
    ?? (y > Math.max(...w.frames.map((f) => f.floor)) ? [...w.frames].sort((p, q) => off(p.x0, p.x1) - off(q.x0, q.x1) || q.floor - p.floor)[0] : undefined)
  if (!under) { b.y = y; return }
  b.home = under.id
  b.y = under.floor
  b.vy = b.vy > 160 ? -b.vy * BOUNCE : 0
  b.vx *= 0.85
}

/** Whoever is nearest goes after it; from another frame if it can be reached. */
function fetch(b: Ball, dogs: Pair, w: World, rng: Rng) {
  const ready = ([0, 1] as const).filter((i) => dogs[i].playing || dogs[i].mode === 'dance' || free(dogs[i]))
  const near = ready.filter((i) => dogs[i].home === b.home && !dogs[i].leap && !airborne(dogs[i]))
    .sort((i, j) => Math.abs(dogs[i].x - b.x) - Math.abs(dogs[j].x - b.x))[0]
  if (near === undefined) {
    if (ready.some((i) => dogs[i].leap || airborne(dogs[i]))) return true // on its way
    const i = ready.find((n) => hop(dogs[n], dogs[1 - n], w, rng, b.home))
    if (i !== undefined) dogs[i].playing = true
    else for (const d of dogs) d.playing = false
    return i !== undefined
  }
  const d = dogs[near]
  const f = homeOf(d, w)
  const to = Math.max(f.lo + d.half, Math.min(f.hi - d.half, b.x))
  d.playing = true
  if (Math.abs(to - d.x) < d.half * 0.6) {
    if (b.y < d.y - d.half * 2) return true // still bouncing over its head
    rest(d, 'idle', 0)
    take(b, d)
    b.by = near
    b.left = 0.7
    b.far = false
    if (!b.goes) b.goes = 5 + Math.floor(rng() * 5)
    return true
  }
  go(d, 'run', to)
  return true
}

function hold(b: Ball, dogs: Pair, w: World, dt: number, rng: Rng) {
  const d = dogs[b.by]
  const o = dogs[1 - b.by]
  if (!d.playing) { quit(b, dogs); return }
  const at = paw(d, d.mode === 'toss' ? 1.8 : 1.1)
  const k = ease(dt, SETTLE)
  b.px += (at.x - d.x - b.px) * k
  b.py += (at.y - d.y - b.py) * k
  b.x = d.x + b.px
  b.y = d.y + b.py
  b.home = d.home
  if (d.mode === 'toss') {
    if (d.left > LET_GO) return
    b.mode = 'air'
    b.missed = rng() < MISS
    b.goes--
    const to = paw(o, 1.3)
    const long = Math.hypot(to.x - b.x, to.y - b.y)
    const s = 0.62 + Math.min(long, 350) / 900 + Math.max(0, long - 350) / 1700 // a long one goes flatter
    if (b.missed) fly(b, { x: o.x + d.face * w.tall * 0.6, y: o.y - o.half * 2.4 }, s)
    else fly(b, to, s)
    return
  }
  b.left -= dt
  if (!o.playing || (!o.leap && !airborne(o) && !inReach(d, o, w))) {
    // Alone with it: call the other one over, and give up if nobody comes.
    if (free(o) || o.playing) {
      if (inReach(d, o, w)) o.playing = true
      else if (!o.leap && !airborne(o) && hop(o, d, w, rng, d.home)) o.playing = true
    }
    if (b.left < -4) quit(b, dogs)
    return
  }
  if (d.mode !== 'idle' || o.mode !== 'idle') { if (b.left < -14) quit(b, dogs); return }
  d.face = o.x > d.x ? 1 : -1
  o.face = d.x > o.x ? 1 : -1
  if (b.left > 0) return
  if (o.home === d.home && Math.abs(o.x - d.x) < w.tall) {
    // Too close to throw: the other one backs off.
    const f = homeOf(o, w)
    const right = (f.lo + f.hi) / 2 > d.x
    const x = spotIn(f, o.half, d.x, rng, d.x + (right ? 1 : -1) * w.tall * 2)
    if (Math.abs(x - d.x) < w.tall * 0.8) { quit(b, dogs); return }
    go(o, 'run', x)
    b.left = 0.3
    return
  }
  if (b.goes <= 0) {
    quit(b, dogs)
    rest(d, 'bark', BARK_S)
    rest(o, 'bark', BARK_S)
    return
  }
  if (!b.far) {
    const apart = o.home !== d.home
    b.far = true
    if (rng() < (apart ? AND_ON : FURTHER) && goLong(o, d, w, rng)) {
      b.far = apart // one that has just leapt over lands at the near side: it may go on
      b.left = 0.3
      return
    }
  }
  rest(d, 'toss', TOSS_S)
}

export function stepGame(b: Ball, dogs: Pair, w: World, dt: number, rng: Rng) {
  if (b.mode === 'held') {
    // All eyes on it.
    for (const d of dogs) if (d.mode === 'idle') d.face = b.x > d.x ? 1 : -1
    return
  }
  if (b.mode === 'none') {
    b.left -= dt
    if (b.left > 0 || !free(dogs[0]) || !free(dogs[1])) return
    if (inReach(dogs[0], dogs[1], w)) { begin(b, dogs, w, rng); return }
    // One goes over to the other, unless it was put where it is just now.
    const comes = ([0, 1] as const).some((i) => dogs[i].stay < 7 && hop(dogs[i], dogs[1 - i], w, rng, dogs[1 - i].home))
    if (!comes) b.left = 6
    return
  }
  if (b.mode === 'paw') { hold(b, dogs, w, dt, rng); return }
  if (b.mode === 'air') {
    const o = dogs[1 - b.by]
    b.x += b.vx * dt
    b.vy += G * dt
    b.y += b.vy * dt
    b.left -= dt
    if (!o.playing) { quit(b, dogs); return }
    if (b.left > 0) return
    if (b.missed) { drop(b, false); return }
    b.by = b.by ? 0 : 1
    take(b, o)
    b.left = 0.35 + rng() * 0.3
    b.far = false
    o.squash = 0.8
    return
  }
  for (let t = dt; t > 1e-6; t -= STEP) roll(b, w, Math.min(t, STEP))
  const landed = b.vy === 0 || w.frames.some((f) => f.id === b.home)
  if (!b.over && landed && fetch(b, dogs, w, rng)) return
  b.left -= dt
  if (b.left <= 0) { for (const d of dogs) d.playing = false; putAway(b, rng) }
}

/** Asked for by the visitor: it turns up in front of a dog, which goes for it. */
export function summon(b: Ball, dogs: Pair, w: World, i: 0 | 1) {
  const d = dogs[i]
  const f = homeOf(d, w)
  d.busy = false
  for (const a of dogs) {
    if (asleep(a)) wake(a)
    // Both watch it come; one that is up to something elsewhere is called later.
    a.playing = a.home === d.home && !airborne(a) && !a.leap
    if (a.playing && a.mode !== 'wake') { a.chasing = false; rest(a, 'idle', 0) }
  }
  const side = d.x + d.face * w.tall < f.hi - EDGE && d.x + d.face * w.tall > f.lo + EDGE ? d.face : -d.face
  b.x = Math.max(f.lo + EDGE, Math.min(f.hi - EDGE, d.x + side * w.tall))
  b.y = f.floor - w.tall * 1.3
  b.vx = 0
  b.goes = 0
  b.vy = -260
  drop(b, false)
}

export function pickUp(b: Ball) {
  b.mode = 'held'
  b.vx = b.vy = 0
}

export function moveBall(b: Ball, x: number, y: number, dt: number) {
  if (dt <= 0) return
  const dx = (x - b.x) * ease(dt, 0.022)
  const dy = (y - b.y) * ease(dt, 0.022)
  const k = ease(dt, 0.04)
  b.vx += (dx / dt - b.vx) * k
  b.vy += (dy / dt - b.vy) * k
  b.x += dx
  b.y += dy
}

/** Thrown by the visitor: a new game for whoever gets it. */
export function throwBall(b: Ball, dogs: Pair, w: World) {
  b.vx = Math.max(-THROW_MAX, Math.min(THROW_MAX, b.vx))
  b.vy = Math.max(-THROW_MAX, Math.min(THROW_MAX, b.vy)) || 1
  // Let go through a floor: up on to it.
  const f = w.frames.find((g) => b.x >= g.x0 && b.x <= g.x1 && b.y > g.floor && b.y <= g.bottom)
  if (f) b.y = f.floor - 1
  b.goes = 0
  drop(b, false)
  for (const d of dogs) if (asleep(d)) wake(d)
}
