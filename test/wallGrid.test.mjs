import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { artworks } from '../src/data/galleryData.ts'
import { boxOn, flatAt, glide, ORB, makeWall, openedAt, placesOf, ROWS, startOf, towards } from '../src/components/gallery/wallGrid.ts'

const ratio = (id) => { const a = artworks.find((x) => x.id === id); return a.w / a.h }
const VIEWS = [[768, 1024], [1024, 768], [1200, 700], [1440, 900], [1920, 1080], [2560, 1440], [3440, 1440], [5120, 1440]].map(([w, h]) => ({ w, h }))
const AT = [[0, 0], [-317, 90], [1234, -777], [-99999, 54321]].map(([x, y]) => ({ x, y }))

test('every artwork hangs once, and has its files', () => {
  assert.deepEqual(ROWS.flatMap((r) => r.ids).sort((a, b) => a - b), artworks.map((a) => a.id).sort((a, b) => a - b))
  for (const a of artworks) {
    assert.ok(a.title)
    assert.ok(existsSync(`public${a.src}`) && existsSync(`public${a.src.replace('/art/', '/art/thumb/')}`), a.src)
  }
})

test('the gaps in the rows look the same', () => {
  for (const view of VIEWS) {
    const wall = makeWall(view, ratio)
    const gaps = [0, 1, 2].map((r) => { const c = wall.cells.filter((x) => x.row === r); return c[1].x - c[0].x - c[0].w })
    assert.ok(Math.max(...gaps) - Math.min(...gaps) < 2.5, gaps.join())
  }
})

test('nothing overlaps and the screen is always full, wherever the wall is', () => {
  for (const view of VIEWS) for (const pos of [startOf(makeWall(view, ratio)), ...AT]) {
    const wall = makeWall(view, ratio)
    const seen = placesOf(wall, pos).filter((p) => p.seen)
    for (const a of seen) for (const b of seen) {
      if (a === b) continue
      assert.ok(a.x + a.w <= b.x + 0.01 || b.x + b.w <= a.x + 0.01 || a.y + a.h <= b.y + 0.01 || b.y + b.h <= a.y + 0.01)
    }
    for (const y of new Set(seen.map((p) => p.y))) {
      const row = seen.filter((p) => p.y === y)
      assert.ok(Math.min(...row.map((p) => p.x)) <= 24 && Math.max(...row.map((p) => p.x + p.w)) >= view.w - 24, `${view.w}x${view.h}`)
    }
  }
})

test('a print can always be brought whole onto the screen', () => {
  for (const view of VIEWS) for (const pos of AT) for (const { id } of artworks) {
    const wall = makeWall(view, ratio)
    if (wall.h * ratio(id) > view.w) continue // wider than a small tablet
    const by = towards(wall, pos, id)
    const there = placesOf(wall, { x: pos.x + by.x, y: pos.y + by.y }).filter((p) => p.id === id)
    assert.ok(there.some((p) => p.x >= -0.01 && p.x + p.w <= view.w + 0.01 && p.y >= 83 && p.y + p.h <= view.h + 0.01), `${id} at ${view.w}x${view.h}`)
  }
})

test('a glide slows to a stop, the same at any frame rate', () => {
  const run = (dt) => { let v = { x: 1000, y: 0 }; let x = 0; let n = 0; while (v.x && n < 9999) { const g = glide(v, dt); v = g.v; x += g.by.x; n++ } return x }
  assert.ok(Math.abs(run(1 / 60) - run(1 / 120)) < 3)
  assert.ok(run(1 / 60) > 300 && run(1 / 60) < 450)
})

test('an opened print fits between the edges and its name', () => {
  for (const view of [...VIEWS, { w: 390, h: 844 }]) for (const a of artworks) {
    const b = openedAt(a.w / a.h, a.h, view)
    assert.ok(b.x >= 15 && b.y >= 40 && b.y + b.h <= view.h - 149 && Math.abs(b.w / b.h - a.w / a.h) < 0.001)
  }
})

test('what is under the hand can be found on the curved wall', () => {
  const view = { w: 1440, h: 900 }
  const size = Math.hypot(1440, 900) / 2
  for (const amount of [0, 0.4, 1]) for (const [x, y] of [[720, 450], [900, 500], [40, 800], [1430, 10]]) {
    const f = flatAt({ x, y }, amount, view)
    const r = Math.hypot(f.x - 720, f.y - 450) / size
    const k = r < 1e-4 ? 1 : 1 + (Math.sin(r * ORB) / Math.sin(ORB) / r - 1) * amount
    assert.ok(Math.hypot(720 + (f.x - 720) * k - x, 450 + (f.y - 450) * k - y) < 0.01)
  }
})

test('on a phone on its side an opened print has nearly the whole height', () => {
  for (const view of [{ w: 844, h: 390 }, { w: 667, h: 375 }, { w: 932, h: 430 }]) for (const a of artworks) {
    const b = openedAt(a.w / a.h, a.h, view)
    assert.ok(b.x >= 60 && b.y >= 12 && b.y + b.h <= view.h - 47)
    if (a.w < a.h) assert.ok(b.h > view.h * 0.8)
  }
})

test('a button lies where its print is seen on the curved wall', () => {
  const view = { w: 1440, h: 900 }
  const p = { x: 200, y: 484, w: 300, h: 360 }
  assert.deepEqual(boxOn(p, 0, view), p)
  const b = boxOn(p, 1, view)
  for (const [i, j] of [[0.02, 0.5], [0.98, 0.5], [0.5, 0.02], [0.5, 0.98], [0.5, 0.5]]) { // what is seen just inside it is the print
    const f = flatAt({ x: b.x + b.w * i, y: b.y + b.h * j }, 1, view)
    assert.ok(f.x > p.x - 12 && f.x < p.x + p.w + 12 && f.y > p.y - 12 && f.y < p.y + p.h + 12)
  }
})
