// dogBrain.ts — how Chanel and Coco move, fall and decide what to do
//
// Plain functions over plain objects, in the layer's px, with no DOM and no
// clock, so test/dogBrain.test.mjs can run them. `x` is a dog's middle and `y`
// the ground under its feet. Dogs.tsx draws the result.

const GRAVITY = 2600     // px/s²
const THROW_MAX = 1500   // px/s
const BOUNCE = 0.4       // speed kept off the side of the grid
const LAND_S = 0.2
const CROUCH_S = 0.17
const LEAP_G = 1900      // px/s², a little floatier than falling
const LEAP_V = 620       // px/s along, at most
const HOP = 0.36         // how far a leap clears the higher floor, in dogs
// How far a dog can get from one frame to another, in dogs.
const REACH = { across: 3.4, up: 2.4, down: 3.4 }
const BEAT_S = 1.78      // two turns of the dance, then the other way
const PLACED_S = 14      // stays where it was put at least this long
export const DOZE_S = 0.9 // lying down; getting up is the same backwards
export const TOSS_S = 0.75
export const BARK_S = 0.8 // one bark; they always finish it
const FLOOR = 8          // px between a frame's lower edge and the feet
const TALL = 1.15        // a frame lower than this many dogs is stood on, not in

export type Mode = 'away' | 'idle' | 'walk' | 'run' | 'bark' | 'trick' | 'held' | 'fall' | 'land' | 'crouch' | 'leap'
  | 'doze' | 'nap' | 'wake' | 'dance' | 'toss' | 'eat' | 'talk'
export type Side = -1 | 1
export type Rng = () => number

export interface Box { id: string; x0: number; x1: number; top: number; bottom: number }

export interface Frame extends Box {
  floor: number
  /** How far along it there is ground. */
  lo: number
  hi: number
  /** Where links and buttons are at dog height. */
  blocked: [number, number][]
}

export interface World {
  frames: Frame[]
  /** The part of the layer on screen, top to bottom. */
  view: [number, number]
  /** The tallest dog. */
  tall: number
  /** Something to dance to. */
  music: boolean
  /** The visitor hasn't moved for a while. */
  quiet: boolean
  /** Where the pointer is. */
  eye: { x: number; y: number } | null
  /** Where along the ground there is a fire to sit by. */
  warm?: number
}

export interface Dog {
  half: number   // half the body's width
  walk: number   // px/s
  run: number
  trickS: number
  mode: Mode
  x: number
  y: number
  vx: number
  vy: number
  face: Side
  /** The frame it lives in. */
  home: string
  target: number
  /** Seconds until it thinks again. */
  left: number
  /** Seconds before it sets off after the other one. */
  chaseIn: number
  chasing: boolean
  /** In a game of catch, which says what it does (dogGame.ts). */
  playing: boolean
  /** With the visitor: asked something, eating or talking (Dogs.tsx says what). */
  busy: boolean
  /** Being petted: seconds of it left. */
  loved: number
  /** Barks at the visitor on arriving. */
  greets: boolean
  /** Where it is about to leap, or is leaping. */
  leap: { id: string; x: number } | null
  /** Seconds before it leaps after the other one, and where to. */
  followIn: number
  followTo: string
  /** Seconds before it may leave its frame by itself. */
  stay: number
  /** Radians, while held; and how fast. */
  swing: number
  swingV: number
  /** 1 on landing, back to 0. */
  squash: number
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

export function makeDog(half: number, walk: number, run: number, trickS: number, home: string): Dog {
  return {
    half, walk, run, trickS, home, mode: 'away', x: 0, y: 0, vx: 0, vy: 0, face: 1, target: 0,
    left: 0, chaseIn: 0, chasing: false, playing: false, busy: false, loved: 0, greets: false, leap: null, followIn: 0, followTo: '', stay: 0, swing: 0, swingV: 0, squash: 0,
  }
}

/** `ledge`: something in the frame to stand on instead of its lower edge. */
export function makeFrame(box: Box, links: Box[], tall: number, ledge?: Box): Frame {
  const short = box.bottom - box.top < tall * TALL
  const floor = short ? box.top : ledge?.top ?? box.bottom - FLOOR
  const blocked = links
    .filter((l) => l.bottom > floor - tall && l.top < floor)
    .map((l): [number, number] => [l.x0, l.x1])
  return { ...box, floor, blocked, lo: ledge?.x0 ?? box.x0, hi: ledge?.x1 ?? box.x1 }
}

export const homeOf = (d: Dog, w: World) => w.frames.find((f) => f.id === d.home) ?? w.frames[0]
const within = (f: Frame, x: number, y: number) => x >= f.x0 && x <= f.x1 && y >= f.top && y <= f.bottom

/** A place to stop: clear of the links and of the other dog, if there is one. */
export function spotIn(f: Frame, half: number, avoid: number | null, rng: Rng, near?: number) {
  const lo = f.lo + half
  const hi = Math.max(lo, f.hi - half)
  let best = lo
  let least = Infinity
  for (let i = 0; i <= 40; i++) {
    const x = lo + ((hi - lo) * i) / 40
    let cost = near === undefined ? rng() : Math.abs(x - near) / 1000
    for (const [a, b] of f.blocked) cost += Math.max(0, Math.min(b, x + half) - Math.max(a, x - half)) * 10
    if (avoid !== null) cost += Math.max(0, half * 1.9 - Math.abs(x - avoid)) * 100
    if (cost < least) { least = cost; best = x }
  }
  return best
}

export const go = (d: Dog, mode: 'walk' | 'run', target: number) => {
  d.mode = mode
  d.target = target
  if (target !== d.x) d.face = target > d.x ? 1 : -1
}
export const rest = (d: Dog, mode: 'idle' | 'bark' | 'dance' | 'doze' | 'nap' | 'wake' | 'toss' | 'eat' | 'talk', s: number) => { d.mode = mode; d.left = s }

/** Where the other dog is or is heading, if that is in this frame. */
const other = (o: Dog, id: string) =>
  o.mode === 'away' ? null
    : o.leap ? (o.leap.id === id ? o.leap.x : null)
      : o.home !== id ? null
        : o.mode === 'walk' || o.mode === 'run' ? o.target : o.x

const atEase = (o: Dog) => o.mode === 'idle' && !o.playing && !o.busy

export const inView = (f: Frame, w: World) => f.floor > w.view[0] + 40 && f.floor < w.view[1]
export const clear = (f: Frame, half: number, x: number) => f.blocked.every(([a, b]) => x + half <= a + 1 || x - half >= b - 1)

/** Forget whatever it was up to. */
const drop = (d: Dog) => { d.chasing = d.playing = d.busy = false; d.loved = 0; d.chaseIn = 0; d.leap = null; d.followIn = 0 }

/** Appears in its frame, or if that is off screen in one that isn't. False if there is none. */
export function arrive(d: Dog, o: Dog, w: World, rng: Rng, near?: number) {
  let f = homeOf(d, w)
  if (!inView(f, w)) {
    const seen = w.frames.filter((g) => inView(g, w) && clear(g, d.half, spotIn(g, d.half, other(o, g.id), rng)))
    if (!seen.length) return false
    f = seen[Math.floor(rng() * seen.length)]
  }
  drop(d)
  d.home = f.id
  d.x = spotIn(f, d.half, other(o, f.id), rng, near)
  d.y = f.floor
  d.vx = d.vy = d.swing = d.swingV = d.squash = 0
  d.stay = 3 + rng() * 3
  rest(d, 'idle', 0.5)
  return true
}

/** Its frame has been scrolled away. */
export const lost = (d: Dog, w: World) =>
  !airborne(d) && d.mode !== 'trick' && d.mode !== 'crouch' && !inView(homeOf(d, w), w) && w.frames.some((f) => inView(f, w))

export function vanish(d: Dog) {
  drop(d)
  d.mode = 'away'
  d.swing = d.swingV = d.squash = 0
}

export const airborne = (d: Dog) => d.mode === 'away' || d.mode === 'held' || d.mode === 'fall' || d.mode === 'leap'

export const asleep = (d: Dog) => d.mode === 'doze' || d.mode === 'nap'
/** Up again, from however far down it had got. */
export const wake = (d: Dog) => rest(d, 'wake', d.mode === 'doze' ? Math.max(0.1, DOZE_S - d.left) : DOZE_S)

/** The music has just come on. */
export function hearMusic(d: Dog, rng: Rng) {
  if (asleep(d)) wake(d)
  else if (!d.playing && !d.busy && !d.leap && (d.mode === 'idle' || d.mode === 'walk' || d.mode === 'bark')) { drop(d); rest(d, 'dance', 6 + rng() * 3) }
}

/** Rubbed with the pointer. One that is asleep just enjoys it. */
export function pet(d: Dog) {
  if (airborne(d) || d.playing || d.busy || d.leap || d.mode === 'trick' || d.mode === 'wake' || d.mode === 'crouch') return
  d.loved = 1.6
  if (!asleep(d)) { drop(d); d.loved = 1.6; rest(d, 'dance', 1.6) }
}

/** Stops whatever it was at, and waits for the visitor. False if it can't just now. */
export function attend(d: Dog) {
  if (airborne(d)) return false
  drop(d)
  d.busy = true
  if (asleep(d)) wake(d)
  else if (d.mode !== 'wake') rest(d, 'idle', 0)
  return true
}

export function trick(d: Dog) {
  if (airborne(d) || d.mode === 'wake') return
  drop(d)
  if (asleep(d)) { wake(d); return }
  d.mode = 'trick'
  d.left = d.trickS
}

export function grab(d: Dog) {
  d.mode = 'held'
  d.vx = d.vy = d.swing = d.swingV = 0
  drop(d)
}

/** Follow the hand, trailing behind it. */
export function carry(d: Dog, x: number, y: number, dt: number) {
  if (dt <= 0) return
  const k = 1 - Math.exp(-dt / 0.05)
  d.vx += ((x - d.x) / dt - d.vx) * k
  d.vy += ((y - d.y) / dt - d.vy) * k
  d.x = x
  d.y = y
  const to = clamp(d.vx * 0.0007, -0.7, 0.7)
  d.swingV += ((to - d.swing) * 120 - d.swingV * 9) * dt
  d.swing += d.swingV * dt
}

export function release(d: Dog, w: World) {
  d.mode = 'fall'
  d.stay = PLACED_S
  d.vx = clamp(d.vx, -THROW_MAX, THROW_MAX)
  d.vy = clamp(d.vy, -THROW_MAX, THROW_MAX)
  // Let go with the feet through a frame's floor: up on to it.
  const f = w.frames.find((g) => within(g, d.x, d.y - w.tall / 2))
    ?? w.frames.find((g) => g.floor === g.top && within(g, d.x, d.y))
  if (f && d.y > f.floor) { d.y = f.floor; d.vx = d.vy = 0; land(d, f) }
}

function land(d: Dog, f: Frame) {
  d.home = f.id
  d.y = f.floor
  d.vx = d.vy = 0
  d.squash = 1
  d.mode = 'land'
  d.left = LAND_S
}

function fall(d: Dog, w: World, dt: number) {
  const lo = Math.min(...w.frames.map((f) => f.x0)) + d.half
  const hi = Math.max(...w.frames.map((f) => f.x1)) - d.half
  d.x += d.vx * dt
  if (d.x < lo || d.x > hi) { d.x = clamp(d.x, lo, hi); d.vx *= -BOUNCE }
  d.vy += GRAVITY * dt
  const y = d.y + d.vy * dt
  // The nearest floor passed on the way down; beside a frame counts as over it.
  const off = (f: Frame) => Math.max(0, f.x0 - d.x, d.x - f.x1)
  const under = w.frames
    .filter((f) => f.floor >= d.y && f.floor <= y && off(f) < 12)
    .sort((a, b) => a.floor - b.floor || off(a) - off(b))[0]
  if (under) { land(d, under); return }
  const lowest = Math.max(...w.frames.map((f) => f.floor))
  if (y >= lowest) {
    land(d, [...w.frames].sort((a, b) => off(a) - off(b) || b.floor - a.floor)[0])
    return
  }
  d.y = y
}

/** A frame it could leap to from here, and where it would land. */
function wayTo(d: Dog, o: Dog, w: World, f: Frame, rng: Rng) {
  const from = homeOf(d, w)
  if (f.id === from.id || !inView(f, w)) return null
  const x = spotIn(f, d.half, other(o, f.id), rng, d.x)
  const off = clamp(x, from.lo + d.half, Math.max(from.lo + d.half, from.hi - d.half))
  const rise = from.floor - f.floor
  if (Math.abs(x - off) > REACH.across * w.tall || rise > REACH.up * w.tall || -rise > REACH.down * w.tall) return null
  return clear(f, d.half, x) ? { off, leap: { id: f.id, x } } : null
}

/** To the edge of its frame and off. */
export function hop(d: Dog, o: Dog, w: World, rng: Rng, id?: string) {
  const ways = w.frames.filter((f) => !id || f.id === id).flatMap((f) => wayTo(d, o, w, f, rng) ?? [])
  if (!ways.length) return false
  const way = ways[Math.floor(rng() * ways.length)]
  if (Math.abs(way.off - d.x) < 2) crouch(d)
  else go(d, Math.abs(way.off - d.x) > d.half * 5 ? 'run' : 'walk', way.off)
  d.leap = way.leap
  return true
}

function crouch(d: Dog) {
  d.mode = 'crouch'
  d.left = CROUCH_S
}

function takeOff(d: Dog, o: Dog, w: World, rng: Rng) {
  const f = w.frames.find((g) => g.id === d.leap?.id)
  if (!f || !d.leap) { drop(d); rest(d, 'idle', 1); return }
  // The other one may want to come along.
  if (o.home === d.home && atEase(o) && o.stay < PLACED_S / 2 && rng() < 0.6) {
    o.followIn = 0.4 + rng() * 0.5
    o.followTo = f.id
    o.left = 3
  }
  // High enough to clear the higher floor, and to get across in the time.
  const dx = d.leap.x - d.x
  const secs = (from: number, top: number) => Math.sqrt((2 * (from - top)) / LEAP_G)
  let top = Math.min(d.y, f.floor) - HOP * w.tall
  while ((secs(d.y, top) + secs(f.floor, top)) * LEAP_V < Math.abs(dx)) top -= 10
  d.home = f.id
  d.mode = 'leap'
  d.left = secs(d.y, top) + secs(f.floor, top)
  d.vx = dx / d.left
  d.vy = -LEAP_G * secs(d.y, top)
  if (dx) d.face = dx > 0 ? 1 : -1
}

/** What next? */
function think(d: Dog, o: Dog, w: World, rng: Rng) {
  const f = homeOf(d, w)
  const near = other(o, d.home)
  if (w.music && rng() < 0.3) {
    if (near !== null) d.face = near > d.x ? 1 : -1
    rest(d, 'dance', 3.5 + rng() * 4)
    if (atEase(o)) rest(o, 'dance', d.left)
    return
  }
  // Back to the fire, from wherever it has got to.
  if (w.warm !== undefined && Math.abs(w.warm - d.x) > d.half * 6 && rng() < 0.6) {
    const to = spotIn(f, d.half, near, rng, w.warm)
    if (Math.abs(to - d.x) > d.half) { go(d, 'walk', to); return }
  }
  // Sleepier with nobody about, or beside one that is asleep already.
  if (rng() < (w.quiet ? 0.35 : near !== null && asleep(o) ? 0.25 : 0.06)) { rest(d, 'doze', DOZE_S); return }
  if (d.stay <= 0 && rng() < 0.6 && hop(d, o, w, rng)) return
  const r = rng()
  if (near !== null && r < 0.16 && atEase(o)) {
    // Off across the frame, with the other one after it.
    const to = spotIn(f, d.half, null, rng, d.x < (f.x0 + f.x1) / 2 ? f.x1 : f.x0)
    if (Math.abs(to - d.x) > d.half * 3) {
      go(d, 'run', to)
      d.chasing = o.chasing = true
      o.left = 9
      o.chaseIn = 0.3
      return
    }
  }
  if (r < 0.6) {
    const to = spotIn(f, d.half, near, rng)
    if (Math.abs(to - d.x) > d.half) { go(d, 'walk', to); return }
  }
  if (r > 0.96) { trick(d); return }
  if (r > 0.86) { rest(d, 'bark', BARK_S * (rng() < 0.5 ? 1 : 2)); return }
  const at = w.warm ?? near
  if (at !== null && rng() < (w.warm === undefined ? 0.5 : 0.8)) d.face = at > d.x ? 1 : -1
  rest(d, 'idle', 1.6 + rng() * 2.6)
}

function arrived(d: Dog, o: Dog) {
  if (d.leap) { crouch(d); return }
  if (d.playing || d.busy) { rest(d, 'idle', 0); return }
  if (d.chasing) {
    d.chasing = false
    d.face = o.x > d.x ? 1 : -1
    if (o.chasing) rest(d, 'idle', 3)            // first there: waits
    else { rest(d, 'bark', BARK_S); if (atEase(o)) { o.face = d.x > o.x ? 1 : -1; rest(o, 'bark', BARK_S) } }
    return
  }
  rest(d, 'idle', 1.4)
}

export function step(d: Dog, o: Dog, w: World, dt: number, rng: Rng) {
  d.squash = Math.max(0, d.squash - dt / LAND_S)
  if (d.mode !== 'held') { d.swing *= Math.exp(-dt * 9); d.swingV = 0 }
  if (d.mode === 'away' || d.mode === 'held') return
  if (d.mode === 'fall') { fall(d, w, dt); return }
  d.stay = Math.max(0, d.stay - dt)
  d.loved = Math.max(0, d.loved - dt)
  if (d.mode === 'leap') {
    d.x += d.vx * dt
    d.vy += LEAP_G * dt
    d.y += d.vy * dt
    d.left -= dt
    if (d.left > 0) return
    if (d.leap) d.x = d.leap.x
    land(d, homeOf(d, w))
    d.stay = 5 + rng() * 7
    return
  }

  const f = homeOf(d, w)
  d.y = f.floor
  if (d.mode === 'walk' || d.mode === 'run') {
    // The frame may have been resized since it set off.
    const to = clamp(d.target, f.lo + d.half, Math.max(f.lo + d.half, f.hi - d.half))
    const far = d[d.mode] * dt
    d.face = to > d.x ? 1 : to < d.x ? -1 : d.face
    if (Math.abs(to - d.x) > far) { d.x += Math.sign(to - d.x) * far; return }
    d.x = to
    arrived(d, o)
    return
  }
  // Standing: keep to the frame, then to the timer.
  if (d.mode !== 'land') d.x = clamp(d.x, f.lo + d.half, Math.max(f.lo + d.half, f.hi - d.half))
  if (d.chaseIn > 0) {
    d.chaseIn -= dt
    if (d.chaseIn <= 0 && d.chasing && d.mode === 'idle') {
      go(d, 'run', spotIn(f, d.half, other(o, d.home), rng, o.target))
      return
    }
  }
  if (d.followIn > 0) {
    d.followIn -= dt
    if (d.followIn <= 0 && d.mode === 'idle' && hop(d, o, w, rng, d.followTo)) return
  }
  if (d.mode === 'idle') {
    if (d.playing) return // the game decides
    // Looks round at a pointer nearby.
    const e = w.eye
    if (e && Math.abs(e.y - d.y) < w.tall * 2 && Math.abs(e.x - d.x) < w.tall * 2.4 && Math.abs(e.x - d.x) > d.half) d.face = e.x > d.x ? 1 : -1
    if (d.busy) return // until it is told, or let go
  }
  const beat = Math.floor(d.left / BEAT_S)
  d.left -= dt
  if (d.mode === 'dance') {
    if (Math.floor(d.left / BEAT_S) !== beat) d.face = d.face > 0 ? -1 : 1
    if (!w.music && !d.loved) d.left = 0
  }
  if (d.mode === 'crouch') d.squash = Math.min(1, 1.2 * (1 - d.left / CROUCH_S))
  if (d.left > 0) return
  if (d.mode === 'crouch') { takeOff(d, o, w, rng); return }
  if (d.mode === 'doze') { rest(d, 'nap', 9 + rng() * 13); return }
  if (d.mode === 'nap') { if (w.quiet) d.left = 4; else wake(d); return }
  if (d.busy) { rest(d, 'idle', 0); return }
  if (d.mode === 'wake' || d.mode === 'toss' || d.playing) { d.leap = null; rest(d, 'idle', 1.2); return }
  if (d.greets) { d.greets = false; d.face = 1; rest(d, 'bark', BARK_S * 2); return }
  if (d.mode === 'land') {
    if (d.leap) { d.leap = null; rest(d, 'idle', 1 + rng()); return } // where it meant to
    // Trots off to the nearest clear spot.
    const to = spotIn(f, d.half, other(o, d.home), rng, d.x + d.face * d.half * 2)
    go(d, 'run', to)
    return
  }
  think(d, o, w, rng)
}

/** By keyboard: a few steps along. */
export function nudge(d: Dog, w: World, dir: Side) {
  if (airborne(d)) return
  const f = homeOf(d, w)
  drop(d)
  go(d, 'walk', clamp(d.x + dir * d.half * 2, f.lo + d.half, f.hi - d.half))
  d.face = dir
}

/** By keyboard: into the frame before or after this one. */
export function moveFrame(d: Dog, o: Dog, w: World, by: Side, rng: Rng) {
  if (airborne(d)) return
  const i = w.frames.findIndex((f) => f.id === d.home)
  const f = w.frames[(i + by + w.frames.length) % w.frames.length]
  drop(d)
  d.home = f.id
  d.stay = PLACED_S
  d.x = spotIn(f, d.half, other(o, f.id), rng, d.x)
  d.y = f.floor - (f.floor === f.top ? 12 : 40) // on to a short one from below the floor above it
  d.vx = d.vy = 0
  d.mode = 'fall'
}
