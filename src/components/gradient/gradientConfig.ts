/**
 * gradientConfig.ts — Palettes + tuning for the Three.js ink-fluid background.
 *
 * Each section provides a 2-stop `base` (the resting field gradient, top→bottom)
 * kept at a luminance that preserves that section's text contrast, and an `ink`
 * accent that the cursor + ambient drift inject as the visible liquid. The
 * active section is chosen by viewport centre and crossfades toward the next
 * (see paletteSelect.ts); the composite mixes base→ink by dye density.
 *
 * `energy` (0..1) scales the ambient stir for that section (see Simulation):
 * Hero churns hard so the dye folds into a deep-water look with caustic veins;
 * the other sections stay calm so their content reads cleanly. It crossfades
 * across seams just like the colours.
 */
import { rgb, type Vec3 } from './colors.ts'

export interface SectionPalette {
  base: [Vec3, Vec3]
  ink: Vec3
  energy: number
  /** How much of the liquid shows, 0..1 (default 1). The artwork stays. */
  dye?: number
}

// Monochrome "sterling" palettes: bone-white sections with graphite ink, and
// black sections with silver ink. Colour only enters through the chromatic
// aberration fringes. Projects is a still, clean ground for its list.
export const SECTION_PALETTES: Record<string, SectionPalette> = {
  hero: { base: [rgb(240, 238, 233), rgb(234, 232, 227)], ink: rgb(70, 70, 76), energy: 1.0 },
  about: { base: [rgb(30, 30, 33), rgb(10, 10, 11)], ink: rgb(150, 152, 160), energy: 0.32 },
  projects: { base: [rgb(240, 238, 233), rgb(234, 232, 227)], ink: rgb(120, 120, 126), energy: 0.18, dye: 0 },
  gallery: { base: [rgb(16, 16, 18), rgb(4, 4, 5)], ink: rgb(120, 122, 130), energy: 0.34 },
  contact: { base: [rgb(12, 12, 14), rgb(4, 4, 5)], ink: rgb(110, 112, 120), energy: 0.3, dye: 0.25 },
}

// What the nav previews over the hero: dark and light by turns. Contact's is light, whatever
// the hour; the page itself goes by New York's sky (contact/campSky.ts).
export const PREVIEW_PALETTES: Record<string, SectionPalette> = {
  ...SECTION_PALETTES,
  contact: { base: SECTION_PALETTES.projects.base, ink: rgb(90, 90, 96), energy: 0.3 },
}

// Stable-fluids sim tuning.
export const SIM = {
  // --- Resolution ---
  RES: 256,              // fluid grid size on desktop — higher = more detail, more GPU cost
  RES_MOBILE: 128,       // halved on mobile to save performance

  // --- Pressure Solver ---
  JACOBI: 18,            // Jacobi iterations per frame on desktop — more = smoother, more expensive
  JACOBI_MOBILE: 12,     // fewer iterations on mobile

  // --- Time & Dissipation ---
  DT: 0.1,               // advection timestep — lower = slower/calmer flow, higher = faster/more chaotic
  VEL_DISSIPATION: 0.985, // how fast velocity fades per frame — lower = thicker fluid, closer to 1 = flow persists longer
  DYE_DISSIPATION: 0.988, // how fast ink fades — higher = trails linger longer into veins, lower = evaporates quickly

  // --- Splat & Radius ---
  SPLAT_RADIUS: 0.0000275, // size of the cursor ink injection point — very small = precise thin thread of ink
  AMBIENT_RADIUS: 0.0205,  // spread of each ambient drift point — larger = softer, more blended wash

  // --- Forces ---
  CURSOR_FORCE: 5000,    // how hard the cursor pushes the fluid — higher = more dramatic mouse swirls
  AMBIENT_FORCE: 200,     // base background stir strength (×section energy) — higher = more background turbulence
  FORCE_CLAMP: 0.9,     // max force magnitude cap — prevents runaway velocity spikes

  // --- Density / Ink ---
  CURSOR_DENSITY: 0.5,     // dye injected by cursor per frame — 1 = full saturation at splat point
  AMBIENT_DENSITY: 0.025, // dye per ambient drift point — low so many overlapping points create a smooth wash, not blobs
  DYE_INTENSITY: 0.85,   // global ink vibrancy/opacity multiplier
  DYE_MAX: 1,            // max ink coverage — keeps ink from fully overwriting the base gradient (preserves text readability)

  // --- Refraction ---
  REFRACTION: 0.04,      // light-bending distortion on the composite — 0 = off, higher = more shimmer
}

export const GRADIENT = {
  SEAM_FADE: 0.85,
  MOBILE_SCALE: 0.5,
  MOBILE_DYE_SCALE: 0.4,  // ink strength on phones (coarser grid piles dye up faster)
  FRAME_MS_MOBILE: 10,
  GRAIN: 0.03,   // film-grain intensity added in the composite (0 = off)
  // --- Dithered chrome look (composite) ---
  DITHER_CSS_PX: 2,      // ordered-dither cell in CSS px (0 = smooth, no dither)
  DITHER_LEVELS: 4,      // tones per colour channel after dithering (2 = pure 1-bit)
  ABERRATION: 0.009,     // resting split into a spectrum, in uv (always on, centre-out)
  ABERRATION_HOT: 0.03,  // extra split around the moving cursor and in fast flow
  ART_STRENGTH: 0.3,     // how dark the artwork close-ups print (0 = off, 1 = full ink)
  ART_FORM_S: 2.4,       // seconds for the dither to gather into it
  ART_WORK_S: 1.4,       // the same for an opened project's: it answers a press
  ART_FIRST_S: 10,       // seconds the hero opens clean (or until a click)
  ART_HOLD_S: 9,         // seconds the hero keeps one piece before the next
  ART_ZOOM: 0.14,        // how far the pieces slowly zoom in and back out (0 = still)
  ART_ZOOM_S: 32,        // seconds for one zoom in and out
  ART_FADE_S: 0.6,       // seconds for it to scatter again
  PULSE_S: 3.6,          // seconds a pulse takes to cross the screen
  PULSE_PUSH: 0.12,      // how far its front pushes the type and the picture, in screen heights
  PULSE_SPLIT: 0.04,    // colour fringe on the front, likewise
  PULSE_INK: 0.5,        // how dark the front prints
  PULSE_SOFT: 0.15,      // strength when the artwork changes without a click (a click = 1)
  MORPH_S: 1.1,          // seconds for the name to re-form as the hovered section's (and back)
  TEXT_WARP: 0.28,       // how hard the flow bends [data-gl-text] type (velocity in grid heights × this)
  TEXT_SPLIT: 0.034,     // colour fringe of that type along the flow
  TEXT_SCALE: 0.75,      // text canvas resolution vs the framebuffer
  MOBILE_TEXT_FLOW: 0.3, // phones: TEXT_WARP / TEXT_SPLIT × this
}
