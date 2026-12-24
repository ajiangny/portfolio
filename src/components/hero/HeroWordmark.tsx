/**
 * HeroWordmark.tsx — "Andrew Jiang" blackletter wordmark (vector) with elastic letters.
 *
 * Outlined blackletter glyphs (wordmarkGlyphs.ts, generated from the display
 * face by scripts/build-wordmark.mjs, so no font dependency at runtime). Each letter is its own <path> that springs away from the
 * cursor — the same mouse-repulsion feel the old text ElasticHeading had, but
 * computed in the SVG's user-space (viewBox 0 0 VB_W VB_H) so the push scales
 * proportionally with the wordmark at any width.
 *
 * On mount (once scrolled into view) the glyphs ink-dissolve in using the
 * shared filter (hooks/useInkFilter.tsx) — same turbulence-displacement +
 * blur settling to 0 as the rest of the site, instead of a one-off entrance.
 *
 * Fill follows `currentColor` (colour driven from CSS); the tight viewBox means
 * width:100% spans edge-to-edge and seats the glyphs flush on the bottom.
 */
import {
  useRef, useLayoutEffect, useEffect,
  type CSSProperties, type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  motion, useMotionValue, useTransform, useSpring, useReducedMotion,
  useMotionTemplate, useInView, animate, type MotionValue,
} from 'framer-motion'
import useInkFilter from '../../hooks/useInkFilter'
import useMediaQuery from '../../hooks/useMediaQuery'
import { LETTERS, VB_W, VB_H } from './wordmarkGlyphs'

const OFF = -99999      // sentinel: cursor not over the wordmark
const RADIUS = 190      // user-space units of influence around each letter
const STRENGTH = 78     // max push, in user-space units
const SPRING = { stiffness: 120, damping: 10, mass: 0.08 }

// Repulsion magnitude along one axis (px component of the unit vector × falloff).
function repel(mx: number, my: number, cx: number, cy: number, axis: 'x' | 'y') {
  if (mx === OFF) return 0
  const dx = mx - cx
  const dy = my - cy
  const dist = Math.hypot(dx, dy)
  if (dist >= RADIUS || dist === 0) return 0
  const falloff = Math.pow(1 - dist / RADIUS, 1.6) * STRENGTH
  return -((axis === 'x' ? dx : dy) / dist) * falloff
}

interface WordmarkLetterProps {
  d: string
  mouseX: MotionValue<number>
  mouseY: MotionValue<number>
}

function ElasticLetter({ d, mouseX, mouseY }: WordmarkLetterProps) {
  const ref = useRef<SVGPathElement | null>(null)
  const cx = useRef(VB_W / 2)
  const cy = useRef(VB_H / 2)

  useLayoutEffect(() => {
    try {
      const b = ref.current?.getBBox?.()
      if (b) { cx.current = b.x + b.width / 2; cy.current = b.y + b.height / 2 }
    } catch { /* getBBox can throw if not yet rendered — keep the fallback centre */ }
  }, [])

  const rawX = useTransform([mouseX, mouseY], ([mx, my]: number[]) => repel(mx, my, cx.current, cy.current, 'x'))
  const rawY = useTransform([mouseX, mouseY], ([mx, my]: number[]) => repel(mx, my, cx.current, cy.current, 'y'))
  const x = useSpring(rawX, SPRING)
  const y = useSpring(rawY, SPRING)

  // Shadow alpha: 0 when cursor is absent or outside radius, peaks at ~0.55 on direct hover.
  const shadowAlpha = useTransform([mouseX, mouseY], ([mx, my]: number[]) => {
    if (mx === OFF) return 0
    const dist = Math.hypot(mx - cx.current, my - cy.current)
    if (dist >= RADIUS) return 0
    return Math.pow(1 - dist / RADIUS, 1.8) * 0.55
  })
  // Chromatic split: a red and a cyan ghost slide out of the glyph as the
  // cursor nears (colours are the --ca-red / --ca-cyan tokens).
  const split = useTransform(shadowAlpha, (a) => a * 14)
  const splitNeg = useTransform(split, (v) => -v)
  const letterFilter = useMotionTemplate`drop-shadow(${split}px 0 0 rgb(var(--ca-red-rgb) / ${shadowAlpha})) drop-shadow(${splitNeg}px 0 0 rgb(var(--ca-cyan-rgb) / ${shadowAlpha}))`

  return <motion.path ref={ref} d={d} style={{ x, y, filter: letterFilter }} />
}

export interface HeroWordmarkProps {
  className?: string
  style?: CSSProperties
  title?: string
}

export default function HeroWordmark({ className, style, title = 'Andrew Jiang' }: HeroWordmarkProps) {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const reduce = useReducedMotion()
  const mouseX = useMotionValue(OFF)
  const mouseY = useMotionValue(OFF)

  // Ink-dissolve entrance, fired once the wordmark scrolls into view.
  // Mobile: no negative margin — the wordmark seats at the very bottom of the
  // viewport (y≈807 of 844), so a -100px inset zone (y<744) can never contain
  // it at scroll 0 and the name stayed invisible until the first scroll.
  const isMobile = useMediaQuery('(max-width: 767px)')
  const inView = useInView(svgRef, { once: true, margin: isMobile ? '0px' : '-100px' })
  const t = useMotionValue(0)
  const { defs: inkDefs, filter: inkFilter } = useInkFilter(t, { maxScale: 50, maxBlur: 10, octaves: 3 })
  useEffect(() => {
    if (!inView) return
    const controls = animate(t, 1, { duration: reduce ? 0.3 : 1.6, ease: [0.215, 0.61, 0.355, 1] })
    return () => controls.stop()
  }, [inView, reduce, t])
  const inkOpacity = useTransform(t, [0, reduce ? 1 : 0.12], [0, 1])

  // Map the cursor into SVG user-space (uniform scale, since preserveAspectRatio meet).
  const onMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current
    if (!svg) return
    const r = svg.getBoundingClientRect()
    const s = r.width / VB_W || 1
    mouseX.set((e.clientX - r.left) / s)
    mouseY.set((e.clientY - r.top) / s)
  }
  const onLeave = () => {
    mouseX.set(OFF)
    mouseY.set(OFF)
  }

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${VB_W} ${VB_H}`}
      role="img"
      aria-label={title}
      fill="currentColor"
      preserveAspectRatio="xMidYMax meet"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      // overflow:visible so letters springing UP past the tight viewBox top
      // aren't clipped (the Hero section's own overflow-hidden still bounds them
      // at the screen edges).
      style={{ overflow: 'visible', ...style }}
      onPointerMove={reduce ? undefined : onMove}
      onPointerLeave={reduce ? undefined : onLeave}
    >
      {inkDefs}

      {/* Transparent hit area so pointermove fires across the whole wordmark
          box (not only over the painted glyphs). */}
      <rect x="0" y="0" width={VB_W} height={VB_H} fill="transparent" />
      <motion.g style={{ opacity: inkOpacity, filter: reduce ? 'none' : inkFilter }}>
        {reduce ? (
          LETTERS.map((d, i) => <path key={i} d={d} />)
        ) : (
          LETTERS.map((d, i) => (
            <ElasticLetter key={i} d={d} mouseX={mouseX} mouseY={mouseY} />
          ))
        )}
      </motion.g>
    </svg>
  )
}