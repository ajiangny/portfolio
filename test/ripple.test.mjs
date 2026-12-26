// test/ripple.test.mjs — run: node --test test/ripple.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rippleAt } from '../src/components/gradient/ripple.ts'

const from = { x: 720, y: 450 }
const at = (z, x, y, amp = 1) => rippleAt([from.x / 1440, 1 - from.y / 900, z, amp, 0, 0, 0, 0], x, y, 1440, 900)

test('nothing moves before a ripple, after it, or without one', () => {
  for (const p of [at(0, 200, 300), at(1, 200, 300), at(0.3, 200, 300, 0)]) assert.ok(Math.hypot(p.x, p.y) < 1e-6)
})

test('its front pushes outward, and it comes and goes without a jump', () => {
  let was = at(0, 200, 300)
  let most = 0
  for (let z = 0; z <= 1; z += 1 / 216) { // a frame each
    const p = at(z, 200, 300)
    assert.ok(Math.hypot(p.x - was.x, p.y - was.y) < 0.25, `${z}`)
    if (p.x < 0 && p.y < 0) most = Math.max(most, Math.hypot(p.x, p.y))
    was = p
  }
  assert.ok(most > 0.3)
})
