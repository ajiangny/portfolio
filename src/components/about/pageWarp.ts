// pageWarp.ts — lets the About page itself bend under the cursor
//
// While the cursor's trail is near one, ArtWall's canvas draws a tile's outline
// or something on the page (`data-warp`) in place of the element, which is
// hidden for that moment: a canvas of dither dots ("dots"), another canvas
// ("bend"), or lettering ("type"), which stays where it is and only loosens
// into dither dots. Small text and icons are never touched.
import type { Outline, Picture, Trail, WallScene } from './wallScene'

const REACH = 140 // px from the trail at which its pull has faded to nothing

/** Whether the trail comes within reach of the box; of its edge only, if `edge`. */
function near(r: DOMRect, top: number, trail: Trail, edge: boolean) {
  for (let i = 0; i < trail.count; i++) {
    const x = trail.data[i * 4]
    const y = trail.data[i * 4 + 1] + top
    const dx = Math.max(r.left - x, x - r.right)
    const dy = Math.max(r.top - y, y - r.bottom)
    const away = Math.max(dx, dy)
    if (away < REACH && (!edge || away > -REACH)) return true
  }
  return false
}

const isTile = (el: HTMLElement) => el.classList.contains('ab-tile')
/** The box as the browser paints it, on whole device pixels, so nothing shifts as it is swapped. */
function snapped(r: DOMRect, top: number) {
  const dpr = window.devicePixelRatio || 1
  const px = (v: number) => Math.round(v * dpr) / dpr
  const [x0, y0, x1, y1] = [px(r.left), px(r.top), px(r.right), px(r.bottom)]
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 - top, w: x1 - x0, h: y1 - y0 }
}
/** The element's box, and its letters where they run past it. */
function reachOf(el: HTMLElement, box: DOMRect) {
  if (el instanceof HTMLCanvasElement) return box
  const range = document.createRange()
  range.selectNodeContents(el)
  const t = range.getBoundingClientRect()
  if (!t.width) return box
  const left = Math.min(box.left, t.left)
  const top = Math.min(box.top, t.top)
  return new DOMRect(left, top, Math.max(box.right, t.right) - left, Math.max(box.bottom, t.bottom) - top)
}
const BLEED = 12 // px round an element's box, for letters that reach out of it

const keyOf = (el: HTMLElement, r: DOMRect) => `${el.textContent}|${r.width}|${r.height}|${window.devicePixelRatio}`

/** The element's text as the page sets it, each letter where the page has it.
 *  False if the canvas can't get the same figures; then it's best left alone. */
function setType(el: HTMLElement, box: DOMRect, canvas: HTMLCanvasElement) {
  const dpr = window.devicePixelRatio || 1
  const px = (v: number) => Math.round(v * dpr)
  const left = px(box.left) - BLEED * dpr
  const top = px(box.top) - BLEED * dpr
  canvas.width = px(box.right) - px(box.left) + 2 * BLEED * dpr
  canvas.height = px(box.bottom) - px(box.top) + 2 * BLEED * dpr
  const ctx = canvas.getContext('2d')
  const node = el.firstChild
  if (!ctx || !(node instanceof Text)) return false
  const css = getComputedStyle(el)
  // A canvas only takes tabular figures from its own style, and only while in the page.
  canvas.style.cssText = `position:fixed;visibility:hidden;font-variant-numeric:${css.fontVariantNumeric}`
  document.body.append(canvas)
  ctx.font = `${css.fontStyle} ${css.fontWeight} ${parseFloat(css.fontSize) * dpr}px ${css.fontFamily}`
  ctx.fillStyle = css.color
  const ascent = Math.round(ctx.measureText('A').fontBoundingBoxAscent)
  const range = document.createRange()
  let off = 0
  for (let i = 0; i < node.length; i++) {
    range.setStart(node, i)
    range.setEnd(node, i + 1)
    const r = range.getBoundingClientRect()
    off += r.width * dpr - ctx.measureText(node.data[i]).width
    ctx.fillText(node.data[i], r.left * dpr - left, px(r.top) + ascent - top)
  }
  canvas.remove()
  return css.fontVariantNumeric === 'normal' || Math.abs(off) < box.height * dpr * 0.05
}
const alphaOf = (name: string) => Number(getComputedStyle(document.documentElement).getPropertyValue(name).match(/\/\s*([\d.]+)/)?.[1] ?? 0.16)

export function createPageWarp(root: HTMLElement, scene: WallScene) {
  const tiles = [...root.querySelectorAll<HTMLElement>('.ab-tile')]
  const rest = alphaOf('--panel-line')
  const hover = alphaOf('--panel-line-hover')
  const taken = new Set<HTMLElement>()
  const textures = new Map<HTMLElement, WebGLTexture>()
  const sheets = new Map<HTMLElement, { key: string; canvas: HTMLCanvasElement; ok: boolean }>()

  const take = (el: HTMLElement) => {
    if (taken.has(el)) return
    taken.add(el)
    if (!isTile(el)) { el.style.opacity = '0'; return }
    el.style.transition = 'background 0.35s ease' // the line itself must swap at once, both ways
    el.style.borderColor = 'transparent'
  }
  const give = (el: HTMLElement) => {
    if (!taken.delete(el)) return
    if (!isTile(el)) { el.style.opacity = ''; return }
    el.style.borderColor = ''
    // Once the line is back, it may fade on hover again.
    window.setTimeout(() => { if (!taken.has(el)) el.style.transition = '' }, 60)
  }

  const upload = (el: HTMLElement, canvas: HTMLCanvasElement) => {
    const texture = scene.uploadCanvas(canvas, textures.get(el) ?? null, el.dataset.warp === 'dots')
    if (texture) textures.set(el, texture)
    return texture
  }

  const pictureOf = (el: HTMLElement, r: DOMRect, top: number): Picture | null => {
    let texture: WebGLTexture | null
    let box = snapped(r, top)
    if (el instanceof HTMLCanvasElement) {
      if (!el.width) return null
      texture = upload(el, el)
    } else {
      const sheet = sheets.get(el)
      const key = keyOf(el, r)
      if (sheet?.key !== key) {
        const canvas = sheet?.canvas ?? document.createElement('canvas')
        const ok = setType(el, r, canvas)
        sheets.set(el, { key, canvas, ok })
        if (ok) upload(el, canvas)
      }
      if (!sheets.get(el)?.ok) return null
      texture = textures.get(el) ?? null
      box = { ...box, w: box.w + 2 * BLEED, h: box.h + 2 * BLEED }
    }
    return texture && {
      texture, ratio: box.w / box.h, focus: [0.5, 0.5],
      ...box,
      tiltX: 0, tiltY: 0, opacity: 1, form: 1, fill: 1,
      route: { kind: 'ink' }, shadow: { y: 0, blur: 1, a: 0 },
      onPage: el.dataset.warp === 'dots' ? 'dots' : 'whole',
      loose: el.dataset.warp === 'type' ? Math.min(0.55, Math.max(0.28, r.height / 90)) : 0, // small lettering has to stay readable
    }
  }

  return {
    /** What the canvas has to draw for the page this frame. `top`: the canvas's own. */
    update(trail: Trail, top: number): { pictures: Picture[]; outlines: Outline[] } {
      const pictures: Picture[] = []
      const outlines: Outline[] = []
      if (!trail.count) {
        taken.forEach(give)
        return { pictures, outlines }
      }
      // Measure everything first, then change it.
      const found = [...tiles, ...root.querySelectorAll<HTMLElement>('[data-warp]')]
        .map((el) => ({ el, r: isTile(el) ? el.getBoundingClientRect() : reachOf(el, el.getBoundingClientRect()), hot: el.matches(':hover') }))
      const kept = new Set<HTMLElement>()
      for (const { el, r, hot } of found) {
        const pic = !isTile(el)
        if (!r.width || !near(r, top, trail, !pic)) continue
        if (pic) {
          const p = pictureOf(el, r, top)
          if (!p) continue
          pictures.push(p)
        } else {
          outlines.push({ ...snapped(r, top), alpha: hot && el.classList.contains('ab-tile-hover') ? hover : rest })
        }
        kept.add(el)
        take(el)
      }
      taken.forEach((el) => { if (!kept.has(el)) give(el) })
      return { pictures, outlines }
    },
    dispose() {
      taken.forEach(give)
    },
  }
}
