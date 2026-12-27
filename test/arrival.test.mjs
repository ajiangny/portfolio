import test from 'node:test'
import assert from 'node:assert/strict'
import { BUILD } from '../src/components/about/wallLayout.ts'
import { ABOUT_END, ABOUT_SCREENS, ALL_BROKEN, FLIGHT, HOLD, MAX_LINES, UNIT, arrivalOf, phoneEnd, phoneHeight, phoneStops, progressAt, screensAt, broken, lineSolid, linesFor, rise, typeFormed } from '../src/components/projects/arrival.ts'

const H = 900
const TURNS = [0, 1, 2, 3, 4, 5, 6, -1]

test('the transition is the last screen of About, however tall its tiles are on a phone', () => {
  const height = ABOUT_SCREENS * H
  assert.ok(Math.abs(arrivalOf({ bottom: H, height }, false)) < 1e-9)
  assert.ok(Math.abs(arrivalOf({ bottom: 0, height }, false) - 1) < 1e-9)
  assert.ok(ABOUT_END > 0.45) // after the page has come to rest
  for (const column of [900, 1800, 2600]) {
    const tall = phoneHeight(column, H)
    assert.ok(Math.abs(arrivalOf({ bottom: H, height: tall }, true, H)) < 1e-9)
    assert.ok(Math.abs(arrivalOf({ bottom: 0, height: tall }, true, H) - 1) < 1e-9)
    assert.ok(Math.abs(screensAt(phoneEnd(column, H), true) * H - (tall - H)) < 1e-6)
    assert.ok(phoneEnd(column, H) + 1e-9 >= progressAt(HOLD, true))
  }
})

test('a phone gets from the art wall to the tiles sooner, and never backwards', () => {
  let was = -Infinity
  for (let s = -1; s < 6; s += 0.01) {
    const p = progressAt(s, true)
    assert.ok(p > was && Math.abs(screensAt(p, true) - s) < 1e-9)
    assert.equal(progressAt(s, false), s / UNIT)
    was = p
  }
  assert.ok(progressAt(HOLD, true) > BUILD.AT)
  assert.ok(HOLD < 0.45 * UNIT * 0.72)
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

test('each of the two screens of tiles on an upright phone has a place to rest, in order', () => {
  for (const H of [568, 664, 745, 932]) {
    for (const longer of [0, 40, 200]) { // a short phone, whose first screen doesn't fit
      const second = H + longer
      const { one, two } = phoneStops(second + H, second, H)
      const at = (p) => screensAt(p, true) * H
      assert.ok(Math.abs(at(one[0]) - HOLD * H) < 1e-6)
      assert.ok(Math.abs(at(one[1]) - at(one[0]) - longer) < 1e-6, 'the first can be read to its end')
      assert.ok(Math.abs(at(two[0]) - at(one[0]) - second) < 1e-6, 'the second starts at the top of the screen')
      assert.equal(two[1], phoneEnd(second + H, H))
      assert.ok(one[1] < two[0] && two[0] < two[1])
    }
  }
})
