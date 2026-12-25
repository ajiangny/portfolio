// test/dogTalk.test.mjs — run: node --test test/dogTalk.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as B from '../src/components/about/dogBrain.ts'
import * as F from '../src/components/about/dogFood.ts'
import * as G from '../src/components/about/dogGame.ts'
import { babble, slotsOf } from '../src/components/about/dogBabble.ts'
import { reply, taste, think, thoughts } from '../src/components/about/dogThoughts.ts'
import { PLACES, remarksOn, sayable } from '../src/components/about/dogPlaces.ts'
import { STATUS_ITEMS } from '../src/data/aboutData.ts'
import { skyOf } from '../src/components/about/weather.ts'

const TALL = 124
const box = (id, x0, top, w, h) => ({ id, x0, x1: x0 + w, top, bottom: top + h })
const w = {
  view: [0, 900], tall: TALL, music: false, quiet: false, eye: null,
  frames: [box('bonsai', 40, 104, 614, 549), box('photo', 670, 104, 318, 473)].map((b) => B.makeFrame(b, [], TALL)),
}
const rngOf = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
function scene(seed = 7, x = 170) {
  const rng = rngOf(seed)
  const dogs = [B.makeDog(36, 68, 210, 2.6, 'bonsai'), B.makeDog(32, 50, 190, 1.8, 'bonsai')]
  B.arrive(dogs[0], dogs[1], w, rng, x)
  B.arrive(dogs[1], dogs[0], w, rng, x > 300 ? 80 : 500)
  return { dogs, rng, step: (dt = 1 / 60) => { B.step(dogs[0], dogs[1], w, dt, rng); B.step(dogs[1], dogs[0], w, dt, rng) } }
}
const MOUTHS = [{ x: 18, up: 74 }, { x: 10, up: 42 }]

test('asked, a dog stops and waits, whatever is going on', () => {
  for (const mode of ['idle', 'bark', 'dance', 'nap', 'doze', 'wake', 'toss']) {
    const s = scene()
    B.rest(s.dogs[0], mode, 0.8)
    assert.ok(B.attend(s.dogs[0]))
    w.music = true
    for (let t = 0; t < 30; t += 1 / 60) { s.step(); if (t > 1) assert.equal(s.dogs[0].mode, 'idle', `${mode} at ${t}`) }
    w.music = false
    s.dogs[0].busy = false
    let moved = false
    for (let t = 0; t < 60 && !moved; t += 1 / 60) { s.step(); moved = s.dogs[0].mode !== 'idle' }
    assert.ok(moved, 'lives on')
  }
  const s = scene()
  B.grab(s.dogs[0])
  assert.equal(B.attend(s.dogs[0]), false)
})

test('fed, it goes for the food and eats all of it, at either end of a frame', () => {
  for (const x of [80, 350, 640]) for (const who of [0, 1]) for (let seed = 1; seed < 8; seed++) {
    const s = scene(seed, x)
    const f = F.makeFood()
    B.attend(s.dogs[who])
    F.serve(f, s.dogs, w, who, 20, s.rng)
    let done = false
    let bites = 0
    for (let t = 0; t < 14 && !done; t += 1 / 60) {
      s.step()
      done = F.stepFood(f, s.dogs, w, 20, MOUTHS, 1 / 60)
      assert.ok(f.bites >= bites && f.bites - bites <= 1)
      bites = f.bites
      assert.ok(f.x > 40 && f.x < 654 && f.y < 653, `${f.x},${f.y}`)
    }
    assert.ok(done, `x ${x} dog ${who} seed ${seed}: ${f.mode} ${s.dogs[who].mode}`)
    assert.equal(s.dogs[who].busy, false)
  }
})

test('both fed, one just after the other, both finish', () => {
  for (const gap of [0, 40, 150]) for (let seed = 1; seed < 8; seed++) {
    const s = scene(seed)
    const foods = [F.makeFood(), F.makeFood()]
    const done = [false, false]
    for (let t = 0; t < 900; t++) {
      for (const who of [0, 1]) if (t === who * gap) { B.attend(s.dogs[who]); F.serve(foods[who], s.dogs, w, who, 20, s.rng) }
      s.step()
      foods.forEach((f, i) => { if (F.stepFood(f, s.dogs, w, 20, MOUTHS, 1 / 60)) done[i] = true })
    }
    assert.deepEqual(done, [true, true], `gap ${gap} seed ${seed}`)
    assert.ok(s.dogs.every((d) => !d.busy))
  }
})

test('picked up while eating, it drops the food', () => {
  const s = scene()
  const f = F.makeFood()
  B.attend(s.dogs[0])
  F.serve(f, s.dogs, w, 0, 20, s.rng)
  for (let i = 0; i < 200; i++) { s.step(); F.stepFood(f, s.dogs, w, 20, MOUTHS, 1 / 60) }
  assert.equal(f.mode, 'mouth')
  B.grab(s.dogs[0])
  F.stepFood(f, s.dogs, w, 20, MOUTHS, 1 / 60)
  assert.equal(f.mode, 'none')
})

test('the food is never the same twice running', () => {
  const s = scene()
  const f = F.makeFood()
  let last = f.kind
  for (let i = 0; i < 50; i++) { F.serve(f, s.dogs, w, 0, 20, s.rng); assert.notEqual(f.kind, last); last = f.kind }
})

test('asked to play, the ball comes and is caught, even with the other one asleep', () => {
  for (const x of [80, 350, 640]) for (const nap of [false, true]) for (let seed = 1; seed < 12; seed++) {
    const s = scene(seed, x)
    const b = G.makeBall()
    if (nap) B.rest(s.dogs[1], 'nap', 60)
    B.attend(s.dogs[0])
    G.summon(b, s.dogs, w, 0)
    assert.equal(b.mode, 'loose')
    let threw = false
    for (let t = 0; t < 30 && !threw; t += 1 / 60) { s.step(); G.stepGame(b, s.dogs, w, 1 / 60, s.rng); threw = b.mode === 'air' }
    assert.ok(threw, `x ${x} nap ${nap} seed ${seed}: ${b.mode} ${s.dogs.map((d) => d.mode)}`)
  }
})

test('a ball nobody wants crumbles within seconds', () => {
  const s = scene()
  const b = G.makeBall()
  G.summon(b, s.dogs, w, 0)
  for (const d of s.dogs) B.attend(d) // both kept by the visitor
  let t = 0
  for (; t < 20 && b.mode !== 'none'; t += 1 / 60) { s.step(); G.stepGame(b, s.dogs, w, 1 / 60, s.rng) }
  assert.ok(t < 6, `${t}`)
  assert.equal(b.swept, false)
})

test('babble: a syllable a letter, rests between, questions rise', () => {
  const b = babble('Hi, a?')
  assert.deepEqual(b.map((x) => [x.slot, x.clip]), [[0, 7], [1, 8], [6, 0]])
  assert.equal(b[2].semis, 5)
  assert.ok(babble('No!').every((x) => x.loud > 1))
  assert.deepEqual(slotsOf('a b.c'), [0, 1, 2, 3, 6])
  assert.ok(babble('38').every((x) => x.clip >= 0 && x.clip < 26))
})

test('thoughts fit the moment and are not repeated', () => {
  const mood = { hour: 23, weather: { f: 38, sky: 'rain' }, music: false, ate: null, alone: false }
  for (const who of ['chanel', 'coco']) {
    const lately = []
    for (let i = 0; i < 200; i++) {
      const line = think(who, mood, lately, rngOf(i + 1))
      assert.ok(!lately.includes(line)); lately.push(line); if (lately.length > 8) lately.shift()
    }
    for (let hour = 0; hour < 24; hour++) for (const f of [-5, 20, 50, 70, 95]) for (const sky of ['clear', 'cloud', 'fog', 'rain', 'snow', null]) {
      const all = thoughts(who, { ...mood, hour, weather: { f, sky }, ate: { food: 'steak', ago: 5 }, music: true }).flat()
      for (const l of all) assert.match(l, /^[A-Za-z0-9 .,!?-]{4,44}$/)
    }
    assert.ok(thoughts(who, { ...mood, ate: { food: 'steak', ago: 5 } }).flat().some((l) => l.includes('steak')))
    assert.ok(thoughts(who, { ...mood, weather: null }).flat().every((l) => !l.includes('degrees')))
  }
  assert.deepEqual([0, 3, 45, 61, 73, 95, null].map(skyOf), ['clear', 'cloud', 'fog', 'rain', 'snow', 'rain', null])
})

test('every food gets a verdict of its own, and a remark an answer', () => {
  for (const who of ['chanel', 'coco']) {
    const seen = new Set()
    for (const food of F.FOODS) {
      const first = taste(who, food, [], rngOf(3))
      const next = taste(who, food, [first], rngOf(3))
      assert.notEqual(first, next)
      for (const l of [first, next]) { assert.match(l, /^[A-Za-z0-9 .,!?-]{3,44}$/); assert.ok(!seen.has(l)); seen.add(l) }
    }
    for (let i = 1; i < 30; i++) assert.match(reply(who, [], rngOf(i * 999)), /^[A-Za-z0-9 .,!?-]{3,44}$/)
  }
})

test('each frame has remarks of its own, on what it is showing', () => {
  const now = { bonsai: '2026 2037', clock: 'Wednesday', tech: 'C++', player: 'Ditto (Remix)' }
  const mood = { hour: 12, weather: null, music: false, ate: null, alone: false }
  for (const who of ['chanel', 'coco']) {
    const seen = new Set()
    for (const id of PLACES) {
      const lines = remarksOn(who, { id, now: now[id] ?? '' }).flat()
      for (const l of lines) { assert.match(l, /^[A-Za-z0-9 .,!?:-]{4,44}$/); assert.ok(!seen.has(l), l); seen.add(l) }
      let here = 0
      for (let i = 1; i < 400; i++) if (lines.includes(think(who, { ...mood, place: { id, now: now[id] ?? '' } }, [], rngOf(i * 7919)))) here++
      assert.ok(here > 120 && here < 280, `${id} ${here}`)
      assert.ok(lines.includes(think(who, { ...mood, place: { id, now: now[id] ?? '' } }, [], rngOf(5), true)))
    }
    for (const s of STATUS_ITEMS) assert.equal(remarksOn(who, { id: 'status', now: s.value }).length, 2, s.value)
    assert.ok(remarksOn(who, { id: 'bonsai', now: '2026 2037' }).flat().some((l) => l.includes('2037')))
  }
  assert.deepEqual(['C#', 'C++', 'Next.js', 'Ditto (Remix)', '\u4f60\u597d', 'A song with a very very long name'].map((s) => sayable(s)), ['C sharp', 'C plus plus', 'Next.js', 'Ditto', '', ''])
})
