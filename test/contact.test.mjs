import test from 'node:test'
import assert from 'node:assert/strict'
import { register } from 'node:module'
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { try { return await n(s, c) } catch (e) { if (s.startsWith('.')) return n(s + '.ts', c); throw e } }`))
const a = await import('../src/components/contact/arrival.ts')
const { campOf, CREST, groundOf } = await import('../src/components/contact/campLayout.ts')

test('nothing of Contact is there at the start, and all of it at the end', () => {
  for (const f of [a.fireLit, (k) => a.campFormed(k, 0), (k) => a.campFormed(k, 1), (k) => a.wordsFormed(k, 0), (k) => a.wordsFormed(k, 2)]) {
    assert.equal(f(0), 0)
    assert.ok(f(1) > 0.999)
  }
  for (const y of [0, 0.5, 1]) assert.deepEqual([a.printLeft(0, y), a.printLeft(0.5, y)], [{ fill: 1, form: 1, line: 1 }, { fill: 0, form: 0, line: 0 }])
})

test('it goes in order: prints from the top, the dots land, then the fire', () => {
  assert.ok(a.printStart(0) < a.printStart(0.5) && a.printStart(0.5) < a.printStart(1))
  assert.ok(a.hintLeft(a.printStart(0.5)) === 0)
  assert.ok(a.ALL_LANDED < 0.86, String(a.ALL_LANDED))
  assert.ok(a.fireLit(0.8) === 0 && a.campFormed(0.86, 1) > 0.999)
})

test('the camp fits every screen, with the fire clear of the tent', () => {
  for (const [w, h] of [[360, 640], [390, 844], [430, 932], [768, 1024], [1024, 768], [1280, 720], [1440, 900], [1920, 1080], [2560, 1440], [3440, 1440]]) {
    const c = campOf({ w, h })
    const tent = c.spots.find((s) => s.art === 'tent')
    assert.ok(c.fire.x > 0 && c.fire.x + c.fire.w < c.w, `${w}: fire on screen`)
    assert.ok(tent.x > c.fire.x + c.fire.w * 0.8, `${w}: tent ${tent.x} fire ${c.fire.x + c.fire.w}`)
    assert.ok(groundOf({ w, h }) > h * 0.5, `${w}: ground`)
    for (const s of [...c.spots, c.fire]) assert.ok(s.y > -30 * c.scale, `${w}: ${s.art} ${s.y}`)
    const line = c.spots.filter((s) => s.art === 'line')
    assert.ok(line[0].x <= 0 && line.at(-1).x + line.at(-1).w >= c.w)
  }
})

test('what is nearer stands lower and is drawn later, and all of it stands on the ground', () => {
  for (const [w, h] of [[390, 844], [768, 1024], [1440, 900], [2560, 1440]]) {
    const c = campOf({ w, h })
    const stood = c.spots.filter((s) => s.art === 'tent' || s.art.startsWith('pine'))
    stood.forEach((s, i) => {
      assert.ok(s.foot > c.ground - (CREST - 6) * c.scale && s.foot <= c.ground, `${w}: ${s.art}`)
      if (i) assert.ok(s.foot > stood[i - 1].foot, `${w}: ${s.art} before ${stood[i - 1].art}`)
    })
  }
})
