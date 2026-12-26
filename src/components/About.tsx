/**
 * About.tsx — About Section
 *
 * A scroll-driven section, 412vh tall (580vh on phones, to pan the tiles). The Hero hands off through an ink flood,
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
 * Leave (the last screen, from ABOUT_END in projects/arrival.ts):
 *   While Projects comes up from below, the page stays where it is and its
 *   tiles break into dots, which stream down and become the lines of the list
 *   (projects/Handoff.tsx). The ground turns to bone from the bottom up.
 */
import { useRef, useEffect, useState, useCallback } from 'react'
import { animate, motion, useMotionValue, useMotionValueEvent, useTransform, useReducedMotion } from 'framer-motion'
import { useLenisContext } from '../context/LenisContext'
import useMediaQuery, { PHONE, UPRIGHT } from '../hooks/useMediaQuery'
import {
  GRID_IMAGES, GRID_COLS, GRID_PROFILE_INDEX,
  GRID_IMAGES_MOBILE, GRID_COLS_MOBILE, GRID_PROFILE_INDEX_MOBILE,
} from '../data/aboutData'
import ArtWall from './about/ArtWall'
import GridMontage from './about/GridMontage'
import AboutBento from './about/AboutBento'
import { BUILD, DOGS_OUT, PHOTO_FOCUS } from './about/wallLayout'
import Handoff from './projects/Handoff'
import { ALL_BROKEN, CATCH, UNIT, aboutEnd, aboutScreens } from './projects/arrival'
import useCatch from '../hooks/useCatch'
import useRestSnap, { type Rest } from '../hooks/useRestSnap'

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))


// Where the page looks finished, in progress (the Hero's top is one screen
// before 0): the Hero, the art wall, the finished About page, and Projects.
// Back from Projects lands just early enough for the dogs to return.
const restsFor = (end: number, dogsOut: number): Rest[] => [
  { from: -1, to: -1 / UNIT + 0.004, at: -1 / UNIT },
  { from: 0.085, to: 0.15, at: 0.115 },
  { from: BUILD.AT + 0.01, to: end + 0.002, at: 0.45, back: dogsOut - 0.005 },
  { from: end + 1 / UNIT - 0.002, to: 9, at: end + 1 / UNIT },
]
const RESTS = restsFor(aboutEnd(false), DOGS_OUT.DESKTOP)
const RESTS_MOBILE = restsFor(aboutEnd(true), DOGS_OUT.MOBILE)

// ─── Main component ───────────────────────────────────────────────────────────
export default function About() {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const lenisRef = useLenisContext()
  const progress = useMotionValue(0)
  // The same, but running below 0 while the Hero is still scrolling away.
  const raw = useMotionValue(-1)
  const isMobile = useMediaQuery(PHONE)
  const upright = useMediaQuery(UPRIGHT)
  const end = aboutEnd(isMobile)
  const screens = aboutScreens(isMobile)
  // 0..1 as the page turns into Projects.
  const leave = useTransform(raw, (p) => clamp01((p - end) * UNIT))
  const stageVisibility = useTransform(leave, (k) => (k > ALL_BROKEN ? 'hidden' : 'visible'))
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
        // Its own screens, as phones change the window's height while they scroll
        const activeHeight = el.offsetHeight / screens * UNIT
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
  }, [lenisRef, progress, raw, screens])

  const toScroll = useCallback(
    (p: number) => {
      const el = containerRef.current
      return el ? el.offsetTop + p * el.offsetHeight / screens * UNIT : 0
    },
    [screens],
  )
  useRestSnap(isMobile ? RESTS_MOBILE : RESTS, raw, toScroll, !!reduced)
  // Phones have the panning to slow down in.
  useCatch(raw, BUILD.AT, 0.45, toScroll, BUILD.S * 1000, !isMobile)
  useCatch(raw, end + CATCH.AT / UNIT, end + 1 / UNIT, toScroll, CATCH.MS, !isMobile)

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

  const grid = isMobile
    ? { images: GRID_IMAGES_MOBILE, cols: GRID_COLS_MOBILE, profileIndex: GRID_PROFILE_INDEX_MOBILE }
    : { images: GRID_IMAGES, cols: GRID_COLS, profileIndex: GRID_PROFILE_INDEX }

  return (
    <motion.div
      id="about"
      ref={containerRef}
      className="relative"
      style={{ height: `${screens * 100}vh` }}
    >
      {/* One screen longer than the section, so the page holds still while Projects comes up over it */}
      <div className="pointer-events-none absolute inset-x-0 top-0" style={{ height: `${(screens + 1) * 100}vh` }}>
      <motion.div className="pointer-events-auto sticky top-0 overflow-hidden" style={{ height: '100vh', visibility: stageVisibility }}>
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
              leave={leave}
              tileRef={profileTileRef}
              keepPhoto={!isMobile}
              photoFocus={upright ? PHOTO_FOCUS.COLUMN : PHOTO_FOCUS.GRID}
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
          <AboutBento progress={progress} build={build} leave={leave} isMobile={isMobile} profileTileRef={profileTileRef} wallDrawn={drawn} />

        </div>
      </motion.div>
      </div>
      {!reduced && <Handoff leave={leave} isMobile={isMobile} />}
    </motion.div>
  )
}
