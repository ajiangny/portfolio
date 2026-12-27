/**
 * StatusTicker.tsx — Rotating Status line (About bento)
 *
 * Cycles through STATUS_ITEMS, each dissolving into the next in the site's
 * dither (ditherLine.ts). Waits while hovered or out of sight; under
 * prefers-reduced-motion the first item is shown statically.
 */
import { useEffect, useRef } from 'react'
import { useReducedMotion } from 'framer-motion'
import { STATUS_ITEMS, TAGLINE } from '../../data/aboutData'
import { createDitherLine } from './ditherLine'

const ROTATE_MS = 4000

/** `greets`: with the tagline over it, as the photo's caption (upright phones). */
export default function StatusTicker({ greets }: { greets: boolean }) {
  const still = !!useReducedMotion()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const pausedRef = useRef(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const line = createDitherLine(canvas)
    let i = 0
    let seen = false
    const show = (at: number, now: boolean) => {
      line.show(STATUS_ITEMS[at].value, now)
      canvas.closest<HTMLElement>('.status')!.dataset.now = STATUS_ITEMS[at].value // for the dogs (dogPlaces.ts)
    }
    show(0, true)
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting })
    io.observe(canvas)
    const id = window.setInterval(() => {
      if (still || pausedRef.current || !seen || document.hidden) return
      i = (i + 1) % STATUS_ITEMS.length
      show(i, false)
    }, ROTATE_MS)
    return () => { window.clearInterval(id); io.disconnect(); line.destroy() }
  }, [still])

  return (
    <div
      className="ab-tile ab-tile-hover status font-sans"
      onPointerEnter={(e) => { pausedRef.current = e.pointerType === 'mouse' }} // a tap would never let go
      onPointerLeave={() => { pausedRef.current = false }}
    >
      {greets && <p className="ab-tagline-text status-greeting" data-glow>{TAGLINE}</p>}
      <p className="status-label">
        STATUS:<span className="sr-only"> {STATUS_ITEMS.map((s) => s.value).join('. ')}.</span>
      </p>
      {/* Out of the flow: a canvas's own width would push its box, which would widen the canvas. */}
      <div className="status-line">
        <canvas ref={canvasRef} data-glow className="absolute inset-0 h-full w-full" aria-hidden="true" />
      </div>
    </div>
  )
}
