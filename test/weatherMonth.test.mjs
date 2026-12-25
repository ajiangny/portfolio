import test from 'node:test'
import assert from 'node:assert/strict'
import { monthFrom } from '../api/weather-month.ts'

const days = (from, list) => ({ time: list.map((_, i) => `${from}-${String(i + 1).padStart(2, '0')}`), temperature_2m_mean: list.map((x) => x[0]), weather_code: list.map((x) => x[1]) })

test('a day has its own weather, and a day too far ahead what is usual', () => {
  const now = days('2027-02', [[30.4, 3], [28.6, 71]])
  const old = Array.from({ length: 28 }, (_, i) => [i + 1, i < 9 ? 61 : 0])
  const past = { time: [], temperature_2m_mean: [], weather_code: [] }
  for (const m of ['2026-02', '2025-02', '2025-07']) {
    const d = days(m, m.endsWith('07') ? old.map(() => [90, 95]) : old)
    for (const k of Object.keys(past)) past[k].push(...d[k])
  }
  const got = monthFrom('2027-02', 28, now, past)
  assert.equal(got.length, 28)
  assert.deepEqual(got.slice(0, 2), [{ f: 30, code: 3 }, { f: 29, code: 71 }])
  assert.deepEqual(got[4], { f: 5, code: 61, usual: true })
  assert.deepEqual(got[19], { f: 20, code: 0, usual: true })
})

test('without the years before, days too far ahead are left out', () => {
  const got = monthFrom('2027-02', 28, days('2027-02', [[30, null], [null, null]]), null)
  assert.deepEqual(got[0], { f: 30, code: null })
  assert.equal(got[1], null)
  assert.equal(got[27], null)
})
