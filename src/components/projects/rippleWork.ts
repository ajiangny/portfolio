// rippleWork.ts — the page's ripple, through the list's type and lines
//
// While one passes, the small type is hidden under copies of its letters, each exactly
// where the page has it, and those bend (style/bend.ts). Their colours, the lines, the outlines of the links
// and, with a mouse, the names, which are drawn on canvases of their own, are drawn bent on one
// canvas behind the list. With the last ripple gone all of it is the page's own again.

import { pulseSignal } from '../gradient/pulseSignal'
import { bendLetter, PART, pushAt, SPECTRUM } from '../style/bend'
import { INK } from '../style/dither'
import { drawings } from '../about/ditherLine'

const TYPE = 'h2, header p, .work-filter span, .work-filter sup, .work-name > span, .work-facts > span, .work-role, .work-text, .work-tech li, .work-links a'
const FORMING = '[inert], [data-dither]:not([data-dither="32"])'
const STEP = 6      // px between the points of a line
const STRIP = 6     // px, of a name
const SHEET = [2048, 2048] // px
const FRINGED = 0.3 // px the colours have to part by before they are drawn

/** A letter's place in the sheet of them, in its px, and where that goes from the letter's middle. */
interface Cell { x: number; y: number; w: number; h: number; dx: number; dy: number }
interface Letter { el: HTMLElement; x: number; y: number; w: number; cell: Cell | null }
interface Copy { host: HTMLElement; box: HTMLElement; text: string; letters: Letter[]; marks: SVGElement[] }
type Point = [number, number]

export function rippleWork(section: HTMLElement, canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')
  const tints = new Map<HTMLCanvasElement, { of: number | undefined; inks: HTMLCanvasElement[] }>() // the names in each colour
  // The coloured letters are drawn from pictures of them. As type, the browser would
  // cut every one anew each frame, for no two are bent alike, and that is most of the cost.
  const sheet = document.createElement('canvas').getContext('2d')
  const cells = new Map<string, Cell | null>() // null: no room
  let shelf = { x: 0, y: 0, h: 0 }
  let sharp = 0 // the px ratio they were drawn at
  const cellOf = (c: string, font: string, wide: number): Cell | null => {
    if (!sheet) return null
    const key = `${font} ${wide.toFixed(1)} ${c}`
    const had = cells.get(key)
    if (had !== undefined) return had
    sheet.setTransform(1, 0, 0, 1, 0, 0)
    sheet.font = font
    const m = sheet.measureText(c)
    const [up, down] = [m.fontBoundingBoxAscent, m.fontBoundingBoxDescent]
    const spare = (up + down) * 0.2 // round it, for what leans out
    const w = Math.ceil((wide + 2 * spare) * sharp)
    const h = Math.ceil((up + down + 2 * spare) * sharp)
    if (shelf.x + SPECTRUM.length * w > SHEET[0]) shelf = { x: 0, y: shelf.y + shelf.h, h: 0 }
    const fits = shelf.y + h <= SHEET[1] && SPECTRUM.length * w <= SHEET[0]
    const cell = fits ? { x: shelf.x, y: shelf.y, w, h, dx: -wide / 2 - spare, dy: -(up + down) / 2 - spare } : null
    if (cell) {
      for (const [i, [, color]] of SPECTRUM.entries()) {
        sheet.setTransform(sharp, 0, 0, sharp, cell.x + i * w, cell.y)
        sheet.fillStyle = color
        sheet.fillText(c, spare, spare + up)
      }
      shelf = { x: shelf.x + SPECTRUM.length * w, y: shelf.y, h: Math.max(shelf.h, h) }
    }
    cells.set(key, cell)
    return cell
  }
  const clearSheet = (size: number[]) => {
    if (sheet) [sheet.canvas.width, sheet.canvas.height] = size
    cells.clear()
    shelf = { x: 0, y: 0, h: 0 }
  }
  const copies = new Map<HTMLElement, Copy>()
  const drawn = new Set<HTMLElement>() // hidden, as the canvas has them
  let on = false

  const seen = (b: DOMRect) => b.width > 0 && b.bottom > -80 && b.top < window.innerHeight + 80

  const copy = (host: HTMLElement): Copy => {
    const box = document.createElement('ripple-copy')
    box.setAttribute('aria-hidden', 'true')
    const range = document.createRange()
    const text = host.textContent ?? ''
    const found: { c: string; r: DOMRect }[] = []
    for (const node of host.childNodes) {
      if (!(node instanceof Text)) continue
      for (let i = 0; i < node.length; i++) {
        range.setStart(node, i)
        range.setEnd(node, i + 1)
        const r = range.getBoundingClientRect()
        if (r.width && node.data[i].trim()) found.push({ c: node.data[i], r })
      }
    }
    const css = getComputedStyle(host)
    const font = `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`
    if (css.position === 'static') host.style.position = 'relative'
    host.append(box)
    const o = box.getBoundingClientRect()
    const letters = found.map(({ c, r }) => {
      const el = document.createElement('ripple-letter')
      el.textContent = c
      const [x, y] = [r.left - o.left, r.top - o.top]
      el.style.cssText = `left:${x}px;top:${y}px;line-height:${r.height}px`
      box.append(el)
      return { el, x, y: y + r.height / 2, w: r.width, cell: cellOf(c, font, r.width) }
    })
    host.dataset.bent = ''
    return { host, box, text, letters, marks: [...host.querySelectorAll('svg')] }
  }
  const drop = (c: Copy) => {
    c.box.remove()
    c.host.style.position = ''
    delete c.host.dataset.bent
    for (const m of c.marks) m.style.transform = ''
    copies.delete(c.host)
  }

  /** A line through points, bent, with its colours where they part. */
  const stroke = (points: Point[], width: number, alpha: number) => {
    if (!ctx || points.length < 2) return
    const bent = points.map(([x, y]) => { const p = pushAt(x, y); return { x: x + p.x, y: y + p.y, ox: p.x * PART, oy: p.y * PART } })
    ctx.lineWidth = width
    for (const [side, color] of SPECTRUM) {
      ctx.strokeStyle = color
      ctx.globalAlpha = Math.min(1, alpha * 1.6)
      ctx.beginPath()
      let pen = false
      for (const p of bent) {
        const far = Math.hypot(p.ox, p.oy) > FRINGED
        if (far && pen) ctx.lineTo(p.x + side * p.ox, p.y + side * p.oy)
        else if (far) ctx.moveTo(p.x + side * p.ox, p.y + side * p.oy)
        pen = far
      }
      ctx.stroke()
    }
    ctx.strokeStyle = INK
    ctx.globalAlpha = alpha
    ctx.beginPath()
    for (const p of bent) ctx.lineTo(p.x, p.y)
    ctx.stroke()
  }

  const rule = (el: HTMLElement, b: DOMRect, dpr: number) => {
    const y = Math.round(b.top * dpr) / dpr + 0.5
    const css = getComputedStyle(el)
    const across = (from: number, to: number) => {
      const out: Point[] = []
      for (let x = from; x < to; x += STEP) out.push([x, y])
      out.push([to, y])
      return out
    }
    // Where the cursor melts it, it is open (Cursor.tsx).
    const gap = el.style.getPropertyValue('--gap') || el.style.getPropertyValue('--gap-from')
      ? [parseFloat(css.getPropertyValue('--gap-from')), parseFloat(css.getPropertyValue('--gap-to'))] : null
    const parts = (from: number, to: number): [number, number][] => {
      if (!gap || !(gap[1] > gap[0])) return [[from, to]]
      return ([[from, Math.min(to, b.left + gap[0])], [Math.max(from, b.left + gap[1]), to]] as [number, number][]).filter(([p, q]) => q > p)
    }
    const alpha = Number(css.opacity)
    for (const [p, q] of parts(b.left, b.right)) stroke(across(p, q), 1, 0.28 * alpha)
    // The ink a hovered row's lines soak up.
    const ink = getComputedStyle(el, '::after')
    const full = ink.transform === 'none' ? 1 : new DOMMatrix(ink.transform).a
    if (ink.backgroundColor === getComputedStyle(el, '::before').backgroundColor || full < 0.002) return
    const from = b.left + parseFloat(ink.transformOrigin) * (1 - full)
    for (const [p, q] of parts(from, from + b.width * full)) stroke(across(p, q), 2, alpha)
  }

  const pill = (b: DOMRect) => {
    const r = b.height / 2 - 0.5
    const [l, t, right] = [b.left + 0.5, b.top + 0.5, b.right - 0.5]
    const out: Point[] = []
    for (let x = l + r; x < right - r; x += STEP) out.push([x, t])
    for (let i = 0; i <= 12; i++) out.push([right - r + Math.sin((i / 12) * Math.PI) * r, t + r - Math.cos((i / 12) * Math.PI) * r])
    for (let x = right - r; x > l + r; x -= STEP) out.push([x, b.bottom - 0.5])
    for (let i = 0; i <= 12; i++) out.push([l + r - Math.sin((i / 12) * Math.PI) * r, t + r + Math.cos((i / 12) * Math.PI) * r])
    stroke(out, 1, 0.5)
  }

  const tinted = (from: HTMLCanvasElement) => {
    const of = drawings.get(from)
    const had = tints.get(from)
    if (had?.of === of && had?.inks[0].width === from.width && had.inks[0].height === from.height) return had
    const paint = (color: string, img = document.createElement('canvas')) => {
      img.width = from.width
      img.height = from.height
      const pen = img.getContext('2d')
      if (!pen) return img
      pen.drawImage(from, 0, 0)
      pen.globalCompositeOperation = 'source-in'
      pen.fillStyle = color
      pen.fillRect(0, 0, img.width, img.height)
      return img
    }
    const made = { of, inks: SPECTRUM.map(([, color], i) => paint(color, had?.inks[i])) }
    tints.set(from, made)
    return made
  }

  /** A name, in upright strips of its own canvas where it is bent, and whole where it isn't. */
  const name = (from: HTMLCanvasElement, b: DOMRect, alpha: number, dpr: number) => {
    if (!ctx || !from.width) return
    const k = from.width / b.width
    const strips: { x: number; w: number; p: Point; q: Point; s: Point }[] = []
    for (let x = 0; x < b.width; x += STRIP) {
      const w = Math.min(STRIP, b.width - x)
      const at = (dx: number, dy: number): Point => { const p = pushAt(b.left + x + dx, b.top + dy); return [p.x, p.y] }
      strips.push({ x, w, p: at(0, 0), q: at(w, 0), s: at(0, b.height) })
    }
    const still = ({ p, q, s }: (typeof strips)[number]) => Math.max(Math.hypot(...p), Math.hypot(...q), Math.hypot(...s)) < 0.05
    const draw = (img: HTMLCanvasElement, side: number) => {
      for (let i = 0; i < strips.length; i++) {
        const { x, w, p, q, s } = strips[i]
        if (!side && still(strips[i])) {
          let end = x + w
          while (i + 1 < strips.length && still(strips[i + 1])) { i++; end = strips[i].x + strips[i].w }
          const wide = end - x + Math.min(0.5, b.width - end)
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
          ctx.drawImage(img, x * k, 0, wide * k, from.height, b.left + x, b.top, wide, b.height)
          continue
        }
        const [ox, oy] = [p[0] * PART * side, p[1] * PART * side]
        if (side && Math.hypot(p[0], p[1], s[0], s[1]) * PART < FRINGED) continue
        ctx.setTransform(dpr * (1 + (q[0] - p[0]) / w), dpr * (q[1] - p[1]) / w, dpr * (s[0] - p[0]) / b.height, dpr * (1 + (s[1] - p[1]) / b.height), dpr * (b.left + x + p[0] + ox), dpr * (b.top + p[1] + oy))
        const more = Math.min(0.5, b.width - x - w) // over the next, so that no seam shows
        ctx.drawImage(img, x * k, 0, (w + more) * k, from.height, 0, 0, w + more, b.height)
      }
    }
    ctx.globalAlpha = alpha
    const most = Math.max(...strips.map(({ p, s }) => Math.max(Math.hypot(...p), Math.hypot(...s))))
    if (most < 0.05) { ctx.drawImage(from, b.left, b.top, b.width, b.height); return } // not there yet, or past
    if (most * PART > FRINGED) {
      const { inks } = tinted(from)
      SPECTRUM.forEach(([side], i) => draw(inks[i], side))
    }
    draw(from, 0)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  /** How much a dimmed row's type shows. */
  const seenThrough = (host: HTMLElement) => Number(getComputedStyle(host.closest<HTMLElement>('.work-facts, .work-name') ?? host).opacity)

  const rest = () => {
    if (!on) return
    on = false
    for (const c of [...copies.values()]) drop(c)
    for (const el of drawn) delete el.dataset.bent
    drawn.clear()
    tints.clear()
    clearSheet([1, 1])
    canvas.style.visibility = ''
    canvas.width = canvas.height = 1
  }

  const bend = () => {
    if (!ctx || !seen(section.getBoundingClientRect())) { rest(); return }
    const dpr = Math.min(3, window.devicePixelRatio || 1)
    if (!on || dpr !== sharp) {
      for (const c of [...copies.values()]) drop(c)
      sharp = dpr
      clearSheet(SHEET)
    }
    on = true
    // All that is read of the page first, then all that changes it.
    for (const host of section.querySelectorAll<HTMLElement>(TYPE)) {
      const had = copies.get(host)
      const there = !host.closest(FORMING) && !(host.matches('h2') && getComputedStyle(host).color === 'rgba(0, 0, 0, 0)') && seen(host.getBoundingClientRect()) && !(host.parentElement!.matches('.work-name') && getComputedStyle(host.nextElementSibling!).display !== 'none')
      if (had && (!there || !had.box.isConnected || had.text + had.letters.map((l) => l.el.textContent).join('') !== host.textContent)) drop(had)
      if (there && !copies.has(host)) copies.set(host, copy(host))
    }
    const at = [...copies.values()].map((c) => ({ c, o: c.box.getBoundingClientRect(), marks: c.marks.map((m) => { const r = m.parentElement!.getBoundingClientRect(); return { m, x: r.left + 10, y: r.top + r.height / 2 } }) }))

    const [w, h] = [Math.round(canvas.clientWidth * dpr), Math.round(canvas.clientHeight * dpr)]
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    canvas.style.visibility = 'visible'
    for (const { c, o, marks } of at) {
      const alpha = seenThrough(c.host)
      for (const l of c.letters) {
        const [x, y] = [o.left + l.x, o.top + l.y]
        const bent = bendLetter(l.el, x, y, l.w, false)
        const cell = l.cell
        if (!bent || !cell || !sheet || Math.hypot(bent.x, bent.y) * PART < FRINGED) continue
        ctx.globalAlpha = alpha
        for (const [i, [side]] of SPECTRUM.entries()) {
          // As the letter's own transform, about its middle.
          ctx.setTransform(dpr * bent.sx, dpr * bent.sy, 0, dpr, dpr * (x + l.w / 2 + bent.x * (1 + side * PART)), dpr * (y + bent.y * (1 + side * PART)))
          ctx.drawImage(sheet.canvas, cell.x + i * cell.w, cell.y, cell.w, cell.h, cell.dx, cell.dy, cell.w / dpr, cell.h / dpr)
        }
      }
      for (const { m, x, y } of marks) bendLetter(m, x, y, 18, false)
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const has = new Set<HTMLElement>()
    for (const el of section.querySelectorAll<HTMLElement>('[data-rule]')) {
      const b = el.getBoundingClientRect()
      if (!seen(b)) continue
      rule(el, b, dpr)
      has.add(el)
    }
    for (const c of copies.keys()) if (c.matches('.work-links a')) pill(c.getBoundingClientRect())
    for (const el of section.querySelectorAll<HTMLElement>('.work-name')) {
      const from = el.querySelector('canvas')!
      const r = from.getBoundingClientRect()
      const snap = (v: number) => Math.round(v * dpr) / dpr // as the browser puts it
      const b = new DOMRect(snap(r.left), snap(r.top), snap(r.right) - snap(r.left), snap(r.bottom) - snap(r.top))
      if (!seen(b) || el.closest(FORMING) || getComputedStyle(from).display === 'none') continue
      name(from, b, Number(getComputedStyle(el).opacity), dpr)
      has.add(el)
    }
    for (const el of drawn) if (!has.has(el)) { delete el.dataset.bent; drawn.delete(el) }
    for (const el of has) { el.dataset.bent = ''; drawn.add(el) }
    ctx.globalAlpha = 1
  }

  const hear = (going: boolean) => { if (going) bend(); else rest() }
  pulseSignal.heard.add(hear)
  return () => { pulseSignal.heard.delete(hear); rest() }
}
