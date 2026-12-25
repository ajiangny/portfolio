import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { previewPlace, previewSize } from '../src/components/projects/previewPlace.ts'
import { GROUPS, TECH_LOGOS, works } from '../src/data/projectsData.ts'

const VIEWS = [[1024, 700], [1200, 760], [1440, 900], [1920, 1200]]

test('the preview stays on screen and off the name, wherever the cursor is', () => {
  for (const [w, h] of VIEWS) {
    const size = previewSize(w, 1152 / 596)
    for (let x = 0; x <= w; x += 40) {
      for (let y = 0; y <= h; y += 40) {
        const name = { left: 40, right: w * 0.45, top: y - 30, bottom: y + 30 }
        const c = previewPlace({ x, y }, name, size, { w, h })
        assert.ok(c.x - size.w / 2 >= name.right, `over the name at ${w} ${x}`)
        assert.ok(c.x + size.w / 2 <= w && c.y - size.h / 2 >= 0 && c.y + size.h / 2 <= h, `off screen at ${w} ${x},${y}`)
      }
    }
  }
})

test('the preview is beside the cursor when there is room', () => {
  const size = previewSize(1440, 2)
  const name = { left: 40, right: 420, top: 300, bottom: 360 }
  const right = previewPlace({ x: 600, y: 330 }, name, size, { w: 1440, h: 900 })
  assert.ok(right.x - size.w / 2 > 600)
  const left = previewPlace({ x: 1380, y: 330 }, name, size, { w: 1440, h: 900 })
  assert.ok(left.x + size.w / 2 < 1380)
})

test('every project is in a filter, and no filter is empty', () => {
  for (const w of works) assert.ok(w.groups.length && w.groups.every((g) => GROUPS.includes(g)), w.title)
  for (const g of GROUPS) assert.ok(works.some((w) => w.groups.includes(g)), g)
  assert.ok(works.find((w) => w.title === 'Pear Protocol').groups.includes('Experience'))
})

test('every project has its facts and pictures', () => {
  assert.equal(new Set(works.map((w) => w.title)).size, works.length)
  for (const w of works) {
    assert.ok(w.title && w.kind && w.role && w.text && w.tech.length, w.title)
    assert.ok(w.pictures.length > 0, w.title)
    for (const t of w.tech) assert.ok(TECH_LOGOS[t], `${t} has no logo`)
    assert.ok(existsSync(`public${w.art.src}`), w.art.src)
    assert.ok(!w.pictures[0].endsWith('.mp4'), w.title)
    const stills = w.pictures.map((f) => f.replace('.mp4', '.webp'))
    for (const f of [...w.pictures, ...stills, ...(w.motion ? [w.motion] : [])]) assert.ok(existsSync(`public/thumbnail/${f}`), f)
    for (const href of [w.live?.href, w.code].filter(Boolean)) {
      if (href.startsWith('/')) assert.ok(existsSync(`public${href}`), href)
      else assert.match(href, /^https:\/\//)
    }
  }
})
