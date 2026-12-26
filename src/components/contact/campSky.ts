// campSky.ts — what the sky over the camp is like: New York's, at this moment
//
// Everything follows from how high the sun is, and by degrees: the camp is printed in one
// ink on one paper, slate by day, warmer as the sun comes down, indigo after it, and then
// the night takes over. Pure, but for the clock.

const LAT = 40.71
const LON = -74.01
const RAD = Math.PI / 180
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14)
const MONTH_MS = 29.530588853 * 864e5

/** Where the sun is, in degrees: `up` above the horizon, `round` from the north through the east. */
export function sunAt(at: Date) {
  const n = at.getTime() / 864e5 - 10957.5 // days since the start of 2000
  const mean = (357.529 + 0.98560028 * n) * RAD
  const along = (280.459 + 0.98564736 * n + 1.915 * Math.sin(mean) + 0.02 * Math.sin(2 * mean)) * RAD
  const tilt = 23.439 * RAD
  const dec = Math.asin(Math.sin(tilt) * Math.sin(along))
  const asc = Math.atan2(Math.cos(tilt) * Math.sin(along), Math.cos(along))
  const hour = (280.46062 + 360.98564737 * n + LON) * RAD - asc
  const up = Math.asin(Math.sin(LAT * RAD) * Math.sin(dec) + Math.cos(LAT * RAD) * Math.cos(dec) * Math.cos(hour))
  const round = Math.atan2(-Math.sin(hour), Math.tan(dec) * Math.cos(LAT * RAD) - Math.sin(LAT * RAD) * Math.cos(hour))
  return { up: up / RAD, round: ((round / RAD) + 360) % 360 }
}

/** 0 new .. 0.5 full .. 1 new again. */
export const moonAt = (at: Date) => ((((at.getTime() - NEW_MOON) / MONTH_MS) % 1) + 1) % 1

export interface CampSky {
  /** The sun's height, in degrees. */
  up: number
  /** Across, 0 east .. 1 west, and up, 0..1. */
  sun: { across: number; up: number }
  moon: number
}

type Rgb = [number, number, number]
export interface Look {
  /** The page, and the white of the clouds. */
  paper: Rgb
  /** The dots of the sky, at the top and at the horizon. */
  sky: Rgb
  low: Rgb
  /** The ink, from its darkest. */
  dark: Rgb
  mid: Rgb
  pale: Rgb
  /** Of all that there is, over the night, 0..1. */
  day: number
  /** Of the fire's light that shows, 0..1. */
  eve: number
  /** The words are ink, not bone. */
  light: boolean
  /** The one disc in the sky: how far it is the moon rather than the sun, and how low it has sunk, 0..1. */
  moon: number
  sunk: number
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb
const LOOKS = ([ // the sun's height, then: paper, sky, low, dark, mid, pale
  [-9, '#21212b', '#15151d', '#40353f', '#0b0b0f', '#1b1b24', '#33323e'],
  [-4.5, '#4f4a5b', '#343244', '#8a5d5c', '#1b1922', '#3d394a', '#5f5868'],
  [-0.5, '#dcc0ae', '#85798a', '#c08672', '#4a404a', '#937b7e', '#bfa195'],
  [5, '#ece2d6', '#9c9da5', '#cfb09a', '#56545a', '#a1988f', '#d0c5b8'],
  [14, '#eeece7', '#92a3b5', '#a9b6c2', '#4d5c6c', '#97a5b2', '#c5cdd3'],
] as const).map(([up, ...c]) => ({ up, colours: c.map(rgb) }))
const NIGHT = [-12, -6] // the sun's height: only night .. none of it yet
export const TURN = -3.25 // at which ink and bone read as well on the paper
const smooth = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t) }

/** What it all looks like with the sun this high. */
export function lookAt(up: number): Look {
  const n = Math.max(1, LOOKS.findIndex((l) => l.up >= up))
  const [a, b] = up >= LOOKS.at(-1)!.up ? [LOOKS.at(-1)!, LOOKS.at(-1)!] : [LOOKS[n - 1], LOOKS[n]]
  const k = a === b ? 0 : clamp01((up - a.up) / (b.up - a.up))
  const [paper, sky, low, dark, mid, pale] = a.colours.map((c, i) => c.map((v, j) => v + (b.colours[i][j] - v) * k) as Rgb)
  return { paper, sky, low, dark, mid, pale, day: smooth(NIGHT[0], NIGHT[1], up), eve: 1 - smooth(-5, 5, up), light: up > TURN, moon: 1 - smooth(-9.5, -2.5, up), sunk: Math.exp(-(((up + 1) / 8) ** 2)) }
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
export function skyFor(at: Date): CampSky {
  const { up, round } = sunAt(at)
  return { up, sun: { across: clamp01((round - 60) / 240), up: clamp01(up / 73) }, moon: moonAt(at) }
}
