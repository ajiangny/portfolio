// test/holidays.test.mjs — run: node --test test/holidays.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { daysAway, holidayOn, nextHoliday } from '../src/components/about/holidays.ts'
import { wordsOn } from '../src/components/about/dogHolidays.ts'

const year = (y) => Object.fromEntries(Array.from({ length: 366 }, (_, i) => new Date(Date.UTC(y, 0, 1 + i)))
  .filter((d) => d.getUTCFullYear() === y)
  .flatMap((d) => { const h = holidayOn(y, d.getUTCMonth(), d.getUTCDate()); return h ? [[h.id, d.toISOString().slice(5, 10)]] : [] }))

test('the days that move land right', () => {
  assert.deepEqual(year(2026), {
    newyear: '01-01', mlk: '01-19', valentine: '02-14', lunar: '02-17', patrick: '03-17', april: '04-01', easter: '04-05', mother: '05-10',
    memorial: '05-25', juneteenth: '06-19', father: '06-21', july4: '07-04', dog: '08-26', labor: '09-07', halloween: '10-31', thanksgiving: '11-26',
    eve: '12-24', christmas: '12-25', nye: '12-31',
  })
  const next = year(2027)
  assert.deepEqual([next.mlk, next.lunar, next.easter, next.mother, next.memorial, next.father, next.labor, next.thanksgiving],
    ['01-18', '02-06', '03-28', '05-09', '05-31', '06-20', '09-06', '11-25'])
})

test('the next one, across the end of the year', () => {
  assert.deepEqual(nextHoliday(2026, 11, 25, 7), { id: 'christmas', name: 'Christmas Day', days: 0 })
  assert.equal(nextHoliday(2026, 11, 26, 7).days, 5)
  assert.equal(nextHoliday(2027, 0, 2, 7), null)
  assert.deepEqual([0, 1, -1, 6, -3].map(daysAway), ['today', 'tomorrow', 'yesterday', 'in 6 days', '3 days ago'])
})

test('both dogs have words for each, before, on and after, that can be spoken', () => {
  for (const [id, at] of Object.entries(year(2026))) for (const who of ['chanel', 'coco']) for (const days of [-9, -1, 0, 1, 2, 7]) {
    const { name } = holidayOn(2026, +at.slice(0, 2) - 1, +at.slice(3))
    const lines = wordsOn(who, { id, name, days })
    assert.ok(lines.length)
    for (const l of lines) assert.match(l, /^[A-Z0-9][A-Za-z0-9 .,!?-]{4,56}$/)
  }
})
