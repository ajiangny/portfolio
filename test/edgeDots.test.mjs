// test/edgeDots.test.mjs — run: node --test test/edgeDots.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { edgeDots } from '../src/components/about/edgeDots.ts'

test('the edge is closed at the sides, uneven, and leaves the middle alone', () => {
  for (const [w, h] of [[158, 236], [78, 134], [260, 380]]) {
    const dots = edgeDots(w, h)
    const has = new Set(dots.map((d) => `${d.x},${d.y}`))
    assert.equal(has.size, dots.length)
    let shut = 0
    for (let y = 0; y < h; y++) shut += has.has(`0,${y}`)
    assert.ok(shut > h * 0.9, `${shut}/${h}`)
    const m = Math.min(w, h) * 0.27
    assert.ok(dots.every((d) => Math.min(d.x, w - 1 - d.x, d.y, h - 1 - d.y) < m))
    // How far in the ink gets, along one side
    const far = Array.from({ length: h - 80 }, (_, i) => Math.max(...dots.filter((d) => d.y === i + 40 && d.x < w / 2).map((d) => d.x)))
    assert.ok(Math.max(...far) > Math.min(...far) + 5)
  }
})
