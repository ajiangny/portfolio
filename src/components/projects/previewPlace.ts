// previewPlace.ts — where the picture beside the cursor goes

export interface Box { left: number; top: number; right: number; bottom: number }

const GAP = 30        // between the cursor and the picture
const CLEAR = 28      // between the row's name and the picture
const EDGE = 20       // to the sides of the window
const TOP = 76        // to its top, below the nav

/** The picture's size in a window this wide, given its shape (width / height). */
export function previewSize(viewW: number, ratio: number) {
  const w = Math.round(Math.max(300, Math.min(520, viewW * 0.29)))
  return { w, h: Math.round(w / ratio) }
}

/** Centre of the picture: right of the cursor, or left of it when there is no
 *  room; never over the row's name, and always inside the window. */
export function previewPlace(cursor: { x: number; y: number }, name: Box, size: { w: number; h: number }, view: { w: number; h: number }) {
  const max = view.w - EDGE - size.w
  const min = Math.min(max, name.right + CLEAR)
  let left = cursor.x + GAP
  if (left > max) left = cursor.x - GAP - size.w
  left = Math.max(min, Math.min(max, left))
  const top = Math.max(TOP, Math.min(view.h - EDGE - size.h, cursor.y - size.h / 2))
  return { x: left + size.w / 2, y: top + size.h / 2 }
}
