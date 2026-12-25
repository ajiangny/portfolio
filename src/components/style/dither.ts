// dither.ts — the site's dot grid, for anything drawn on a 2D canvas

export const DOT = 2          // css px, as GRADIENT.DITHER_CSS_PX
export const BONE = '#eeece7' // --color-cream
export const INK = '#0e0e10'

/** The background's 8×8 Bayer matrix: a dot's threshold, 0..1. */
export function bayer(x: number, y: number) {
  let v = 0
  for (let b = 0; b < 3; b++) v = (v << 2) | ((((x >> b) ^ (y >> b)) & 1) << 1) | ((y >> b) & 1)
  return (v + 0.5) / 64
}
