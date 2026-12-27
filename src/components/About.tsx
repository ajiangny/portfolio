/**
 * About.tsx — About Section
 *
 * A scroll-driven section, 412vh tall (on phones, as tall as its tiles need). The Hero hands off through an ink flood,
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
import { useRef, useEffect, useLayoutEffect, useMemo, useState, useCallback, type CSSProperties } from 'react'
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
import { BUILD, BUILD_PHONE, DOGS_OUT, PHOTO_FOCUS } from './about/wallLayout'
import Handoff from './projects/Handoff'
import { ABOUT_END, ABOUT_SCREENS, ALL_BROKEN, CATCH, DWELL, HOLD, UNIT, phoneEnd, phoneHeight, phoneStops, progressAt, screensAt } from './projects/arrival'
import { screenHeight } from '../style/screen'
import useCatch from '../hooks/useCatch'
import useRestSnap, { type Rest } from '../hooks/useRestSnap'

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
/** px in one of its screens. */
const screenOf = (el: HTMLElement, phone: boolean) => (phone ? screenHeight() : el.offsetHeight / ABOUT_SCREENS)


// Where the page looks finished, in progress (the Hero's top is one screen
// before 0): the Hero, the art wall, the finished About page, and Projects.
// Back from Projects lands just early enough for the dogs to return.
/** `to`: a scroll that stops past this goes on, or back to it. */
const restsFor = (end: number, at: number, to: number, back: number): Rest[] => [
  { from: -1, to: -1 / UNIT + 0.004, at: -1 / UNIT },
  { from: 0.085, to: 0.15, at: 0.115 },
  { from: BUILD.AT + 0.008, to, at, back },
  { from: end + 1 / UNIT - 0.002, to: 9, at: end + 1 / UNIT },
]
const RESTS = restsFor(ABOUT_END, 0.45, ABOUT_END + 0.002, ABOUT_END - DOGS_OUT - 0.005)

// ─── Main component ───────────────────────────────────────────────────────────
export default function About() {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const lenisRef = useLenisContext()
  const progress = useMotionValue(0)
  // The same, but running below 0 while the Hero is still scrolling away.
  const raw = useMotionValue(-1)
  const isMobile = useMediaQuery(PHONE)
  const upright = useMediaQuery(UPRIGHT)
  // Phones: the tiles hold still for a while and then scroll with the page, so About is as tall as they are.
  const columnRef = useRef<HTMLDivElement | null>(null)
  const [tall, setTall] = useState(() => ({ column: screenHeight() * 2, second: screenHeight(), screen: screenHeight() }))
  useLayoutEffect(() => {
    const column = columnRef.current
    if (!isMobile || !column) return
    const measure = () => setTall((was) => {
      // The second screen's tiles start as far down it as the first's.
      const tiles = column.querySelector<HTMLElement>('.about-bento')
      const tree = tiles?.querySelector<HTMLElement>('.ab-bonsai')
      const second = tiles && tree ? Math.round(tree.getBoundingClientRect().top - tiles.getBoundingClientRect().top) : 0
      const now = { column: column.offsetHeight, second, screen: screenHeight() }
      return was.column === now.column && was.second === now.second && was.screen === now.screen ? was : now
    })
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(column)
    window.addEventListener('resize', measure)
    return () => { ro.disconnect(); window.removeEventListener('resize', measure) }
  }, [isMobile, upright])
  const end = isMobile ? phoneEnd(tall.column, tall.screen) : ABOUT_END
  const rests = useMemo(() => {
    if (!isMobile) return RESTS
    const all = restsFor(end, progressAt(HOLD, true) + 0.0005, end - 0.001, end - 0.005)
    if (!upright) return all
    const { one, two } = phoneStops(tall.column, tall.second, tall.screen)
    const [hero, wall, tiles, projects] = all
    return [hero, wall, { ...tiles, to: one[1] + 0.001, back: one[1] }, { from: two[0] - 0.001, to: tiles.to, at: two[0] + 0.0005, back: tiles.back }, projects]
  }, [isMobile, upright, end, tall])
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
        const p = progressAt((scroll - el.offsetTop) / screenOf(el, isMobile), isMobile)
        raw.set(p)
        progress.set(Math.max(0, isMobile ? p : Math.min(1, p)))
      }
      const onScroll = ({ scroll }: { scroll: number }) => calc(scroll)
      calc(lenis.scroll ?? window.scrollY)
      lenis.on('scroll', onScroll)
      unlisten = () => lenis.off('scroll', onScroll)
    }, 0)
    return () => { clearTimeout(t); unlisten() }
  }, [lenisRef, progress, raw, isMobile])

  const toScroll = useCallback(
    (p: number) => {
      const el = containerRef.current
      return el ? el.offsetTop + screensAt(p, isMobile) * screenOf(el, isMobile) : 0
    },
    [isMobile],
  )
  useRestSnap(rests, raw, toScroll, !!reduced)
  // Phones have the tiles to scroll through.
  useCatch(raw, BUILD.AT, 0.45, toScroll, BUILD.S * 1000, !isMobile)
  useCatch(raw, end + CATCH.AT / UNIT, end + 1 / UNIT, toScroll, CATCH.MS, !isMobile)

  // ── The tiles fill in by themselves once the photo has formed ─────────────
  const build = useMotionValue(0)
  const built = useRef(false)
  useMotionValueEvent(progress, 'change', (p) => {
    const { AT, UNDO, S } = isMobile ? BUILD_PHONE : BUILD
    const on = p >= (built.current ? UNDO : AT)
    if (on === built.current) return
    built.current = on
    animate(build, on ? 1 : 0, { duration: on ? S : BUILD.UNDO_S, ease: 'linear' })
  })

  // Reduced motion: the flat ink under everything, until the page turns into Projects.
  const panelOpacity = useTransform(leave, (k) => 1 - clamp01(k / ALL_BROKEN))

  const grid = isMobile
    ? { images: GRID_IMAGES_MOBILE, cols: GRID_COLS_MOBILE, profileIndex: GRID_PROFILE_INDEX_MOBILE }
    : { images: GRID_IMAGES, cols: GRID_COLS, profileIndex: GRID_PROFILE_INDEX }

  // Normally the Hero's ink flood in the background shader is the ground the wall
  // develops on; with motion off the shader renders one static frame, so a flat ink
  // panel stands in for it.
  const ground = (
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
  )
  const wall = drawn ? (
    <ArtWall
      {...grid}
      tall={upright}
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
      <GridMontage {...grid} tall={upright} progress={progress} />
    </div>
  )
  const bento = (
    <AboutBento
      progress={progress} build={build} leave={leave} end={end} isMobile={isMobile}
      profileTileRef={profileTileRef} columnRef={columnRef} wallDrawn={drawn} visibility={stageVisibility}
    />
  )

  return (
    <motion.div
      id="about"
      ref={containerRef}
      className="relative"
      style={{ height: isMobile ? phoneHeight(tall.column, tall.screen) : `${ABOUT_SCREENS * 100}vh` }}
    >
      {/* One screen longer than the section, so the page holds still while Projects comes up over it */}
      {isMobile ? (
        // Layers over each other: the ground, the tiles, and the wall whose grains land on them.
        // The tiles scroll by themselves in between (.about-run), with no code moving them.
        <div className="about-layers" style={{ '--column': `${tall.column}px`, '--run': `${phoneHeight(tall.column, tall.screen) - DWELL * tall.screen}px`, height: phoneHeight(tall.column, tall.screen) + tall.screen } as CSSProperties}>
          <motion.div className="about-stage" style={{ visibility: stageVisibility, zIndex: 1 }}>{ground}</motion.div>
          <motion.div className="about-stage" style={{ visibility: stageVisibility, zIndex: 3 }}>{wall}</motion.div>
          {bento}
        </div>
      ) : (
        <div className="pointer-events-none absolute inset-x-0 top-0" style={{ height: `${(ABOUT_SCREENS + 1) * 100}vh` }}>
          <motion.div className="pointer-events-auto sticky top-0 overflow-hidden" style={{ height: '100vh', visibility: stageVisibility }}>
            <div style={{ width: '100%', height: '100%' }}>
              {ground}
              {wall}
              {bento}
            </div>
          </motion.div>
        </div>
      )}
      {!reduced && <Handoff leave={leave} isMobile={isMobile} />}
    </motion.div>
  )
}
