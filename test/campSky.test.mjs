// test/campSky.test.mjs — run: node --test test/campSky.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lookAt, moonAt, skyFor, sunAt } from '../src/components/contact/campSky.ts'

const near = (a, b, by) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`)

test('the sun rises and sets over New York when it should', () => {
  // Sunrise and sunset by the almanac, UTC; the sun's edge shows at -0.83.
  for (const at of ['2026-06-21T09:25Z', '2026-06-22T00:31Z', '2026-12-21T12:17Z', '2026-12-21T21:32Z']) near(sunAt(new Date(at)).up, -0.83, 0.5)
  const noon = sunAt(new Date('2026-06-21T16:58Z'))
  near(noon.up, 72.7, 0.3)
  near(noon.round, 180, 2)
  near(sunAt(new Date('2026-03-20T11:00Z')).round, 90, 3) // due east at the equinox
})

test('the moon is new and full on the days it was', () => {
  near((moonAt(new Date('2024-04-08T18:21Z')) + 0.5) % 1, 0.5, 0.02) // the eclipse over New York
  near(moonAt(new Date('2025-10-07T03:48Z')), 0.5, 0.03)
})

test('the hours of a winter day', () => {
  const at = (h) => skyFor(new Date(`2026-12-26T${h}:00Z`))
  assert.ok(at('13:00').sun.across < 0.5 && at('21:00').sun.across > 0.5)
  assert.ok(lookAt(at('17:00').up).light && lookAt(at('17:00').up).day === 1)
  assert.equal(lookAt(at('05:00').up).day, 0)
  assert.deepEqual([lookAt(at('17:00').up).moon, lookAt(at('05:00').up).moon], [0, 1])
})

const lum = (c) => c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }

test('it changes by degrees, and the words can be read all the way', () => {
  const [ink, bone, night] = [[14, 14, 16], [238, 236, 231], [8, 8, 9]].map((c) => c.map((v) => v / 255))
  let was = lookAt(-20)
  for (let up = -20; up <= 75; up += 0.1) {
    const now = lookAt(up)
    for (const k of ['paper', 'sky', 'low', 'dark', 'mid', 'pale']) for (let i = 0; i < 3; i++) assert.ok(Math.abs(now[k][i] - was[k][i]) < 0.03, `${k} at ${up}`)
    for (const k of ['day', 'eve', 'moon', 'sunk']) assert.ok(Math.abs(now[k] - was[k]) < 0.03, `${k} at ${up}`)
    const ground = now.paper.map((v, i) => v * now.day + night[i] * (1 - now.day))
    assert.ok(contrast(now.light ? ink : bone, ground) > 3.9, `${contrast(now.light ? ink : bone, ground)} at ${up}`)
    was = now
  }
})
