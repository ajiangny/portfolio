// test/stars.test.mjs — run: node --test test/stars.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { moveStars, REACH, starsFor } from '../src/components/contact/stars.ts'

const run = (stars, at, hold, secs, dt = 1 / 60) => { for (let t = 0; t < secs; t += dt) moveStars(stars, at, hold, dt) }
const from = (s, at) => Math.hypot(s.x - at.x, s.y - at.y)
const at = { x: 360, y: 180 }

test('stars near the cursor are drawn in and go round it; far ones stay', () => {
  const stars = starsFor(720, 420)
  const close = stars.filter((s) => Math.hypot(s.hx - at.x, s.hy - at.y) < REACH * 0.5)
  assert.ok(close.length > 8)
  run(stars, at, 1, 4)
  for (const s of close) {
    assert.ok(from(s, at) < 90, `${from(s, at)}`)
    const turn = (s.x - at.x) * s.vy - (s.y - at.y) * s.vx
    assert.ok(turn > 0, 'all the same way round')
  }
  for (const s of stars) if (Math.hypot(s.hx - at.x, s.hy - at.y) > REACH) assert.deepEqual([s.x, s.y], [s.hx, s.hy])
})

test('let go, every star is back in its own place', () => {
  const stars = starsFor(720, 420)
  run(stars, at, 1, 2)
  run(stars, at, 0, 5)
  for (const s of stars) assert.deepEqual([s.x, s.y], [s.hx, s.hy])
})

test('it holds together at any frame rate, and as the cursor races about', () => {
  for (const dt of [1 / 144, 1 / 60, 1 / 20]) {
    const stars = starsFor(1720, 700)
    for (let t = 0; t < 3; t += dt) moveStars(stars, { x: 860 + 600 * Math.sin(t * 7), y: 300 + 200 * Math.cos(t * 5) }, 1, dt)
    for (const s of stars) assert.ok(Number.isFinite(s.x) && Math.hypot(s.x - s.hx, s.y - s.hy) < 700)
  }
})
