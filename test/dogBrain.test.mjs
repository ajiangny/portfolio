// test/dogBrain.test.mjs — run: node --test test/dogBrain.test.mjs (Node 22.18+)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as B from '../src/components/about/dogBrain.ts'

const TALL = 124
const box = (id, x0, top, w, h) => ({ id, x0, x1: x0 + w, top, bottom: top + h })
// The desktop grid at 1440 × 900
const BOXES = [
  box('bonsai', 40, 104, 614, 549), box('photo', 670, 104, 318, 473), box('clock', 1004, 104, 396, 290),
  box('tech', 1004, 410, 396, 326), box('about', 40, 669, 443, 199), box('status', 670, 593, 318, 60),
  box('spotify', 499, 669, 490, 199), box('social', 1004, 752, 396, 116),
]
const world = (boxes = BOXES, links = []) => ({
  view: [0, 900], tall: TALL, music: false, quiet: false, eye: null, frames: boxes.map((b) => B.makeFrame(b, links, TALL)),
})
const rngOf = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
const pair = () => [B.makeDog(36, 68, 210, 2.6, 'bonsai'), B.makeDog(32, 50, 190, 1.8, 'bonsai')]
const run = (d, o, w, s, rng = rngOf(7), each = () => {}) => {
  for (let t = 0; t < s; t += 1 / 60) { B.step(d, o, w, 1 / 60, rng); B.step(o, d, w, 1 / 60, rng); each(d, o) }
}
const until = (d, o, w, ok, max = 8) => {
  const rng = rngOf(3)
  for (let t = 0; t < max; t += 1 / 60) { if (ok()) return t; B.step(d, o, w, 1 / 60, rng); B.step(o, d, w, 1 / 60, rng) }
  assert.fail(`never got there: ${d.mode} ${d.x} ${d.y}`)
}
const put = (d, w, x, y) => { B.grab(d); B.carry(d, x, y, 1 / 60); d.vx = d.vy = 0; B.release(d, w) }

test('dropped in any frame, a dog lands on that frame’s floor and lives there', () => {
  const w = world()
  for (const f of w.frames) {
    const [d, o] = pair()
    put(d, w, (f.x0 + f.x1) / 2, (f.top + f.bottom) / 2 + TALL / 2)
    until(d, o, w, () => d.mode !== 'fall')
    assert.equal(d.home, f.id)
    assert.equal(d.y, f.floor)
  }
})

test('short frames are stood on, tall ones stood in', () => {
  const by = Object.fromEntries(world().frames.map((f) => [f.id, f]))
  assert.equal(by.status.floor, by.status.top)
  assert.equal(by.social.floor, by.social.top)
  assert.ok(by.about.floor < by.about.bottom && by.about.floor > by.about.bottom - 20)
})

test('dropped in a gap, it falls to the next frame below', () => {
  const w = world()
  const [d, o] = pair()
  put(d, w, 200, 661 + TALL / 2) // middle in the gap between bonsai and about
  until(d, o, w, () => d.mode !== 'fall')
  assert.equal(d.home, 'about')
  put(d, w, 662, 300) // the gap between two columns
  until(d, o, w, () => d.mode !== 'fall')
  assert.ok(['bonsai', 'photo'].includes(d.home))
})

test('however it is thrown, it stays in the grid and lands', () => {
  const w = world()
  const rng = rngOf(11)
  for (let n = 0; n < 400; n++) {
    const [d, o] = pair()
    B.grab(d)
    d.x = rng() * 1440; d.y = rng() * 900
    d.vx = (rng() - 0.5) * 9000; d.vy = (rng() - 0.5) * 9000
    B.release(d, w)
    until(d, o, w, () => d.mode !== 'fall')
    const f = w.frames.find((g) => g.id === d.home)
    assert.equal(d.y, f.floor)
    run(d, o, w, 3)
    assert.ok(d.x >= f.x0 + d.half - 1 && d.x <= f.x1 - d.half + 1, `${d.home} ${d.x}`)
  }
})

test('left alone, dogs leap between frames in reach, never stopping on a link or on each other', () => {
  const links = [box('', 250, 600, 400, 40), box('', 1010, 420, 380, 270), box('', 510, 690, 470, 150)]
  const w = world(BOXES, links)
  const [d, o] = pair()
  assert.ok(B.arrive(d, o, w, rngOf(5)) && B.arrive(o, d, w, rngOf(6)))
  const seen = new Set()
  let leaps = 0
  let was = ''
  run(d, o, w, 600, rngOf(9), (a, b) => {
    if (a.mode === 'leap' && was !== 'leap') leaps++
    was = a.mode
    for (const p of [a, b]) {
      if (p.mode === 'leap') { assert.ok(p.y > 60, `out of the top at ${p.y}`); continue }
      seen.add(p.home)
      const f = w.frames.find((g) => g.id === p.home)
      assert.equal(p.y, f.floor)
      assert.ok(p.x >= f.x0 + p.half - 1 && p.x <= f.x1 - p.half + 1, `${p.home} ${p.x}`)
      if (p.mode === 'idle' || p.mode === 'bark') {
        for (const [l, r] of f.blocked) assert.ok(p.x + p.half <= l + 1 || p.x - p.half >= r - 1, `on a link in ${p.home}`)
      }
    }
    if (a.mode === 'idle' && b.mode === 'idle' && a.home === b.home) assert.ok(Math.abs(a.x - b.x) > 55, `${a.x} ${b.x}`)
  })
  for (const id of ['bonsai', 'photo', 'clock', 'about', 'status']) assert.ok(seen.has(id), `never in ${id}`)
  for (const id of ['tech', 'spotify', 'social']) assert.ok(!seen.has(id), `in the way in ${id}`)
  assert.ok(leaps > 20 && leaps < 120, `${leaps} leaps in ten minutes`)
})

test('put somewhere by hand, a dog stays a while', () => {
  const w = world()
  const [d, o] = pair()
  o.mode = 'away'
  put(d, w, 1200, 300)
  until(d, o, w, () => d.mode !== 'fall')
  run(d, o, w, 12, rngOf(8), () => assert.equal(d.home, 'clock'))
})

test('it appears in its own frame, or in one on screen if that is not', () => {
  const w = world()
  const [d, o] = pair()
  d.home = 'clock'
  assert.ok(B.arrive(d, o, w, rngOf(2)))
  assert.equal(d.home, 'clock')
  const scrolled = { ...w, view: [500, 1400] }
  assert.ok(B.lost(d, scrolled))
  B.vanish(d)
  assert.ok(B.arrive(d, o, scrolled, rngOf(2)))
  assert.ok(w.frames.find((f) => f.id === d.home).floor > 540)
  assert.ok(!B.lost(d, scrolled))
  B.vanish(d)
  assert.equal(B.arrive(d, o, { ...w, view: [2000, 2900] }, rngOf(2)), false)
  assert.equal(d.mode, 'away')
})

test('caught in mid-leap, it lets go of the leap', () => {
  const w = world()
  const [d, o] = pair()
  B.arrive(d, o, w, rngOf(5))
  until(d, o, w, () => d.mode === 'leap', 120)
  B.grab(d)
  B.carry(d, 200, 500, 1 / 60); d.vx = d.vy = 0
  B.release(d, w)
  until(d, o, w, () => d.mode === 'land')
  assert.equal(d.home, 'bonsai')
  assert.equal(d.leap, null)
})

test('resized while standing, walking or held, it ends up on the new floor', () => {
  const small = world(BOXES.map((b) => box(b.id, b.x0 * 0.8, b.top * 0.8, (b.x1 - b.x0) * 0.8, (b.bottom - b.top) * 0.8)))
  for (const mode of ['idle', 'walk', 'held']) {
    const w = world()
    const [d, o] = pair()
    d.x = 600; d.y = w.frames[0].floor; d.mode = mode; d.target = 610; d.stay = 99; d.left = 1
    if (mode === 'held') { d.x = 300; B.release(d, small) }
    run(d, o, small, 3)
    assert.equal(d.y, small.frames.find((f) => f.id === d.home).floor)
    assert.ok(d.x <= small.frames[0].x1)
  }
})

test('a trick is only for a dog on its feet', () => {
  const [d] = pair()
  for (const m of ['away', 'held', 'fall']) { d.mode = m; B.trick(d); assert.equal(d.mode, m) }
  d.mode = 'walk'; B.trick(d)
  assert.equal(d.mode, 'trick')
})

test('the arrow keys reach every frame in turn', () => {
  const w = world()
  const [d, o] = pair()
  d.mode = 'idle'; d.x = 150
  o.home = 'clock'
  for (const by of [1, -1]) {
    const seen = new Set()
    for (let i = 0; i < w.frames.length; i++) {
      B.moveFrame(d, o, w, by, rngOf(4))
      until(d, o, w, () => d.mode !== 'fall')
      seen.add(d.home)
    }
    assert.equal(seen.size, w.frames.length)
  }
})

test('on a ledge, dogs keep to it', () => {
  const w = world()
  w.frames[0] = B.makeFrame(BOXES[0], [box('', 72, 604, 550, 30)], TALL, box('', 72, 604, 550, 30))
  const [d, o] = pair()
  B.arrive(d, o, w, rngOf(5))
  o.mode = 'away'
  assert.equal(d.y, 604)
  assert.equal(w.frames[0].blocked.length, 0) // under its feet, not in its way
  run(d, o, w, 120, rngOf(9), () => {
    if (d.home === 'bonsai' && d.mode === 'idle') assert.ok(d.x >= 72 + 36 && d.x <= 622 - 36, `${d.x}`)
  })
})

const awake = (w, x = 200) => { const [d, o] = pair(); B.arrive(d, o, w, rngOf(5), x); return [d, o] }

test('music gets them dancing, and they stop with it', () => {
  const w = { ...world(), music: true }
  const [d, o] = awake(w)
  B.hearMusic(d, rngOf(2))
  assert.equal(d.mode, 'dance')
  run(d, o, w, 1)
  assert.equal(d.mode, 'dance')
  w.music = false
  run(d, o, w, 0.1)
  assert.notEqual(d.mode, 'dance')
})

test('a nap: down, asleep, and up again by itself', () => {
  const w = world()
  const [d, o] = awake(w)
  B.rest(d, 'doze', B.DOZE_S)
  const seen = []
  run(d, o, w, 26, rngOf(7), () => { if (seen.at(-1) !== d.mode) seen.push(d.mode) })
  assert.deepEqual(seen.slice(0, 4), ['doze', 'nap', 'wake', 'idle'])
})

test('it sleeps on while the visitor is still, and a click wakes it', () => {
  const w = { ...world(), quiet: true }
  const [d, o] = awake(w)
  B.rest(d, 'nap', 5)
  run(d, o, w, 60)
  assert.equal(d.mode, 'nap')
  B.trick(d)
  assert.equal(d.mode, 'wake')
})

test('left to themselves they do nap now and then', () => {
  const w = world()
  const [d, o] = awake(w)
  let naps = 0
  run(d, o, w, 600, rngOf(9), () => { if (d.mode === 'doze' && d.left === B.DOZE_S) naps++ })
  assert.ok(naps > 0 && naps < 20, `${naps}`)
})

test('petted, it is happy; asleep, it sleeps on', () => {
  const w = world()
  const [d, o] = awake(w)
  B.pet(d)
  assert.ok(d.loved > 0 && d.mode === 'dance')
  run(d, o, w, 1.8)
  assert.equal(d.loved, 0)
  B.rest(d, 'nap', 9)
  B.pet(d)
  assert.equal(d.mode, 'nap')
})
