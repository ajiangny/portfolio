import test from 'node:test'
import assert from 'node:assert/strict'
import { register } from 'node:module'

// The app imports its modules without an extension.
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { try { return await n(s, c) } catch (e) { if (s.startsWith('.')) return n(s + '.ts', c); throw e } }`))
const d = await import('../src/components/gallery/departure.ts')

test('Work is whole at the start, and the Gallery at the end', () => {
  for (const n of [0, 3, 20]) { assert.equal(d.typeLeft(0, n), 1); assert.equal(d.lineLeft(0, n), 1); assert.equal(d.typeLeft(1, n), 0); assert.equal(d.lineLeft(1, n), 0) }
  for (const far of [0, 0.5, 1]) { assert.equal(d.fillAt(0, far), 0); assert.equal(d.fillAt(1, far), 1); assert.equal(d.formAt(1, far), 1) }
  assert.equal(d.light(0), 1)
  assert.equal(d.light(1), 0)
})

test('the lines go as the dots leave them, and prints gather once dots have landed near', () => {
  assert.ok(d.DOTS_FROM > 0.1 && d.DOTS_FROM < 0.2)
  assert.equal(d.lineLeft(d.landed(1), 0), 0)
  for (const far of [0, 1]) { assert.equal(d.light(d.landed(far)), 0); assert.ok(d.fillAt(d.landed(far), far) < 0.05) }
})

test('nothing is left of the prints on the way out', () => {
  assert.equal(d.leaving(0), 1)
  for (const far of [0, 1]) assert.equal(d.formAt(d.leaving(0.7), far), 0)
})

test('the box on screen gives the clocks', () => {
  const height = 900 * d.GALLERY_SCREENS.DESKTOP
  assert.equal(d.departureOf({ top: 900, height }, false), 0)
  assert.equal(d.departureOf({ top: 0, height }, false), 1)
  assert.equal(d.exitOf({ bottom: 900, height }, false), 0)
})
