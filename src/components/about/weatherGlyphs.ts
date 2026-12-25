// weatherGlyphs.ts — the weather, drawn like the nav's gothic gear (GearIcon.tsx)
//
// Same rules: one flat colour on a 24 grid, tips that end in waisted diamonds,
// and the four-point star cut out of the body. Each glyph is a few parts, so
// that each can move by itself (.weather-icon in index.css).

export type Glyph = 'sun' | 'moon' | 'sunCloud' | 'moonCloud' | 'cloud' | 'fog' | 'rain' | 'snow' | 'storm'
export interface Part {
  d: string
  move?: 'spin' | 'sway' | 'drift' | 'fall' | 'flash'
  /** Seconds it moves after the others. */
  wait?: number
  /** Passes behind the glyph's cloud, with a gap round it. */
  behind?: boolean
  /** Its shapes overlap, and none is a hole. */
  solid?: boolean
}

const n = (v: number) => +v.toFixed(2)
const poly = (pts: number[][]) => `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z`

/** The gear's star, its points `r` from the middle. */
const star = (x: number, y: number, r: number) => {
  const q = r * 0.156
  return `M${n(x)} ${n(y - r)}Q${n(x + q)} ${n(y - q)} ${n(x + r)} ${n(y)}Q${n(x + q)} ${n(y + q)} ${n(x)} ${n(y + r)}Q${n(x - q)} ${n(y + q)} ${n(x - r)} ${n(y)}Q${n(x - q)} ${n(y - q)} ${n(x)} ${n(y - r)}Z`
}
const disc = (x: number, y: number, r: number) => `M${n(x - r)} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`

/** Shapes given along a ray (how far out, how far to the side), turned `turn` eighths round x, y. */
const ray = (x: number, y: number, turn: number, pts: number[][]) => {
  const a = (turn * Math.PI) / 4
  return poly(pts.map(([out, side]) => [x + out * Math.sin(a) + side * Math.cos(a), y - out * Math.cos(a) + side * Math.sin(a)]))
}
/** A diamond on a short waist. */
const tooth = (from: number, to: number, half: number) => {
  const wide = from + (to - from) * 0.45
  return [[from, -half * 0.45], [wide - half * 0.7, -half * 0.4], [wide, -half], [to, 0], [wide, half], [wide - half * 0.7, half * 0.4], [from, half * 0.45]]
}

const sun = (x: number, y: number, s: number) =>
  disc(x, y, n(5.6 * s)) + star(x, y, 4.4 * s)
  + Array.from({ length: 8 }, (_, i) => ray(x, y, i, tooth(6.7 * s, (i % 2 ? 10.8 : 11.7) * s, (i % 2 ? 1.3 : 1.75) * s))).join('')

/** A crescent open to the upper right, its horns drawn to points. */
const moon = (x: number, y: number, s: number) => {
  const p = (dx: number, dy: number) => `${n(x + dx * s)} ${n(y + dy * s)}`
  return `M${p(-0.4, -10)}A${n(9.6 * s)} ${n(9.6 * s)} 0 1 0 ${p(10, 2.6)}A${n(7.9 * s)} ${n(7.9 * s)} 0 0 1 ${p(-0.4, -10)}Z`
}

/** Three cusped lobes on a base that runs out to a point at either end. */
const cloud = (x: number, y: number, s: number) => {
  const p = (dx: number, dy: number) => `${n(x + dx * s)} ${n(y + dy * s)}`
  const r = (v: number) => `${n(v * s)} ${n(v * s)}`
  return `M${p(-11.6, 5.2)}L${p(-9.4, 3.6)}A${r(4.3)} 0 0 1 ${p(-5.9, -2.6)}A${r(6)} 0 0 1 ${p(5.2, -3.4)}A${r(4.4)} 0 0 1 ${p(9.4, 3.6)}L${p(11.6, 5.2)}L${p(9.2, 6.8)}L${p(-9.2, 6.8)}Z`
}

const HIGH = cloud(12, 8.8, 0.9)
/** A falling drop: a long diamond, leaning. */
const drop = (x: number, y: number) => poly([[x + 1.1, y], [x + 1.15, y + 3.4], [x - 1.1, y + 6.2], [x - 1.35, y + 3]])
/** A bar with diamond ends. */
const bar = (x0: number, x1: number, y: number) =>
  poly([[x0, y], [x0 + 1.7, y - 1.35], [x0 + 3, y - 0.7], [x1 - 3, y - 0.7], [x1 - 1.7, y - 1.35], [x1, y], [x1 - 1.7, y + 1.35], [x1 - 3, y + 0.7], [x0 + 3, y + 0.7], [x0 + 1.7, y + 1.35]])

const flakeArm = (i: number) => {
  const turn = (i * 4) / 3
  // Wound the same way on both sides, or they would cut into the arm.
  const twig = (side: number) => {
    const pts = [[4.9, 0], [7.2, side * 3.1], [8.7, side * 2.8], [6.9, 0]]
    return ray(12, 12, turn, side < 0 ? pts : pts.reverse())
  }
  return ray(12, 12, turn, [[3, -0.75], [8.6, -0.7], [9.7, -1.5], [11.8, 0], [9.7, 1.5], [8.6, 0.7], [3, 0.75]]) + twig(1) + twig(-1)
}

export const GLYPHS: Record<Glyph, Part[]> = {
  sun: [{ d: sun(12, 12, 1), move: 'spin' }],
  moon: [{ d: moon(11.4, 12.4, 1), move: 'sway' }, { d: star(17.4, 6.6, 4.6), move: 'flash' }],
  cloud: [{ d: cloud(12, 12, 1) + star(12, 11.8, 4.2), move: 'drift' }],
  sunCloud: [{ d: sun(15.4, 8.4, 0.7), move: 'spin', behind: true }, { d: cloud(10.2, 15.6, 0.84), move: 'drift' }],
  moonCloud: [{ d: moon(15.6, 8.4, 0.72), move: 'sway', behind: true }, { d: cloud(10.2, 15.6, 0.84), move: 'drift' }],
  fog: [
    { d: cloud(12, 7.6, 0.8) },
    { d: bar(1.2, 18.6, 16.6), move: 'drift' },
    { d: bar(5.4, 22.8, 21), move: 'drift', wait: 0.12 },
  ],
  rain: [
    { d: HIGH + star(12, 8.4, 3.6) },
    ...[6.6, 12.2, 17.8].map((x, i): Part => ({ d: drop(x, i === 1 ? 17.4 : 16.4), move: 'fall', wait: i === 1 ? 0.15 : i * 0.05 })),
  ],
  storm: [
    { d: HIGH + star(12, 8.4, 3.6) },
    { d: poly([[13.6, 15.8], [8.6, 19.8], [11.4, 20], [9.4, 24], [15.6, 19], [12.6, 18.8], [16, 15.8]]), move: 'flash' },
  ],
  snow: [{ d: Array.from({ length: 6 }, (_, i) => flakeArm(i)).join('') + star(12, 12, 4), move: 'spin', solid: true }],
}
/** What passes in front of the parts that are `behind`. */
export const COVER = GLYPHS.sunCloud[1].d
