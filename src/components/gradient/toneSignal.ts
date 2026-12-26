// toneSignal.ts — how light is the background behind a few screen points?
//
// The wall-label nav (SiteHeader) registers a probe; FluidGradient answers it
// right after drawing a frame (the only moment the canvas can be read back),
// a few times a second while the page moves, about once a second otherwise.
export interface ToneProbe {
  /** Screen points (CSS px) to sample. */
  points: () => { x: number; y: number }[]
  /** Average brightness at each point, 0..1. Returns true while undecided, to be asked again soon. */
  answer: (tones: number[]) => boolean
}
interface Box { left: number; top: number; width: number; height: number }
export const toneSignal: {
  probe: ToneProbe | null
  /** While the Gallery's wall is up: how light it is behind a box on the screen, 0..1 (PrintWall.tsx). */
  wall: ((box: Box) => number | null) | null
} = { probe: null, wall: null }
