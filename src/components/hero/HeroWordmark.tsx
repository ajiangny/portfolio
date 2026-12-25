/**
 * HeroWordmark.tsx — "Andrew Jiang" blackletter wordmark (vector) with elastic,
 * chromatically split letters.
 *
 * Outlined blackletter glyphs (wordmarkGlyphs.ts, generated from Gutenberg Textura
 * by scripts/build-wordmark.mjs, so no font dependency at runtime). Each letter is its own <path> that springs away from the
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
  useRef, useLayoutEffect, useEffect, useId,
  type CSSProperties, type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  motion, useMotionValue, useTransform, useSpring, useReducedMotion,
  useInView, animate, useScroll, useVelocity, type MotionValue,
} from 'framer-motion'
import useInkFilter from '../../hooks/useInkFilter'
import useMediaQuery from '../../hooks/useMediaQuery'
import { LINE, STACKED, STAGGERED } from './wordmarkGlyphs'

const OFF = -99999      // sentinel: cursor not over the wordmark
const RADIUS = 190      // user-space units of influence around each letter
const STRENGTH = 78     // max push, in user-space units
const SPRING = { stiffness: 120, damping: 10, mass: 0.08 }

// Chromatic aberration on the name itself: a red and a cyan copy of the
// letters slide apart from the ink, always a little (REST), much more as the
// cursor comes near (HOT, falling off over FALL × the wordmark width), and
// vertically with scroll speed. Units are user space (viewBox width 1440).
const SPLIT_REST = 4
const SPLIT_HOT = 18
const SPLIT_FALL = 0.55
const SPLIT_SCROLL = 0.012 // user units per px/s of scroll velocity
const SPLIT_MAX = 40
const SPLIT_SPRING = { stiffness: 160, damping: 18, mass: 0.3 }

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
  const cx = useRef(0)
  const cy = useRef(0)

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

  return <motion.path ref={ref} d={d} style={{ x, y }} />
}

const LAYOUTS = { line: LINE, stacked: STACKED, staggered: STAGGERED }

export interface HeroWordmarkProps {
  className?: string
  style?: CSSProperties
  title?: string
  /** line: one line (Contact). staggered: "Jiang" stepped right under
   *  "Andrew" (Hero). stacked: left-aligned pair (Hero on phones). */
  layout?: keyof typeof LAYOUTS
  /** preserveAspectRatio alignment, e.g. 'xMinYMax meet' to sit left. */
  align?: string
  /** Letters spring away from the cursor. Off for the Hero, where the name
   *  holds still and the background flow morphs it instead. */
  elastic?: boolean
}

export default function HeroWordmark({ className, style, title = 'Andrew Jiang', layout = 'line', align = 'xMidYMax meet', elastic = true }: HeroWordmarkProps) {
  const { w: VB_W, h: VB_H, em, letters: LETTERS } = LAYOUTS[layout]
  const svgRef = useRef<SVGSVGElement | null>(null)
  const reduce = useReducedMotion()
  const mouseX = useMotionValue(OFF)
  const mouseY = useMotionValue(OFF)
  const uid = useId().replace(/:/g, '')
  const lettersId = `wm-letters-${uid}`

  // ── Chromatic split ────────────────────────────────────────────────────
  // Cursor anywhere on the page (not just over the glyphs) steers it: the
  // copies part along the line from the cursor to the wordmark's centre.
  const splitX = useMotionValue(SPLIT_REST)
  const splitY = useMotionValue(0)
  const cursorSplit = useRef({ x: SPLIT_REST, y: 0 })
  const { scrollY } = useScroll()
  const scrollVel = useVelocity(scrollY)
  useEffect(() => {
    if (reduce) return
    const update = () => {
      const v = scrollVel.get() * SPLIT_SCROLL
      const c = cursorSplit.current
      const clamp = (n: number) => Math.max(-SPLIT_MAX, Math.min(SPLIT_MAX, n))
      splitX.set(clamp(c.x))
      splitY.set(clamp(c.y + v))
    }
    const onWinMove = (e: PointerEvent) => {
      const svg = svgRef.current
      if (!svg) return
      const r = svg.getBoundingClientRect()
      const s = r.width / VB_W || 1
      const ux = (e.clientX - r.left) / s
      const uy = (e.clientY - r.top) / s
      const dx = VB_W / 2 - ux
      const dy = VB_H / 2 - uy
      const dist = Math.hypot(dx, dy) || 1
      const amt = SPLIT_REST + SPLIT_HOT * Math.exp(-((dist / (VB_W * SPLIT_FALL)) ** 2))
      cursorSplit.current = { x: (dx / dist) * amt, y: (dy / dist) * amt }
      update()
    }
    window.addEventListener('pointermove', onWinMove, { passive: true })
    const unsub = scrollVel.on('change', update)
    return () => { window.removeEventListener('pointermove', onWinMove); unsub() }
  }, [reduce, scrollVel, splitX, splitY, VB_W, VB_H])
  const sx = useSpring(splitX, SPLIT_SPRING)
  const sy = useSpring(splitY, SPLIT_SPRING)
  const nsx = useTransform(sx, (v) => -v)
  const nsy = useTransform(sy, (v) => -v)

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
      preserveAspectRatio={align}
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
      {/* Fallback split (reduced motion / no WebGL): the ink letters are
          drawn once and two live <use> copies sit under them in red and
          cyan, pushed apart and multiplied. When the shader draws the type
          (html[data-gl-text="on"]) these hide and the DOM letters go
          transparent; the springs still move them and the shader follows. */}
      <motion.g style={{ opacity: inkOpacity, filter: reduce ? 'none' : inkFilter }}>
        <motion.use className="wm-split" href={`#${lettersId}`} style={{ x: nsx, y: nsy, color: 'var(--color-ca-red)', mixBlendMode: 'multiply' }} />
        <motion.use className="wm-split" href={`#${lettersId}`} style={{ x: sx, y: sy, color: 'var(--color-ca-cyan)', mixBlendMode: 'multiply' }} />
        {/* data-gl-text: the background shader traces these paths and draws
            them itself, warped and split by the flow (FluidGradient).
            data-em: type size, so the words it morphs into can match. */}
        <g id={lettersId} data-gl-text="" data-em={em}>
          {reduce || !elastic ? (
            LETTERS.map((d, i) => <path key={i} d={d} />)
          ) : (
            LETTERS.map((d, i) => (
              <ElasticLetter key={i} d={d} mouseX={mouseX} mouseY={mouseY} />
            ))
          )}
        </g>
      </motion.g>
    </svg>
  )
}