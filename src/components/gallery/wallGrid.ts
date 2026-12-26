// wallGrid.ts — where every print hangs on the Gallery's endless wall (PrintWall.tsx)
//
// Three straight rows of one height, each print at its own width. The wall repeats
// in both directions, so it is a position on a loop: `pos` is how far it has moved.

/** By artwork id. Mixed so that no two sketches or yellow prints touch; the rows come
 *  out all but equally long, and `slip` (in row heights) keeps their seams apart. */
export const ROWS = [
  { ids: [18, 1, 22, 13, 15, 10, 12, 2], slip: 0 },
  { ids: [20, 23, 16, 7, 6, 4, 9, 24], slip: -0.264 },
  { ids: [3, 8, 5, 14, 11, 21, 19, 17], slip: -0.443 },
]
const GAP = 20
const TOP = 84         // the first row hangs clear of the nav
const TALL = 0.4       // a row, as a share of the screen
const START = 0.7      // which part of the loop is seen first

export interface Vec { x: number; y: number }
export interface Cell { id: number; row: number; x: number; w: number }
export interface Wall { h: number; w: number; tall: number; view: { w: number; h: number }; cells: Cell[] }
/** A print on the wall, from the screen's top left. Each has two: `copy` 1 is a whole wall further down. */
export interface Place { id: number; copy: 0 | 1; x: number; y: number; w: number; h: number; seen: boolean }

export function makeWall(view: { w: number; h: number }, ratioOf: (id: number) => number): Wall {
  const sums = ROWS.map((r) => r.ids.reduce((s, id) => s + ratioOf(id), 0))
  const long = Math.max(...sums)
  const widest = Math.max(...ROWS.flatMap((r) => r.ids.map(ratioOf)))
  // Never so low that the loop is shorter than a very wide screen.
  const h = Math.round(Math.max(200, view.h * TALL, (view.w - 7 * GAP) / (long - widest)))
  const w = long * h + 8 * GAP
  const cells = ROWS.flatMap((r, row) => {
    const gap = (w - sums[row] * h) / r.ids.length
    let x = r.slip * h
    return r.ids.map((id) => {
      const cell = { id, row, x, w: ratioOf(id) * h }
      x += cell.w + gap
      return cell
    })
  })
  return { h, w, tall: ROWS.length * (h + GAP), view, cells }
}

const loop = (v: number, size: number) => ((v % size) + size) % size

export const startOf = (wall: Wall): Vec => ({ x: -START * wall.w, y: 0 })

/** Where everything is once the wall has moved by `pos`. */
export function placesOf(wall: Wall, pos: Vec): Place[] {
  return wall.cells.flatMap((c) => {
    // Just off the left or the top is where a print goes round to the other side.
    const x = loop(c.x + pos.x + c.w, wall.w) - c.w
    const y = loop(TOP + c.row * (wall.h + GAP) + pos.y + wall.h, wall.tall) - wall.h
    return ([0, 1] as const).map((copy) => {
      const top = y + copy * wall.tall
      return { id: c.id, copy, x, y: top, w: c.w, h: wall.h, seen: x < wall.view.w && x + c.w > 0 && top < wall.view.h && top + wall.h > 0 }
    })
  })
}

/** The shortest move that brings a print whole onto the screen, below the nav. */
export function towards(wall: Wall, pos: Vec, id: number): Vec {
  const p = placesOf(wall, pos).filter((q) => q.id === id)
  const across = (x: number, w: number) => {
    const room = Math.max(GAP, Math.min(64, (wall.view.w - w) / 2))
    return x < room ? room - x : x + w > wall.view.w - room ? wall.view.w - room - x - w : 0
  }
  const moves = p.flatMap((q) => [-wall.w, 0, wall.w].flatMap((dx) => [-wall.tall, 0].map((dy) => {
    const y = q.y + dy
    return { x: across(q.x + dx, q.w), y: y < TOP ? TOP - y : y + q.h > wall.view.h - GAP ? wall.view.h - GAP - y - q.h : 0 }
  })))
  return moves.reduce((a, m) => (Math.hypot(m.x, m.y) < Math.hypot(a.x, a.y) ? m : a))
}

const FRICTION_S = 0.38
const FASTEST = 4200 // px/s
/** A moment of gliding: the speed left (px/s) and how far it went. */
export function glide(v: Vec, dt: number): { v: Vec; by: Vec } {
  const k = Math.exp(-dt / FRICTION_S)
  const left = { x: v.x * k, y: v.y * k }
  const by = { x: (v.x - left.x) * FRICTION_S, y: (v.y - left.y) * FRICTION_S }
  return Math.hypot(left.x, left.y) < 4 ? { v: { x: 0, y: 0 }, by } : { v: left, by }
}
export function capped(v: Vec): Vec {
  const speed = Math.hypot(v.x, v.y)
  return speed > FASTEST ? { x: (v.x / speed) * FASTEST, y: (v.y / speed) * FASTEST } : v
}

/** 0 at the middle of the screen .. 1 at its corners. */
export const farOf = (p: { x: number; y: number; w: number; h: number }, view: { w: number; h: number }) =>
  Math.min(1, Math.hypot((p.x + p.w / 2) / view.w - 0.5, (p.y + p.h / 2) / view.h - 0.5) / 0.7072)

/** The largest a print is shown when opened, in the middle of the screen. */
export function openedAt(ratio: number, natural: number, view: { w: number; h: number }) {
  const phone = view.w < 768
  const flat = view.h <= 500 // a phone on its side: the name alone, and the thumbnails make way
  const side = flat ? 72 : phone ? 16 : 96
  const top = flat ? 12 : phone ? 64 : 48
  const foot = flat ? 48 : phone ? 156 : 150 // its name and the row of thumbnails
  const h = Math.min(view.h - top - foot, (view.w - 2 * side) / ratio, natural * 1.25)
  return { x: (view.w - h * ratio) / 2, y: top + (view.h - top - foot - h) / 2, w: h * ratio, h }
}

// Dragged or left alone, the wall lies round a ball the size of the screen (orb() in
// about/wallScene.ts): `r` 0 at the middle .. 1 in the corners, `amount` 0 flat .. 1.
export const ORB = 0.85 // radians from its middle to a corner
/** Towards its rim the prints break into black and white dots: none at the first of these, all at the second, as `r`. */
export const FAR = [0.42, 0.74]
const orbed = (r: number, amount: number) => r + (Math.sin(Math.min(r * ORB, Math.PI / 2)) / Math.sin(ORB) - r) * amount

/** The point of the flat wall that is seen at `p`: so that a print stays under the hand. */
export function flatAt(p: Vec, amount: number, view: { w: number; h: number }): Vec {
  const q = { x: p.x - view.w / 2, y: p.y - view.h / 2 }
  const size = Math.hypot(view.w, view.h) / 2
  const seen = Math.hypot(q.x, q.y) / size
  if (!amount || seen < 1e-4 || seen >= 1) return p
  let [lo, hi] = [0, 1]
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    if (orbed(mid, amount) < seen) lo = mid
    else hi = mid
  }
  const k = lo / seen
  return { x: view.w / 2 + q.x * k, y: view.h / 2 + q.y * k }
}

/** A print's box as it is seen on the curved wall: round its corners and the middles of its sides. */
export function boxOn(p: { x: number; y: number; w: number; h: number }, amount: number, view: { w: number; h: number }) {
  if (!amount) return { x: p.x, y: p.y, w: p.w, h: p.h }
  const size = Math.hypot(view.w, view.h) / 2
  const xs: number[] = []
  const ys: number[] = []
  for (const i of [0, 0.5, 1]) for (const j of [0, 0.5, 1]) {
    const q = { x: p.x + p.w * i - view.w / 2, y: p.y + p.h * j - view.h / 2 }
    const r = Math.hypot(q.x, q.y) / size
    const k = r < 1e-4 ? 1 : orbed(r, amount) / r
    xs.push(view.w / 2 + q.x * k)
    ys.push(view.h / 2 + q.y * k)
  }
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}
