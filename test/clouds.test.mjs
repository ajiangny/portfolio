// test/clouds.test.mjs — run: node --test test/clouds.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { acrossAt, createDraught, sheetOf } from '../src/components/contact/clouds.ts'

const cloud = { shape: 0, x: 300, y: 200, w: 160 }

test('a cloud is white with some shade, and fits on its sheet', () => {
  for (const shape of [0, 1, 2]) {
    const s = sheetOf({ ...cloud, shape })
    let [body, shade] = [0, 0]
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
      const [a, b] = s.data.subarray((y * s.w + x) * 4)
      if (a > 128) { body++; shade += b / 255 }
      if (!x || !y || x === s.w - 1 || y === s.h - 1) assert.equal(a, 0)
    }
    assert.ok(body > 2500 && shade / body > 0.03 && shade / body < 0.5, `${body} ${shade / body}`)
  }
})

test('it goes across without end, and only turns up again out of sight', () => {
  const half = cloud.w * 0.66
  let was = acrossAt(cloud, 0, 720, 400, 1)
  assert.ok(Math.abs(was - 300) < 1e-6)
  let round = 0
  for (let t = 1; t < 2000; t++) {
    const x = acrossAt(cloud, t, 720, 400, 1)
    if (x < was) { round++; assert.ok(was > 720 + half - 6 && x < -half + 6) } else assert.ok(x > was && x - was < 6)
    was = x
  }
  assert.ok(round >= 2)
})

test('only a moving cursor stirs the air, along its way, and it comes to rest', () => {
  const d = createDraught(400, 300)
  for (let i = 0; i < 60; i++) d.blow({ x: 200, y: 150 }, 1 / 60)
  assert.equal(d.live, false)
  for (let i = 0; i < 12; i++) d.blow({ x: 200 + i * 5, y: 150 }, 1 / 60)
  const n = (Math.round(150 / 4) * d.cols + Math.round(230 / 4)) * 2
  assert.ok(d.live && d.data[n] > 4)
  for (let i = 0; i < 400; i++) d.blow({ x: 255, y: 150 }, 1 / 60)
  assert.equal(d.live, false)
  assert.ok(d.data.every((v) => v === 0))
})
