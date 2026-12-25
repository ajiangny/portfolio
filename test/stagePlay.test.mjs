import test from 'node:test'
import assert from 'node:assert/strict'
import { pressed, runs, SHOW_S, swiped, tick, wrap } from '../src/components/projects/stagePlay.ts'

test('it goes round', () => {
  assert.deepEqual([0, 1, 2].map((i) => wrap(i + 1, 3)), [1, 2, 0])
  assert.equal(wrap(-1, 3), 2)
})

test('a screenshot stays for its time, and the clock stands still while it waits', () => {
  let shown = 0
  let done = false
  let t = 0
  while (!done && t < 60) { ({ shown, done } = tick(shown, 0.1, true)); t += 0.1 }
  assert.ok(Math.abs(t - SHOW_S) < 0.15)
  assert.deepEqual(tick(SHOW_S - 0.01, 1, false), { shown: SHOW_S - 0.01, done: false })
})

test('it only moves on by itself, unwatched, with more than one', () => {
  assert.equal(runs('auto', false, 3), true)
  assert.equal(runs('auto', true, 3), false)
  assert.equal(runs('auto', false, 1), false)
  assert.equal(runs('held', false, 3), false)
  assert.equal(runs('paused', false, 3), false)
})

test('picking another keeps it; pressing the current one pauses and resumes', () => {
  assert.equal(pressed('auto', false), 'held')
  assert.equal(pressed('paused', false), 'held')
  assert.equal(pressed('auto', true), 'paused')
  assert.equal(pressed('held', true), 'paused')
  assert.equal(pressed('paused', true), 'auto')
})

test('a sideways drag changes the picture, a scroll does not', () => {
  assert.equal(swiped(-90, 10, 700), 1)
  assert.equal(swiped(90, -10, 700), -1)
  assert.equal(swiped(-90, 120, 700), 0)
  assert.equal(swiped(-8, 0, 700), 0)
  assert.equal(swiped(-55, 5, 340), 1)
})
