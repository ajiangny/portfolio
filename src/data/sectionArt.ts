// sectionArt.ts — which artwork the background dither forms in each section
//
// Chosen for how they survive the dither: light sections print a picture's
// shadows, so they take portraits with dark hair and pen sketches; dark
// sections print its highlights, so they take lit faces on dark grounds.
export interface ArtFrame {
  src: string
  focus: [number, number] // the point that matters, as a share of the picture (from top left)
  at: [number, number]    // where that point sits on screen, likewise
  zoom: number            // crop width, as a share of the widest that fits
  tall?: Pick<ArtFrame, 'at' | 'zoom'> // framing on portrait screens (default TALL)
  strength?: number       // multiplies GRADIENT.ART_STRENGTH
}

// Phones: the whole picture's height, with the focus in the open area above the name.
export const TALL: Pick<ArtFrame, 'at' | 'zoom'> = { at: [0.5, 0.36], zoom: 1 }

// The hero draws from these at random. Close-ups put the eyes in the open corner
// under "Andrew", left of "Jiang"; figures stand to the right; scenes fill the screen.
export const HERO_ART: ArtFrame[] = [
  // Close-ups
  { src: '/art/art12.webp', focus: [0.45, 0.46], at: [0.25, 0.8], zoom: 0.7 },
  { src: '/art/art9.webp', focus: [0.5, 0.35], at: [0.25, 0.8], zoom: 0.6 },
  { src: '/art/art11.webp', focus: [0.5, 0.34], at: [0.25, 0.8], zoom: 0.7 },
  { src: '/art/art17.webp', focus: [0.54, 0.34], at: [0.3, 0.72], zoom: 0.7 },
  // Upper bodies
  { src: '/art/art8.webp', focus: [0.47, 0.42], at: [0.78, 0.28], zoom: 0.8 },
  { src: '/art/art4.webp', focus: [0.55, 0.42], at: [0.78, 0.28], zoom: 0.8 },
  { src: '/art/art3.webp', focus: [0.48, 0.22], at: [0.78, 0.28], zoom: 0.8 },
  { src: '/art/art10.webp', focus: [0.45, 0.4], at: [0.78, 0.28], zoom: 0.8 },
  { src: '/art/art14.webp', focus: [0.5, 0.25], at: [0.78, 0.28], zoom: 0.8 },
  { src: '/art/art21.webp', focus: [0.48, 0.2], at: [0.78, 0.28], zoom: 0.8 },
  { src: '/art/art20.webp', focus: [0.47, 0.2], at: [0.78, 0.28], zoom: 0.8 },
  // Scenes
  { src: '/art/art13.webp', focus: [0.36, 0.4], at: [0.78, 0.32], zoom: 0.75, strength: 1.25 },
  { src: '/art/art24.webp', focus: [0.33, 0.35], at: [0.78, 0.32], zoom: 0.5, strength: 1.25 },
  { src: '/art/art5.webp', focus: [0.5, 0.4], at: [0.5, 0.4], zoom: 1, strength: 1.25 },
  { src: '/art/art6.webp', focus: [0.4, 0.5], at: [0.4, 0.5], zoom: 1 },
  { src: '/art/art19.webp', focus: [0.5, 0.5], at: [0.5, 0.5], zoom: 1 },
  { src: '/art/art18.webp', focus: [0.5, 0.5], at: [0.5, 0.5], zoom: 1 },
]

// One piece each, in the section itself and when the nav previews it.
export const SECTION_ART: Record<string, ArtFrame> = {
  // A small dog behind a ramen counter, by candlelight. art6 with its dark parts let go to
  // black, or this ground would print the whole room as grey. In the open above the word when
  // the nav previews it; on the page the room shows between the tiles.
  about: { src: '/art/art6-night.webp', focus: [0.42, 0.57], at: [0.68, 0.25], zoom: 0.5, tall: { at: [0.5, 0.3], zoom: 0.8 }, strength: 1.5 },
  // The shrine in the woods, from close by. art5 in grey with its light evened out, or this
  // ground would print the shade under the trees as one flat tone.
  projects: { src: '/art/art5-day.webp', focus: [0.52, 0.45], at: [0.6, 0.42], zoom: 0.7, tall: { at: [0.5, 0.42], zoom: 1 }, strength: 0.9 },
  // A white bust on black, like a piece in a dark room.
  gallery: { src: '/art/art7.webp', focus: [0.6, 0.42], at: [0.84, 0.32], zoom: 0.72 },
  // Company round a campfire, in ink on paper. For the nav alone: the page has a camp of its own.
  contact: { src: '/art/art16.webp', focus: [0.5, 0.45], at: [0.5, 0.45], zoom: 1, strength: 1 },
}
// The same turned over, for when the nav previews it from a dark section: that prints
// highlights, and paper would come out as a grey sheet.
export const CONTACT_ON_DARK: ArtFrame = { ...SECTION_ART.contact, src: '/art/art16-night.webp', strength: 0.6 }
