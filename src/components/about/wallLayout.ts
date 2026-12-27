// wallLayout.ts — where each picture hangs on the About art wall, and when
//
// A layered cluster with the profile photo dead-centre and largest. Pictures
// recede by ring (Chebyshev distance from the centre): smaller, fainter and
// tucked behind their inner neighbours. Every size is a multiple of one unit
// `cellW`, solved so the cluster always fits the space given.

export const WALL_NAV_PX = 80        // kept clear above the wall
export const WALL_FOOT_PX = 16
const ASPECT = 1.5                   // portrait 2:3 (h / w)
const SCALE_BY_RING = [1, 0.74, 0.54]
const OPACITY_BY_RING = [1, 0.82, 0.55]
// Spacing between neighbouring centres. Less than a picture's size: overlap.
const STEP_X = 0.96                  // × cellW, outer rows
const STEP_X_MID = 1.16              // × cellW, the middle row gets a wider gap
const STEP_Y = 0.64                  // × picture height
const COL_HEIGHT = 0.88              // columns beside the centre are shorter
const MID_ROW_SCALE = 1.1
// An upright phone: the rows further apart and the sides a little past the screen's, to fill it.
const TALL = { X_MID: 1, Y: 0.9 }
/** How much of the screen's width the wall may take. */
export const fitW = (tall: boolean) => (tall ? 1.15 : 0.88)

// Concave wall: pictures tilt toward the centre and drift apart on scroll.
// The profile (dx = dy = 0) does neither.
const TILT_PER_COL = 6               // degrees
const TILT_PER_ROW = 7
const TILT_MAX = 15
const DRIFT_X = 0.05                 // × cellW per column
const DRIFT_Y = 0.035                // × cellW per row

// Timing, in About progress. Below 0 the Hero is still scrolling away (its
// whole height is 1/6), so the pictures start to form as the ink floods in.
const FORM_PROFILE = -0.105
const FORM_RINGS = -0.075
const FORM_RING_STEP = 0.025
export const FORM_LEN = 0.115
const LEAVE_START = 0.15             // outermost ring first
const LEAVE_RING_STEP = 0.05
export const LEAVE_LEN = 0.15      // comes apart, crosses over, lands on the frames

// The profile photo sets off right after the outermost artworks, ahead of the
// inner ones: to grains, across, and back to a photo in its About tile. [start, end] of each step.
export const PHOTO = {
  BREAK: [0.16, 0.21],
  CROSS: [0.195, 0.335],
  FILL: [0.32, 0.39],
  TILE: [0.26, 0.32], // the tile's ink ground, for the grains to land on
} as const
/** How far down the photo its tile looks, 0..1: a wide tile would show mostly sky. */
export const PHOTO_FOCUS = { GRID: 0, COLUMN: 0.48 }
// Then the other tiles fill in by themselves, on a clock instead of the scroll:
// the moment that says you have arrived.
export const BUILD = {
  AT: 0.39,        // About progress that sets it off
  UNDO: 0.355,     // scrolling back past this takes the tiles away again
  S: 1.3,          // seconds for all of them
  UNDO_S: 0.4,
  STEP: 0.083,       // of the whole, between one tile and the next
  SPAN: 0.5,       // of the whole, for one tile
}

/** Phones: all of them sooner and faster, before a flick can get to the last. */
export const BUILD_PHONE = { AT: 0.33, UNDO: 0.3, S: 0.5 }
/** The dogs come apart this long before the page starts to turn into Projects (projects/arrival.ts). */
export const DOGS_OUT = 0.02

/** 0..1 through one of the steps above. */
export const through = (v: number, [from, to]: readonly [number, number]) => Math.max(0, Math.min(1, (v - from) / (to - from)))

/** While the wall rests, between forming and coming apart, it is never quite still: 0 .. 1 of that at a progress. */
export const restless = (v: number) => Math.min(through(v, [-0.01, 0.04]), 1 - through(v, [0.12, 0.16]))
const FLOAT = { PX: [2, 5, 9], TILT: 1.1 } // by ring; degrees
const LEAN = { PX: [3, 9, 18], TILT: 2.4 } // with the cursor, likewise
const NEAR = { GROW: 0.045, FLAT: 0.6 }    // the picture under it: bigger, and turned to the front

/**
 * Where a picture has floated to: px from its place, degrees, scale. `t` in s; `lean` is the
 * cursor from the middle of the screen, -1..1; `near` how far this one has come forward, 0..1.
 */
export function floatOf(c: WallCell, t: number, lean: { x: number; y: number }, near: number) {
  const own = c.x * 0.013 + c.y * 0.021 // its own time
  const far = pick(FLOAT.PX, c.ring)
  const shift = pick(LEAN.PX, c.ring)
  return {
    x: Math.sin(t * 0.43 + own * 1.7) * far * 0.6 - lean.x * shift,
    y: Math.sin(t * 0.61 + own) * far - lean.y * shift * 0.7,
    tiltX: (c.isProfile ? 0 : Math.sin(t * 0.5 + own * 2.3) * FLOAT.TILT) + lean.y * LEAN.TILT * (c.isProfile ? 0.5 : 1) - c.tiltX * near * NEAR.FLAT,
    tiltY: (c.isProfile ? 0 : Math.cos(t * 0.37 + own) * FLOAT.TILT) - lean.x * LEAN.TILT * (c.isProfile ? 0.5 : 1) - c.tiltY * near * NEAR.FLAT,
    scale: 1 + near * NEAR.GROW * (c.isProfile ? 0.4 : 1),
  }
}

// At rest the pictures are printed in dots, and the real one opens under the cursor.
export const BARE_S = 0.6  // for it to open all the way
export const BACK_S = 0.45 // for the dots to be back
/** How much of a picture is bare: `open`, how far from the cursor, and `kept`, the share of that not yet dots again. */
export interface Bare { open: number; kept: number }
export function bare({ open, kept }: Bare, over: boolean, dt: number): Bare {
  if (over) return { open: Math.min(1, open + dt / BARE_S), kept: open ? Math.min(1, kept + dt / 0.12) : 1 }
  const left = Math.max(0, kept - dt / BACK_S)
  return { open: left ? open : 0, kept: left }
}

export interface WallCell {
  src: string
  isProfile: boolean
  /** Centre and size, px from the cluster's top-left. */
  x: number; y: number; w: number; h: number
  z: number
  ring: number // from the photo outwards
  opacity: number
  tiltX: number; tiltY: number       // degrees
  driftX: number; driftY: number     // px at full drift
  shadow: { y: number; blur: number; a: number }
  formStart: number
  leaveStart: number
}

const pick = (arr: number[], r: number) => arr[Math.min(r, arr.length - 1)]
const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v))

export function layoutWall(images: string[], cols: number, profileIndex: number, availW: number, availH: number, tall = false) {
  const rows = Math.ceil(images.length / cols)
  const midCol = profileIndex % cols
  const midRow = Math.floor(profileIndex / cols)
  const rings = Math.max(midCol, cols - 1 - midCol, midRow, rows - 1 - midRow)

  const units = images.map((src, i) => {
    const dx = (i % cols) - midCol
    const dy = Math.floor(i / cols) - midRow
    const ring = Math.max(Math.abs(dx), Math.abs(dy))
    const w = pick(SCALE_BY_RING, ring) * (dy === 0 ? MID_ROW_SCALE : 1)
    return {
      src, i, dx, dy, ring, w,
      h: w * ASPECT * (dx === 0 ? 1 : COL_HEIGHT),
      x: dx * (dy ? STEP_X : tall ? TALL.X_MID : STEP_X_MID),
      y: dy * (tall ? TALL.Y : STEP_Y) * ASPECT,
    }
  })
  const halfW = Math.max(...units.map((u) => Math.abs(u.x) + u.w / 2))
  const halfH = Math.max(...units.map((u) => Math.abs(u.y) + u.h / 2))
  const cellW = Math.max(1, Math.floor(Math.min(availW / (2 * halfW), availH / (2 * halfH))))

  const cells: WallCell[] = units.map((u) => {
    const isProfile = u.i === profileIndex
    const near = rings - u.ring
    return {
      src: u.src,
      isProfile,
      x: (halfW + u.x) * cellW,
      y: (halfH + u.y) * cellW,
      w: u.w * cellW,
      h: u.h * cellW,
      z: isProfile ? 60 : 40 - u.ring * 8 + (u.dx === 0 || u.dy === 0 ? 2 : 0),
      ring: u.ring,
      opacity: pick(OPACITY_BY_RING, u.ring),
      tiltX: clamp(u.dy * TILT_PER_ROW, TILT_MAX),
      tiltY: clamp(-u.dx * TILT_PER_COL, TILT_MAX),
      driftX: u.dx * DRIFT_X * cellW,
      driftY: u.dy * DRIFT_Y * cellW,
      shadow: isProfile
        ? { y: 18, blur: 50, a: 0.34 }
        : { y: 8 + near * 5, blur: 22 + near * 14, a: 0.16 + near * 0.05 },
      formStart: isProfile
        ? FORM_PROFILE
        : FORM_RINGS + (u.ring - 1) * FORM_RING_STEP + (((u.i * 37) % 17) / 17) * 0.016,
      leaveStart: LEAVE_START + near * LEAVE_RING_STEP + (((u.i * 73) % 25) / 25 - 0.5) * 0.024,
    }
  })
  return { width: 2 * halfW * cellW, height: 2 * halfH * cellW, cells }
}
