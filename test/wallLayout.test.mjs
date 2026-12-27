import test from 'node:test'
import assert from 'node:assert/strict'
import { fitW, layoutWall } from '../src/components/about/wallLayout.ts'

const images = Array.from({ length: 9 }, (_, i) => `${i}.webp`)

test('an upright phone gets a taller wall, with the photo whole and in the middle', () => {
  for (const [w, h] of [[320, 568], [360, 640], [390, 844], [430, 932]]) {
    const span = (tall) => {
      const { cells } = layoutWall(images, 3, 4, w * fitW(tall), h - 96, tall)
      const p = cells.find((c) => c.isProfile)
      const ys = cells.map((c) => [c.y - c.h / 2, c.y + c.h / 2]).flat()
      return { p, cells, tall: Math.max(...ys) - Math.min(...ys) }
    }
    const now = span(true)
    assert.ok(now.tall > span(false).tall * 1.2, `${w}: taller`)
    assert.ok(now.tall <= h - 96 + 1)
    assert.ok(now.p.w < w)
    const xs = now.cells.map((c) => c.x - now.p.x)
    assert.ok(Math.abs(Math.min(...xs) + Math.max(...xs)) < 1)
  }
})
