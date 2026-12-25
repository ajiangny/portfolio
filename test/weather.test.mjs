// test/weather.test.mjs — run: node --test test/weather.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lookOf } from '../src/components/about/weather.ts'
import { GLYPHS } from '../src/components/about/weatherGlyphs.ts'

test('each kind of weather has its own mark, by day and by night', () => {
  const g = (codes, day) => codes.map((c) => lookOf(c, day)?.glyph)
  assert.deepEqual(g([0, 1, 2, 3, 45, 48, 51, 61, 82, 71, 86, 95, 99], true),
    ['sun', 'sun', 'sunCloud', 'cloud', 'fog', 'fog', 'rain', 'rain', 'rain', 'snow', 'snow', 'storm', 'storm'])
  assert.deepEqual(g([0, 2, 3], false), ['moon', 'moonCloud', 'cloud'])
  assert.equal(lookOf(null, true), null)
  for (const parts of Object.values(GLYPHS)) for (const p of parts) assert.doesNotMatch(p.d, /NaN|undefined/)
})
