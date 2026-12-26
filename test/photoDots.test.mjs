// test/photoDots.test.mjs — run: node --test test/photoDots.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BACK_S, CLEAR_BACK_S, BALL_BRUSH, BRUSH, CLEAR_HOLD_S, createGrains, ENOUGH, HOLD_S } from '../src/components/about/photoDots.ts'

const W = 158
const H = 236
const run = (p, s) => { let busy; for (let t = 0; t < s; t += 1 / 60) busy = p.step(1 / 60); return busy }
const cleared = (p) => { let n = 0; for (let i = 0; i < W * H; i++) n += p.clear(i); return n / (W * H) }

test('only what is pushed goes, along the whole stroke however fast', () => {
  const p = createGrains(W, H)
  assert.equal(p.step(1 / 60), false)
  p.push(20, 100, 140, 100)
  assert.ok(run(p, 0.5))
  for (let x = 20; x <= 140; x++) assert.ok(p.clear(100 * W + x))
  for (let i = 0; i < W * H; i++) if (Math.abs(Math.floor(i / W) - 100) > BRUSH) assert.ok(!p.clear(i))
})

test('it stays a while, then comes back bit by bit, all of it', () => {
  const p = createGrains(W, H)
  p.push(20, 100, 140, 100)
  run(p, HOLD_S)
  const all = cleared(p)
  let was = all
  run(p, BACK_S[0] * 0.5)
  assert.ok(cleared(p) > all * 0.9, 'not all at once')
  for (let s = 0; s < 4; s++) { run(p, BACK_S[1] / 6); const now = cleared(p); assert.ok(now < was); was = now }
  assert.equal(run(p, BACK_S[1] + 3), false)
  assert.ok(p.x.every((g) => g === 0) && p.y.every((g) => g === 0))
})

test('a stroke that leaves the picture is fine', () => {
  const p = createGrains(W, H)
  p.push(-40, -40, W + 60, H + 60)
  p.push(0, 0, 0, 0)
  assert.ok(run(p, 0.5))
  assert.ok(p.clear(0))
})

test('enough of it wiped, the rest goes too; then it all comes back and can be wiped again', () => {
  const p = createGrains(W, H)
  for (let round = 0; round < 2; round++) {
    let y = 10
    for (; cleared(p) < ENOUGH * 0.7; y += 24) { p.push(0, y, W, y); run(p, 0.4) }
    assert.ok(cleared(p) < ENOUGH, 'not before')
    for (let k = 0; k < 3; k++, y += 24) { p.push(0, y, W, y); run(p, 0.4) }
    run(p, 2)
    for (let i = 0; i < W * H; i++) {
      const x = (i % W) + p.x[i], y = Math.floor(i / W) + p.y[i]
      assert.ok(x < -2 || y < -2 || x > W + 1 || y > H + 1, `${x},${y} is still in the picture`)
    }
    p.push(50, 50, 60, 60) // a touch more does not keep it clear for good
    run(p, CLEAR_HOLD_S - 2)
    assert.ok(cleared(p) > 0.9)
    assert.equal(run(p, HOLD_S + CLEAR_BACK_S[1] + 4), false)
  }
})

test('the ball wipes a narrower stripe', () => {
  const p = createGrains(W, H)
  p.push(-20, 120, W + 20, 90, BALL_BRUSH)
  run(p, 0.5)
  assert.ok(p.clear(105 * W + 79))
  assert.ok(cleared(p) > 0.03 && cleared(p) < 0.12, `${cleared(p)}`)
})

test('what is pushed hovers beside the stroke, none of it left in the way', () => {
  const p = createGrains(W, H)
  for (let x = 20; x < 120; x += 6) { p.push(x, 100, x + 6, 100); run(p, 1 / 60) }
  run(p, 1)
  let beside = 0
  for (let i = 0; i < W * H; i++) {
    if (!p.clear(i)) continue
    const x = (i % W) + p.x[i], y = Math.floor(i / W) + p.y[i]
    if (x > 30 && x < 110) assert.ok(Math.abs(y - 100) > BRUSH * 0.5, `${x},${y}`)
    beside += Math.abs(y - 100) < BRUSH * 2.5
  }
  assert.ok(beside > 2000)
})
