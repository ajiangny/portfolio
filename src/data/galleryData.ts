/**
 * galleryData.ts — Gallery Section Artwork Data
 *
 * Array of artwork objects displayed on the Gallery floating stage.
 * Each has a title, the image in /public/art/ (with a 120px tall copy in
 * /public/art/thumb/) and its natural size in pixels: keep that in step with the
 * file, as prints are shown at their true shape. Phones and the viewer go through
 * them in this order; on the wall, each needs a place in ROWS (gallery/wallGrid.ts).
 */

export interface Artwork {
  id: number
  title: string
  src: string
  w: number
  h: number
}

export const artworks: Artwork[] = [
  { id: 10, title: 'Gold Leaf', src: '/art/art10.webp', w: 640, h: 800 },
  { id: 12, title: 'Wildflower', src: '/art/art12.webp', w: 640, h: 800 },
  { id: 2, title: 'Copper', src: '/art/art2.webp', w: 1200, h: 1600 },
  { id: 18, title: 'Big Shadow', src: '/art/art18.webp', w: 1440, h: 1080 },
  { id: 1, title: 'Half Light', src: '/art/art1.webp', w: 1237, h: 1600 },
  { id: 22, title: 'Top Dog', src: '/art/art22.webp', w: 1600, h: 1600 },
  { id: 13, title: 'The Emerald Keep', src: '/art/art13.webp', w: 1600, h: 670 },
  { id: 15, title: 'Road Trip', src: '/art/art15.webp', w: 600, h: 800 },
  { id: 4, title: 'Letting Go', src: '/art/art4.webp', w: 1280, h: 1600 },
  { id: 9, title: 'Player 067', src: '/art/art9.webp', w: 640, h: 800 },
  { id: 24, title: 'Castle on the Hill', src: '/art/art24.webp', w: 1600, h: 900 },
  { id: 20, title: 'The Wanderer', src: '/art/art20.webp', w: 600, h: 833 },
  { id: 23, title: 'Golden Pepe', src: '/art/art23.webp', w: 1600, h: 1600 },
  { id: 16, title: 'Campfire', src: '/art/art16.webp', w: 800, h: 640 },
  { id: 7, title: 'Cold Marble', src: '/art/art7.webp', w: 1280, h: 1600 },
  { id: 6, title: 'Late Supper', src: '/art/art6.webp', w: 1600, h: 1120 },
  { id: 3, title: 'The Officer', src: '/art/art3.webp', w: 1280, h: 1600 },
  { id: 8, title: 'Night Roses', src: '/art/art8.webp', w: 1280, h: 1600 },
  { id: 5, title: 'Shrine in the Woods', src: '/art/art5.webp', w: 1600, h: 900 },
  { id: 14, title: 'Twenty-Three', src: '/art/art14.webp', w: 640, h: 800 },
  { id: 11, title: 'Cobalt', src: '/art/art11.webp', w: 600, h: 800 },
  { id: 21, title: 'The Ronin', src: '/art/art21.webp', w: 1200, h: 1600 },
  { id: 19, title: 'The Rose Room', src: '/art/art19.webp', w: 1600, h: 844 },
  { id: 17, title: 'Shopping Spree', src: '/art/art17.webp', w: 800, h: 800 },
]
