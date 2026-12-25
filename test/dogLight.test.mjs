import test from 'node:test'
import assert from 'node:assert/strict'
import { register } from 'node:module'
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { try { return await n(s, c) } catch (e) { if (s.startsWith('.')) return n(s + '.ts', c); throw e } }`))
const { facing } = await import('../src/components/about/dogLight.ts')

test('a round thing faces outwards all the way round', () => {
  const [w, h] = [20, 20]
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.hypot(x - 9.5, y - 9.5) < 8) data.set([238, 236, 231, 255], (y * w + x) * 4)
  const way = facing(data, w, h)
  const at = (x, y) => [...way.slice((y * w + x) * 2, (y * w + x) * 2 + 2)]
  assert.ok(at(2, 9)[0] < -0.5 && at(17, 9)[0] > 0.5, 'left and right')
  assert.ok(at(9, 2)[1] > 0.5 && at(9, 17)[1] < -0.5, 'up and down')
  assert.ok(Math.hypot(...at(9, 9)) < 0.2, 'the middle faces us')
  assert.deepEqual(at(0, 0), [0, 0])
})
