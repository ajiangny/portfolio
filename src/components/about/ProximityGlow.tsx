/**
 * ProximityGlow.tsx — the page's large lettering glows where the cursor comes near
 *
 * One small canvas travels with the cursor. On it, whatever is marked
 * `data-glow` (text, or a canvas of it) is drawn again as nothing but its own
 * halo, which fades out with the distance from the cursor and ends at the edge
 * of its tile. Pale on About's dark ground, ink on Projects' light one. For a mouse; nothing runs while no lettering is in reach.
 */
import { useEffect, useRef, type RefObject } from 'react'
import { useReducedMotion } from 'framer-motion'

const REACH = 170        // px from the cursor at which it has faded to nothing
// px of blur, strength, colour, px to the side
const HALOS = [[32, 0.95, '238 236 231', 0], [9, 0.8, '238 236 231', 0]] as const
// A dark blur alone reads as a smudge on bone: the site's orange and blue carry the light, and ink fills the letters.
const INK_HALOS = [[11, 0.6, '255 92 38', -8], [11, 0.75, '48 116 255', 8], [1, 0.8, '14 14 16', 0]] as const
const LAG = 0.07         // s it trails the cursor by
const FADE = 0.14        // s to come and go
const PAD = 12           // px round an element's box, for letters that reach out of it
const HIDDEN = '[inert], [data-dither]:not([data-dither="32"]), [data-bent]' // folded away, still forming, or in a ripple
const FAR = 4000         // px off the canvas, where what casts the halo is

interface Sheet { key: string; canvas: HTMLCanvasElement }

/** Text as the page sets it, each letter where the page has it. */
function copyOf(el: HTMLElement, box: DOMRect, dpr: number, had?: Sheet): Sheet {
  const key = `${el.textContent}|${box.width}|${box.height}|${dpr}|${document.fonts.status}`
  if (had?.key === key) return had
  const canvas = had?.canvas ?? document.createElement('canvas')
  canvas.width = Math.ceil((box.width + 2 * PAD) * dpr)
  canvas.height = Math.ceil((box.height + 2 * PAD) * dpr)
  const ctx = canvas.getContext('2d')
  const node = el.firstChild
  const spans = [...el.children] as HTMLElement[] // a letter each (style/RippleText.tsx)
  if (!ctx || !(node instanceof Text || spans.length)) return { key, canvas }
  const css = getComputedStyle(el)
  // A canvas only takes tabular figures from its own style, and only while in the page.
  canvas.style.cssText = `position:fixed;visibility:hidden;font-variant-numeric:${css.fontVariantNumeric}`
  document.body.append(canvas)
  ctx.font = `${css.fontStyle} ${css.fontWeight} ${parseFloat(css.fontSize) * dpr}px ${css.fontFamily}`
  const ascent = ctx.measureText('A').fontBoundingBoxAscent
  const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = ctx.measureText('A')
  for (const l of spans) ctx.fillText(l.textContent ?? '', (l.offsetLeft + PAD) * dpr, (l.offsetTop + l.offsetHeight / 2 + PAD) * dpr + (up - down) / 2)
  const range = document.createRange()
  if (node instanceof Text) for (let i = 0; i < node.length; i++) {
    range.setStart(node, i)
    range.setEnd(node, i + 1)
    const r = range.getBoundingClientRect()
    ctx.fillText(node.data[i], (r.left - box.left + PAD) * dpr, (r.top - box.top + PAD) * dpr + ascent)
  }
  canvas.remove()
  return { key, canvas }
}

interface Props {
  /** Holds the lettering. */
  within: RefObject<HTMLElement | null>
  /** Whether it is all there to be lit. */
  ready: () => boolean
  /** For a light ground: ink, softer. */
  ink?: boolean
}

export default function ProximityGlow({ within, ready, ink = false }: Props) {
  const still = !!useReducedMotion()
  const ref = useRef<HTMLCanvasElement | null>(null)
  const isReady = useRef(ready)
  useEffect(() => { isReady.current = ready })

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const sheets = new Map<HTMLElement, Sheet>()
    const to = { x: 0, y: 0, on: false }
    const at = { x: 0, y: 0, lit: 0 }
    let raf = 0
    let last = 0

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const root = within.current
      const letters = root && isReady.current() ? [...root.querySelectorAll<HTMLElement>('[data-glow]')].filter((el) => !el.closest(HIDDEN)) : []
      const near = letters.map((el) => ({ el, box: el.getBoundingClientRect() })).filter(({ box: b }) => b.width
        && to.x > b.left - REACH && to.x < b.right + REACH && to.y > b.top - REACH && to.y < b.bottom + REACH)
      const lit = to.on && near.length > 0
      if (at.lit < 0.01) { at.x = to.x; at.y = to.y } // out of the dark it starts where the cursor is
      const k = still ? 1 : 1 - Math.exp(-dt / LAG)
      at.x += (to.x - at.x) * k
      at.y += (to.y - at.y) * k
      at.lit += ((lit ? 1 : 0) - at.lit) * (still ? 1 : 1 - Math.exp(-dt / FADE))
      if (!lit && at.lit < 0.01) {
        at.lit = 0
        canvas.style.visibility = 'hidden'
        raf = 0
        return
      }
      raf = requestAnimationFrame(draw)

      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const size = Math.round(REACH * 2 * dpr)
      if (canvas.width !== size) canvas.width = canvas.height = size
      else ctx.clearRect(0, 0, size, size)
      const home = canvas.offsetParent ? canvas.parentElement!.getBoundingClientRect() : { left: 0, top: 0 } // none when fixed
      const left = at.x - REACH
      const top = at.y - REACH
      canvas.style.visibility = 'visible'
      canvas.style.transform = `translate(${left - home.left}px, ${top - home.top}px)`

      for (const { el, box } of near) {
        const own = el instanceof HTMLCanvasElement
        if (own && !el.width) continue
        const pad = own ? 0 : PAD
        let from = own ? el : null
        if (!from) {
          const sheet = copyOf(el, box, dpr, sheets.get(el))
          sheets.set(el, sheet)
          from = sheet.canvas
        }
        const tile = (el.closest('.ab-tile, .work-fold') ?? root!).getBoundingClientRect()
        const seen = ink ? Number(getComputedStyle(el.parentElement!).opacity) : 1 // a dimmed row glows as little
        ctx.save()
        ctx.beginPath()
        ctx.rect((tile.left - left) * dpr, (tile.top - top) * dpr, tile.width * dpr, tile.height * dpr)
        ctx.clip()
        for (const [blur, a, rgb, aside] of ink ? INK_HALOS : HALOS) {
          ctx.shadowOffsetX = FAR + aside * dpr
          ctx.shadowBlur = blur * dpr
          ctx.shadowColor = `rgb(${rgb} / ${a * at.lit * seen})`
          ctx.drawImage(from, (box.left - pad - left) * dpr - FAR, (box.top - pad - top) * dpr, (box.width + 2 * pad) * dpr, (box.height + 2 * pad) * dpr)
        }
        ctx.restore()
      }
      // Only as far as the cursor's own light reaches.
      const fall = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
      for (const s of [0, 0.25, 0.5, 0.75, 1]) fall.addColorStop(s, `rgb(0 0 0 / ${(0.5 + 0.5 * Math.cos(s * Math.PI)).toFixed(3)})`)
      ctx.globalCompositeOperation = 'destination-in'
      ctx.fillStyle = fall
      ctx.fillRect(0, 0, size, size)
      ctx.globalCompositeOperation = 'source-over'
    }
    const wake = () => {
      if (raf) return
      last = performance.now()
      raf = requestAnimationFrame(draw)
    }

    const off = new AbortController()
    const on = { signal: off.signal, passive: true }
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return
      Object.assign(to, { x: e.clientX, y: e.clientY, on: true })
      wake()
    }, on)
    window.addEventListener('scroll', () => { if (to.on) wake() }, on)
    document.documentElement.addEventListener('pointerleave', () => { to.on = false }, on)
    return () => {
      off.abort()
      cancelAnimationFrame(raf)
    }
  }, [within, still, ink])

  return <canvas ref={ref} className="proximity-glow" style={{ width: REACH * 2, height: REACH * 2 }} aria-hidden="true" />
}
