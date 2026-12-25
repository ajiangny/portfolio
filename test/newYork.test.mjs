// test/newYork.test.mjs — run: node --test test/newYork.test.mjs (Node 22.18+)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newYorkAt } from '../src/components/about/newYork.ts'

const at = (iso) => { const n = newYorkAt(new Date(iso)); return `${n.year}-${n.month + 1}-${n.day} ${n.hour}:${n.minute}:${n.second} ${n.half}` }

test('follows New York, not UTC, across day and year ends', () => {
  assert.equal(at('2026-12-26T02:42:30Z'), '2026-12-25 9:42:30 PM')
  assert.equal(at('2027-01-01T04:59:59Z'), '2026-12-31 11:59:59 PM')
  assert.equal(at('2027-01-01T05:00:00Z'), '2027-1-1 12:00:00 AM')
  assert.equal(at('2026-12-25T17:05:09Z'), '2026-12-25 12:05:09 PM')
})

test('daylight saving starts and ends on time', () => {
  assert.equal(at('2027-03-14T06:59:00Z'), '2027-3-14 1:59:00 AM')
  assert.equal(at('2027-03-14T07:00:00Z'), '2027-3-14 3:00:00 AM')
  assert.equal(at('2027-11-07T05:59:00Z'), '2027-11-7 1:59:00 AM')
  assert.equal(at('2027-11-07T06:00:00Z'), '2027-11-7 1:00:00 AM')
})

test('weeks cover the month once, Sunday first', async () => {
  const { weeksOf } = await import('../src/components/about/newYork.ts')
  for (let m = 0; m < 24; m++) {
    const days = weeksOf(2027 + (m > 11), m % 12).flat().filter(Boolean)
    assert.deepEqual(days, Array.from({ length: new Date(Date.UTC(2027 + (m > 11), (m % 12) + 1, 0)).getUTCDate() }, (_, i) => i + 1))
  }
  assert.equal(weeksOf(2026, 11)[3][5], 25) // Friday, December 25
  assert.equal(weeksOf(2026, 1).length, 4)
})
