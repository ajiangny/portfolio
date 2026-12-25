// cursorTrail.ts — the mouse's path over a picture canvas, as wallScene.ts bends by it
//
// Each point pulls, swings back once and settles.
import { TRAIL_MAX, type Trail } from '../about/wallScene'

const TRAIL_S = 1.3
const TRAIL_GAP_MS = 40
const PULL = 30          // px of pull per px/ms of cursor speed
const PULL_MAX = 44

interface Point { x: number; y: number; px: number; py: number; at: number }

/** `topOf`: where the canvas's top is on screen, or null while it is not there. */
export function createCursorTrail(topOf: () => number | null) {
  let points: Point[] = []
  let last: { x: number; y: number; t: number } | null = null
  const onMove = (e: PointerEvent) => {
    const top = e.pointerType === 'mouse' ? topOf() : null
    if (top === null) { last = null; return }
    const now = performance.now()
    const x = e.clientX
    const y = e.clientY - top
    if (!last || now - last.t > 120) { last = { x, y, t: now }; return }
    const dt = now - last.t
    if (dt < TRAIL_GAP_MS) return
    const dx = x - last.x
    const dy = y - last.y
    const dist = Math.hypot(dx, dy)
    if (dist > 2) {
      const pull = Math.min(PULL_MAX, (dist / dt) * PULL) / dist
      points.push({ x, y, px: dx * pull, py: dy * pull, at: now })
      if (points.length > TRAIL_MAX) points.shift()
    }
    last = { x, y, t: now }
  }
  window.addEventListener('pointermove', onMove, { passive: true })
  const trail: Trail = { data: new Float32Array(TRAIL_MAX * 4), count: 0 }
  return {
    trail,
    update(now: number) {
      points = points.filter((p) => now - p.at < TRAIL_S * 1000)
      points.forEach((p, i) => {
        const age = (now - p.at) / 1000
        // Eases in, so a new point never makes the picture jump.
        const k = Math.min(1, age / 0.09) * Math.exp(-age * 3.2) * Math.cos(age * 5) * (1 - age / TRAIL_S)
        trail.data.set([p.x, p.y, p.px * k, p.py * k], i * 4)
      })
      trail.count = points.length
    },
    dispose() { window.removeEventListener('pointermove', onMove) },
  }
}
