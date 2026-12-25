// workSignal.ts — the artwork of the project that is open in Work, for the background
//
// Projects writes it, FluidGradient reads it each frame and lets the dither gather
// into it in place of the section's own piece. As hoverSignal.ts does for the nav.
import type { ArtFrame } from '../../data/sectionArt'

export const workSignal: {
  art: ArtFrame | null
  /** Where it spreads from, in client px: the row that was pressed. */
  from: { x: number; y: number } | null
} = { art: null, from: null }
