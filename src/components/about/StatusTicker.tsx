/**
 * StatusTicker.tsx — Rotating Status line (About bento)
 *
 * Cycles through STATUS_ITEMS, each dissolving into the next in the site's
 * dither (ditherLine.ts). Waits while hovered or out of sight; under
 * prefers-reduced-motion the first item is shown statically.
 */
import { useEffect, useRef } from 'react'
import { useReducedMotion } from 'framer-motion'
import { STATUS_ITEMS } from '../../data/aboutData'
import { createDitherLine } from './ditherLine'

const ROTATE_MS = 4000

export default function StatusTicker() {
  const still = !!useReducedMotion()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const pausedRef = useRef(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const line = createDitherLine(canvas)
    let i = 0
    let seen = false
    line.show(STATUS_ITEMS[0].value, true)
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting })
    io.observe(canvas)
    const id = window.setInterval(() => {
      if (still || pausedRef.current || !seen || document.hidden) return
      i = (i + 1) % STATUS_ITEMS.length
      line.show(STATUS_ITEMS[i].value, false)
    }, ROTATE_MS)
    return () => { window.clearInterval(id); io.disconnect(); line.destroy() }
  }, [still])

  return (
    <div
      className="ab-tile ab-tile-hover status font-sans"
      onMouseEnter={() => { pausedRef.current = true }}
      onMouseLeave={() => { pausedRef.current = false }}
    >
      <p className="status-label">
        STATUS:<span className="sr-only"> {STATUS_ITEMS.map((s) => s.value).join('. ')}.</span>
      </p>
      {/* Out of the flow: a canvas's own width would push its box, which would widen the canvas. */}
      <div className="status-line">
        <canvas ref={canvasRef} data-warp="type" className="absolute inset-0 h-full w-full" aria-hidden="true" />
      </div>
    </div>
  )
}
