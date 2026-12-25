/**
 * About.tsx — About Section
 *
 * A 580vh scroll-driven section. The Hero hands off through an ink flood,
 * then the journey resolves into a bento grid (AboutBento):
 *
 * Hand-off — Ink flood (Hero scroll):
 *   As the Hero scrolls away, the name melts and ink spreads out from it until
 *   it fills the screen (FluidGradient → COMPOSITE uFlood), just before About
 *   pins. Scroll-driven, so it runs backwards too.
 *
 * Phase 1 — Pictures form (progress -0.105→0.08):
 *   While the ink is still spreading, grains fall out of it and gather into
 *   the profile photo, then the artworks ring by ring (ArtWall). The cursor
 *   drags the finished pictures like wet ink.
 *
 * Phase 2 — Back to grains (progress 0.15→0.35):
 *   The pictures come apart ring by ring and their grains draw the outlines of
 *   the bento tiles, which thin out as each tile assembles (Phase 4); the
 *   flood recedes (0.27→0.39) to the live About gradient.
 *
 * Phase 3 — The photo (progress 0.16→0.39, alongside phase 2):
 *   Just after the outermost pictures it breaks into grains too, which cross
 *   over and re-form it in its bento tile (PHOTO in wallLayout.ts).
 *
 * Phase 4 — Arrival (past progress 0.39):
 *   The other six tiles fill in by themselves, on a clock (BUILD), so there is
 *   a clear moment when About is there. A scroll that stops part-way glides on
 *   to the wall or to the finished page (useRestSnap).
 *
 * Leave (progress 0.8):
 *   No exit effect. The settled bento holds, then the sticky releases and the
 *   whole stack scrolls up flush (Projects sits -2px beneath) as the gradient
 *   crossfades to the next section.
 */
import { useRef, useEffect, useState, useCallback } from 'react'
import { animate, motion, useMotionValue, useMotionValueEvent, useTransform, useReducedMotion } from 'framer-motion'
import { useLenisContext } from '../context/LenisContext'
import useMediaQuery from '../hooks/useMediaQuery'
import {
  GRID_IMAGES, GRID_COLS, GRID_PROFILE_INDEX,
  GRID_IMAGES_MOBILE, GRID_COLS_MOBILE, GRID_PROFILE_INDEX_MOBILE,
} from '../data/aboutData'
import ArtWall from './about/ArtWall'
import GridMontage from './about/GridMontage'
import AboutBento from './about/AboutBento'
import { BUILD } from './about/wallLayout'
import useRestSnap, { type Rest } from '../hooks/useRestSnap'

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

const UNIT_VH = 6 // screens of scroll per unit of progress
const END = 0.8   // progress at which the pinned page lets go

// Where the page looks finished, in progress (the Hero's top is one screen
// before 0): the Hero, the art wall, and the finished About page.
const RESTS: Rest[] = [
  { from: -1, to: -1 / UNIT_VH + 0.004, at: -1 / UNIT_VH },
  { from: 0.085, to: 0.15, at: 0.115 },
  { from: BUILD.AT + 0.01, to: 9, at: 0.45 },
]

// ─── Main component ───────────────────────────────────────────────────────────
export default function About() {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const lenisRef = useLenisContext()
  const progress = useMotionValue(0)
  // The same, but running below 0 while the Hero is still scrolling away.
  const raw = useMotionValue(-1)
  const isMobile = useMediaQuery('(max-width: 767px)')
  const reduced = useReducedMotion()
  const [wallFailed, setWallFailed] = useState(false)
  const onWallUnavailable = useCallback(() => setWallFailed(true), [])
  const drawn = !reduced && !wallFailed

  const profileTileRef = useRef<HTMLDivElement | null>(null)

  // ── Lenis scroll listener ─────────────────────────────────────────────────
  useEffect(() => {
    let unlisten = () => { }
    const t = setTimeout(() => {
      const lenis = lenisRef?.current
      if (!lenis) return
      const calc = (scroll: number) => {
        const el = containerRef.current
        if (!el) return
        const vh = window.innerHeight
        const activeHeight = vh * UNIT_VH
        const p = (scroll - el.offsetTop) / activeHeight
        raw.set(p)
        progress.set(Math.max(0, Math.min(1, p)))
      }
      const onScroll = ({ scroll }: { scroll: number }) => calc(scroll)
      calc(lenis.scroll ?? window.scrollY)
      lenis.on('scroll', onScroll)
      unlisten = () => lenis.off('scroll', onScroll)
    }, 0)
    return () => { clearTimeout(t); unlisten() }
  }, [lenisRef, progress, raw])

  const toScroll = useCallback(
    (p: number) => (containerRef.current?.offsetTop ?? 0) + p * window.innerHeight * UNIT_VH,
    [],
  )
  useRestSnap(RESTS, raw, toScroll, !!reduced)

  // ── The tiles fill in by themselves once the photo has formed ─────────────
  const build = useMotionValue(0)
  const built = useRef(false)
  useMotionValueEvent(progress, 'change', (p) => {
    const on = p >= (built.current ? BUILD.UNDO : BUILD.AT)
    if (on === built.current) return
    built.current = on
    animate(build, on ? 1 : 0, { duration: on ? BUILD.S : BUILD.UNDO_S, ease: 'linear' })
  })

  // ── Panel + grid dissolve windows ─────────────────────────────────────────
  // The white panel INK-DISSOLVES out across 0.30→0.42, matching the cards,
  // which dissolve just before it. It's a full-bleed flat fill, so the ink
  // filter's displacement/blur would have no visible interior detail to chew
  // on — the honest dissolve is a straight fade.
  const panelOpacity = useTransform(progress, (p) => 1 - clamp01((p - 0.30) / 0.12))

  // Leave: no exit effect. The settled bento holds through the tail of the
  // scroll, then the sticky releases and the whole stack scrolls up flush into
  // Projects (which sits -2px beneath) — one continuous handoff.

  const grid = isMobile
    ? { images: GRID_IMAGES_MOBILE, cols: GRID_COLS_MOBILE, profileIndex: GRID_PROFILE_INDEX_MOBILE }
    : { images: GRID_IMAGES, cols: GRID_COLS, profileIndex: GRID_PROFILE_INDEX }

  return (
    <motion.div
      id="about"
      ref={containerRef}
      className="relative"
      style={{ height: `${100 + END * UNIT_VH * 100}vh`, backgroundColor: 'transparent' }}
    >

      <div className="sticky top-0 overflow-hidden" style={{ height: '100vh' }}>
        <div style={{ width: '100%', height: '100%' }}>

          {/* ── Ink ground (reduced motion only) ──────────────────────────────── */}
          {/* Normally the Hero's ink flood in the background shader is the     */}
          {/* ground the wall develops on; with motion off the shader renders   */}
          {/* one static frame, so a flat ink panel stands in for it.           */}
          <motion.div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              backgroundColor: 'var(--color-ink)',
              opacity: reduced ? panelOpacity : 0,
              zIndex: 0,
              pointerEvents: 'none',
            }}
          />

          {/* ── Art wall ────────────────────────────────────────────────────── */}
          {drawn ? (
            <ArtWall
              {...grid}
              raw={raw}
              build={build}
              tileRef={profileTileRef}
              keepPhoto={!isMobile}
              onUnavailable={onWallUnavailable}
            />
          ) : (
            <div
              className="absolute inset-0 flex items-center justify-center"
              style={{ paddingTop: 80, paddingBottom: 16, zIndex: 1 }}
            >
              <GridMontage {...grid} progress={progress} />
            </div>
          )}

          {/* ── Bento grid ──────────────────────────────────────────────────── */}
          <AboutBento progress={progress} build={build} isMobile={isMobile} profileTileRef={profileTileRef} wallDrawn={drawn} />

        </div>
      </div>
    </motion.div>
  )
}
