/**
 * goo.ts — the liquid outline of the cursor (Cursor.tsx)
 *
 * Everything the cursor is made of (the dot, the ink trail behind it, the pill
 * behind a nav entry) is a distance field; blending the fields before tracing
 * one outline round them is what makes the parts melt together.
 */
export interface Drop { x: number; y: number; r: number }
/** `r`: corner radius; fully round without it. `band`: hollow, with a rim this thick. */
export interface Pill { x: number; y: number; hw: number; hh: number; r?: number; band?: number }

/** How far apart (px) the dot and the pill start reaching for each other. */
export const MELT = 20

const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - (h * h * k) / 4
}

/** Distance to the trail: tapering capsules strung between the drops. */
function trail(drops: Drop[], x: number, y: number) {
  let d = Math.hypot(x - drops[0].x, y - drops[0].y) - drops[0].r
  for (let i = 1; i < drops.length; i++) {
    const a = drops[i - 1]
    const b = drops[i]
    const bx = b.x - a.x
    const by = b.y - a.y
    const len2 = bx * bx + by * by
    if (len2 < 0.01) continue
    const t = Math.max(0, Math.min(1, ((x - a.x) * bx + (y - a.y) * by) / len2))
    d = Math.min(d, Math.hypot(x - a.x - bx * t, y - a.y - by * t) - (a.r + (b.r - a.r) * t))
  }
  return d
}

function capsule(p: Pill, x: number, y: number) {
  const r = Math.min(p.hw, p.hh, p.r ?? Infinity)
  const qx = Math.max(Math.abs(x - p.x) - p.hw + r, 0)
  const qy = Math.max(Math.abs(y - p.y) - p.hh + r, 0)
  const d = Math.hypot(qx, qy) + Math.min(Math.max(Math.abs(x - p.x) - p.hw + r, Math.abs(y - p.y) - p.hh + r), 0) - r
  return p.band === undefined ? d : Math.max(d, -d - p.band)
}

// Marching squares: which cell edges (0 top, 1 right, 2 bottom, 3 left) the
// outline enters and leaves by, for each combination of corners inside.
const CASES: number[][] = [
  [], [3, 0], [0, 1], [3, 1], [1, 2], [3, 0, 1, 2], [0, 2], [3, 2],
  [2, 3], [2, 0], [0, 1, 2, 3], [2, 1], [1, 3], [1, 0], [0, 3], [],
]

/** SVG path data of the merged outline, relative to (ox, oy). */
export function gooPath(drops: Drop[], pill: Pill | Pill[] | null, ox = 0, oy = 0, melt = MELT): string {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  const grow = (x: number, y: number, rx: number, ry: number) => {
    x0 = Math.min(x0, x - rx); x1 = Math.max(x1, x + rx)
    y0 = Math.min(y0, y - ry); y1 = Math.max(y1, y + ry)
  }
  for (const d of drops) grow(d.x, d.y, d.r, d.r)
  const pills = Array.isArray(pill) ? pill : pill ? [pill] : []
  for (const p of pills) grow(p.x, p.y, p.hw, p.hh)
  const pad = MELT / 4 + 4
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad

  // Fine enough for a round dot, coarser for a long stroke (~5k samples).
  // A rim or a thin line has to be sampled finer than it is thick.
  const step = Math.min(Math.max(1.5, Math.sqrt(((x1 - x0) * (y1 - y0)) / 5000)), Math.max(1, (pills[0]?.band ?? Infinity) / 2), ...pills.map((p) => Math.max(0.8, Math.min(p.hw, p.hh))))
  const cols = Math.ceil((x1 - x0) / step) + 1
  const rows = Math.ceil((y1 - y0) / step) + 1
  const f = new Float32Array(cols * rows)
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = x0 + i * step
      const y = y0 + j * step
      let d = trail(drops, x, y)
      for (const p of pills) d = smin(d, capsule(p, x, y), melt)
      f[j * cols + i] = d
    }
  }

  // Every crossed grid edge gets an id; each cell links the edge it enters by
  // to the one it leaves by, and following the links closes the loops.
  const next = new Map<number, number>()
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < cols - 1; i++) {
      const k = j * cols + i
      const c = CASES[(f[k] < 0 ? 1 : 0) | (f[k + 1] < 0 ? 2 : 0) | (f[k + cols + 1] < 0 ? 4 : 0) | (f[k + cols] < 0 ? 8 : 0)]
      const edge = [k * 2, (k + 1) * 2 + 1, (k + cols) * 2, k * 2 + 1]
      for (let n = 0; n < c.length; n += 2) next.set(edge[c[n]], edge[c[n + 1]])
    }
  }
  const point = (id: number) => {
    const k = id >> 1
    const i = k % cols
    const j = (k - i) / cols
    const down = id & 1
    const a = f[k]
    const t = a / (a - f[down ? k + cols : k + 1])
    return [x0 + (i + (down ? 0 : t)) * step - ox, y0 + (j + (down ? t : 0)) * step - oy]
  }

  let path = ''
  while (next.size) {
    const start = next.keys().next().value as number
    const pts: number[][] = []
    let at: number | undefined = start
    while (at !== undefined && next.has(at)) {
      pts.push(point(at))
      const to: number = next.get(at)!
      next.delete(at)
      at = to
    }
    // Curves through the midpoints, so no grid facets show.
    const mid = (a: number[], b: number[]) => `${((a[0] + b[0]) / 2).toFixed(2)} ${((a[1] + b[1]) / 2).toFixed(2)}`
    path += `M${mid(pts[pts.length - 1], pts[0])}`
    pts.forEach((p, n) => { path += `Q${p[0].toFixed(2)} ${p[1].toFixed(2)} ${mid(p, pts[(n + 1) % pts.length])}` })
    path += 'Z'
  }
  return path
}
