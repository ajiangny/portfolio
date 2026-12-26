// campLayout.ts — where the camp's pieces stand on a given screen
//
// All in dots (2 css px, the site's grid), from the top left. Every piece stands
// with its foot on the ground, the further off the higher: the pines, the tent, and then
// the fire and the dogs, who are at `ground`, a little above the lower edge. On a wide screen the sky
// on the left is kept for the words; on a tall one it is the sky above.
import { DOT } from '../style/dither.ts'

/** The art's own size, in its pixels: one to a dot at 1440 × 900. */
export const ART = { // foot: the row it stands on; some have empty ones below it
  mountain: { w: 528, h: 224, foot: 222 }, line: { w: 396, h: 120, foot: 120 }, pineA: { w: 200, h: 316, foot: 311 },
  pineB: { w: 200, h: 316, foot: 312 }, tent: { w: 168, h: 112, foot: 95 }, fire: { w: 96, h: 112, foot: 112 },
} as const
export type Piece = keyof typeof ART

export interface Spot { art: Piece; x: number; y: number; w: number; h: number; foot: number; flip?: boolean }
/** The middle of its foot, and how wide it is (clouds.ts). */
export interface Cloud { shape: number; x: number; y: number; w: number }
export interface Camp {
  w: number
  h: number
  ground: number
  scale: number
  spots: Spot[]
  fire: Spot
  /** The middle of the flames: where the light comes from. */
  light: { x: number; y: number }
  moon: { x: number; y: number; r: number }
  clouds: Cloud[]
}

/** Art px from `ground` up to where the ground ends, give or take 6. */
export const CREST = 34
/** px from the top at which the ground is, with some of it in front. */
export const groundOf = (view: { w: number; h: number }) => Math.round(view.h * 0.93)

// x: the middle, as a share of the width; or `right`, art px from the right edge to the left of it.
// up: art px its foot is above the ground. s: size, of the scene's.
const WIDE = { base: 320, fire: { x: 0.417, s: 0.86 }, moon: { x: 0.76, y: 0.15 }, clouds: [
  { shape: 1, x: 0.88, y: 0.8, w: 250 }, { shape: 0, x: 0.4, y: 0.86, w: 330 }, { shape: 2, x: 0.12, y: 0.62, w: 110 },
  { shape: 1, x: 0.72, y: 0.36, w: 130 }, { shape: 2, x: 0.5, y: 0.15, w: 84 },
], put: [
  { art: 'mountain', x: 0.628, up: 26, s: 1 },
  { art: 'pineB', right: 215, up: 21, s: 0.8 },
  { art: 'pineA', right: 124, up: 14, s: 0.84, flip: true },
  { art: 'tent', x: 0.655, up: 4, s: 1 },
] } as const
const TALL = { base: 420, fire: { x: 0.3, s: 1 }, moon: { x: 0.8, y: 0.52 }, clouds: [
  { shape: 0, x: 0.3, y: 0.86, w: 190 }, { shape: 1, x: 0.8, y: 0.62, w: 110 }, { shape: 2, x: 0.35, y: 0.46, w: 64 },
], put: [
  { art: 'mountain', x: 0.52, up: 26, s: 0.62 },
  { art: 'pineA', right: 84, up: 16, s: 0.8, flip: true },
  { art: 'tent', x: 0.76, up: 5, s: 0.74 },
] } as const

export function campOf(view: { w: number; h: number }): Camp {
  const tall = view.w < view.h * 0.8
  const plan = tall ? TALL : WIDE
  const w = Math.ceil(view.w / DOT)
  const h = Math.ceil(view.h / DOT)
  const ground = Math.round(groundOf(view) / DOT)
  const scale = Math.max(0.4, Math.min(ground / plan.base, tall ? w / 195 : (w / 720) * 1.26))
  const spot = (art: Piece, mid: number, up: number, s: number, flip?: boolean): Spot => {
    const size = { w: Math.round(ART[art].w * s * scale), h: Math.round(ART[art].h * s * scale) }
    const foot = Math.round(ground - up * scale)
    return { art, x: Math.round(mid - size.w / 2), y: foot - Math.round(ART[art].foot * s * scale), foot, ...size, flip }
  }
  const spots = plan.put.map((p) => {
    const mid = 'x' in p ? p.x * w : w - p.right * scale + (ART[p.art].w * p.s * scale) / 2
    return spot(p.art, mid, p.up, p.s, 'flip' in p ? p.flip : undefined)
  })
  // The treeline runs right across, every other piece turned round so that they join.
  const line: Spot[] = []
  for (let x = Math.round(-10 * scale), i = 0; x < w; i++) {
    const s = spot('line', 0, 2, 1, i % 2 === 1)
    line.push({ ...s, x })
    x += s.w - 1
  }
  const fire = spot('fire', plan.fire.x * w, -8, plan.fire.s)
  return {
    w, h, ground, scale, fire,
    spots: [spots[0], ...line, ...spots.slice(1)],
    light: { x: fire.x + fire.w / 2, y: fire.y + fire.h * 0.62 },
    moon: { x: plan.moon.x * w, y: plan.moon.y * ground, r: 17 * scale },
    clouds: plan.clouds.map(({ shape, x, y, w: wide }) => ({ shape, x: Math.round(x * w), y: Math.round(y * ground), w: Math.round(wide * scale) })),
  }
}
