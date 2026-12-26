import test from 'node:test'
import assert from 'node:assert/strict'
import { PAN } from '../src/components/about/wallLayout.ts'
import { ABOUT_END, ALL_BROKEN, FLIGHT, MAX_LINES, aboutScreens, arrivalOf, broken, lineSolid, linesFor, rise, typeFormed } from '../src/components/projects/arrival.ts'

const H = 900
const TURNS = [0, 1, 2, 3, 4, 5, 6, -1]

test('the transition is the last screen of About', () => {
  for (const phone of [true, false]) {
    const height = aboutScreens(phone) * H
    assert.ok(Math.abs(arrivalOf({ bottom: H, height }, phone)) < 1e-9)
    assert.ok(Math.abs(arrivalOf({ bottom: 0, height }, phone) - 1) < 1e-9)
  }
  // After the page has come to rest (0.45), and on phones after the tiles have panned
  assert.ok(ABOUT_END.DESKTOP > 0.45 && ABOUT_END.PHONE > PAN[1])
})

test('the dots go to the lines that end up on screen, wherever those are now', () => {
  const settled = Array.from({ length: 10 }, (_, i) => ({ left: 40, top: 340 + i * 111, width: 1360 }))
  for (const k of [0.1, 0.5, 0.9]) {
    const now = settled.map((r) => ({ ...r, top: r.top + (1 - k) * H }))
    const lines = linesFor(now, k, H)
    assert.equal(lines.length, 6)
    assert.deepEqual(lines[0], { x: 40, y: now[0].top, w: 1360 })
  }
  assert.ok(linesFor(Array.from({ length: 40 }, (_, i) => ({ left: 0, top: i + 1, width: 9 })), 1, H).length <= MAX_LINES)
})

test('everything is whole at the start and done at the end', () => {
  for (const t of TURNS) { assert.equal(broken(0, t), 0); assert.equal(broken(ALL_BROKEN, t), 1) }
  assert.equal(rise(0), 0)
  assert.equal(rise(0.75), 1)
  // The nav lands 2px short of 1
  for (let n = 0; n < 12; n++) { assert.equal(typeFormed(0.998, n), 1); assert.equal(lineSolid(0.998, n), 1); assert.equal(typeFormed(0.5, n), 0) }
})

test('the photo breaks up last, and every dot has landed before the last line is solid', () => {
  for (const t of TURNS.slice(0, -1)) assert.ok(broken(0.2, t) > broken(0.2, -1))
  assert.ok(ALL_BROKEN + FLIGHT < 0.84)
})
