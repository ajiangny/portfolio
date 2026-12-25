// test/contributions.test.mjs — run: node --test test/contributions.test.mjs (Node 22.18+)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LEVEL_FROM, SNAPSHOT, levelOf, openingYear, runningTotals, totalOf } from '../src/data/contributions.ts'
import handler, { parseCalendar } from '../api/contributions.ts'

const day = (date, id, text) =>
  `<td tabindex="0" data-date="${date}" id="${id}" data-level="1" class="ContributionCalendar-day"></td>
   <tool-tip id="t-${id}" for="${id}" popover="manual" class="sr-only">${text}</tool-tip>`

test('levels change exactly at their thresholds', () => {
  assert.equal(levelOf(0), 0)
  LEVEL_FROM.forEach((from, i) => {
    assert.equal(levelOf(from - 1), i)
    assert.equal(levelOf(from), i + 1)
  })
  assert.equal(levelOf(1e6), 6)
})

test('the snapshot earns the levels the design expects', () => {
  assert.deepEqual(SNAPSHOT.map((y) => [y.year, levelOf(totalOf(y))]), [[2023, 1], [2024, 2], [2025, 2], [2026, 6]])
  assert.equal(runningTotals(SNAPSHOT[3].months)[11], 2037)
})

test('a year that has barely begun does not open the tile', () => {
  const next = (n) => [...SNAPSHOT, { year: 2027, months: [n, ...Array(11).fill(0)] }]
  assert.equal(openingYear(SNAPSHOT), 2026)
  assert.equal(openingYear(next(0)), 2026)
  assert.equal(openingYear(next(99)), 2026)
  assert.equal(openingYear(next(100)), 2027)
  assert.equal(openingYear([SNAPSHOT[0]]), 2023)
})

test('calendar pages add up by month, ignoring other years', () => {
  const html = day('2026-01-05', 'a', 'No contributions on January 5th.')
    + day('2026-01-06', 'b', '1 contribution on January 6th.')
    + day('2026-10-02', 'c', '1,204 contributions on October 2nd.')
    + day('2025-12-31', 'd', '9 contributions on December 31st.')
  assert.deepEqual(parseCalendar(html, 2026), [1, 0, 0, 0, 0, 0, 0, 0, 0, 1204, 0, 0])
  assert.deepEqual(parseCalendar(day('2022-03-01', 'a', 'No contributions on March 1st.'), 2022), Array(12).fill(0))
  assert.throws(() => parseCalendar('<html>changed</html>', 2026))
})

test('a broken upstream is a 502, so the tile keeps its snapshot', async (t) => {
  const call = async () => {
    const out = { headers: {} }
    const res = { setHeader: (k, v) => { out.headers[k] = v }, status: (c) => { out.code = c; return res }, json: (b) => { out.body = b; return res } }
    await handler({ method: 'GET' }, res)
    return out
  }
  t.mock.method(globalThis, 'fetch', async () => new Response('nope', { status: 500 }))
  const out = await call()
  assert.equal(out.code, 502)
  assert.equal(out.headers['Cache-Control'], undefined)
})
