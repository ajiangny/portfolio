/**
 * AboutBento.tsx — About Section settled state (8-tile bento, and the dogs)
 *
 * Replaces the old text cascade. After the journey portrait flies in and lands
 * (About.tsx, progress ≈ 0.52), the profile tile crossfades the real photo over
 * the fading overlay (same rect → seamless) and the other seven tiles assemble
 * around it with a staggered scroll-driven spring (opacity + rise + scale).
 *
 * Tiles (reference layout):
 *   contribution bonsai (+ tagline)  ·  profile photo  ·  New York clock over tech stack
 *   about description   ·  status / spotify (stacked)  ·  resume + socials
 *
 * The profile cell forwards `profileTileRef` so About.tsx can measure its rect
 * and aim the flying portrait at it. Tilt + pulse-ring live here now (the
 * overlay is just the flight vehicle).
 */
import {
  useState, useRef, useEffect, useCallback,
  type ReactNode, type RefObject,
} from 'react'
import {
  motion, useTransform, useMotionValueEvent, useReducedMotion,
  type MotionValue,
} from 'framer-motion'
import useMediaQuery from '../../hooks/useMediaQuery'
import { INK_STEPS, INK_TILE, inkStep, warmInk } from './inkMask'
import { BUILD, DOGS_OUT, PHOTO, through } from './wallLayout'
import SpotifyCard from './SpotifyCard'
import StatusTicker from './StatusTicker'
import BonsaiTile from './BonsaiTile'
import ClockTile from './ClockTile'
import BioTile from './BioTile'
import TechTile from './TechTile'
import SocialTile from './SocialTile'
import PhotoDither, { type Wiper } from './PhotoDither'
import ProximityGlow from './ProximityGlow'
import Dogs, { type Cue } from './Dogs'
import { ditherTo } from '../style/ditherMask'
import { broken } from '../projects/arrival'
import { useTransitionContext } from '../../context/TransitionContext'
import { BIO_PARAGRAPHS } from '../../data/aboutData'

// ── Staggered assembly wrapper — transparent grid child, driven by `build` ───
// Each tile soaks in as ink: drops spread through it in dither dots (inkMask.ts)
// with a few loose red and cyan ones running ahead. No mask is left at rest,
// which gives the tiles their glass back.

interface AssembleProps {
  build: MotionValue<number>
  leave: MotionValue<number>
  /** Its turn in the stagger. */
  turn: number
  area: string
  children: ReactNode
}

function Assemble({ build, leave, turn, area, children }: AssembleProps) {
  const reduce = useReducedMotion()
  const start = turn * BUILD.STEP
  // In by the clock, and out again by the scroll as the page turns into Projects
  const t = useTransform([build, leave], ([b, k]: number[]) => Math.min(1 - (1 - through(b, [start, start + BUILD.SPAN])) ** 2, 1 - broken(k, turn)))
  const inkRef = useRef<HTMLDivElement | null>(null)
  const edgeRef = useRef<HTMLDivElement | null>(null)
  const opacity = useTransform(t, (v) => (reduce ? v : v > 0 ? 1 : 0))

  useEffect(() => {
    const ink = inkRef.current
    const edge = edgeRef.current
    if (!ink || !edge || reduce) return
    warmInk()
    // Not the same blots in every tile
    const from = `${turn * 80}px ${turn * 112}px`
    for (const [el, kind] of [[ink, 'mask'], [edge, 'background']] as const) {
      el.style.setProperty(`${kind}-position`, from)
      el.style.setProperty(`${kind}-size`, `${INK_TILE}px ${INK_TILE}px`)
    }
    let was = -1
    const draw = (v: number) => {
      const i = v >= 1 ? INK_STEPS : Math.min(INK_STEPS - 1, Math.floor(v * INK_STEPS))
      if (i === was) return
      was = i
      const between = i < INK_STEPS ? inkStep(i) : undefined
      ink.style.setProperty('mask-image', between?.ink ?? 'none')
      edge.style.setProperty('background-image', between?.edge ?? 'none')
    }
    draw(t.get())
    const off = t.on('change', draw)
    return () => {
      off()
      ink.style.removeProperty('mask-image')
      edge.style.removeProperty('background-image')
    }
  }, [t, turn, reduce])

  return (
    // data-frame: where ArtWall's grains draw this tile's outline, and when they let go
    <motion.div className={`${area} relative`} data-frame={start} style={{ opacity }}>
      <div ref={inkRef} className="ink-in">{children}</div>
      <div ref={edgeRef} className="ink-edge" aria-hidden="true" />
    </motion.div>
  )
}

export interface AboutBentoProps {
  progress: MotionValue<number>
  /** 0..1 as the tiles fill in (BUILD in wallLayout.ts). */
  build: MotionValue<number>
  /** 0..1 as the page turns into Projects (projects/arrival.ts). */
  leave: MotionValue<number>
  isMobile: boolean
  profileTileRef: RefObject<HTMLDivElement | null>
  /** ArtWall is drawing the pictures. */
  wallDrawn: boolean
}

export default function AboutBento({ progress, build, leave, isMobile, profileTileRef, wallDrawn }: AboutBentoProps) {
  // The photo's tile: its ink ground arrives first, then the photo forms on it.
  // ArtWall draws that; the <img> takes over on phones, stays clear on desktop
  // (where ArtWall keeps drawing, so the cursor can bend it), and simply fades
  // in when there is no ArtWall.
  const still = useReducedMotion()
  const dogLayerRef = useRef<HTMLDivElement | null>(null)
  const photoTileOpacity = useTransform(progress, (v) => through(v, PHOTO.TILE))
  const photoOpacity = useTransform(progress, (v) =>
    !wallDrawn ? through(v, PHOTO.FILL) : isMobile && v >= PHOTO.FILL[1] ? 1 : 0)

  // Disable pointer + keyboard on the tiles until they've assembled, so hidden
  // links aren't clickable/focusable during Hero and the portrait flight.
  const [interactive, setInteractive] = useState(false)
  // The bio starts to write itself as its tile dissolves in.
  const [bioActive, setBioActive] = useState(false)
  // Likewise the logos, which form out of dots.
  const [iconsShown, setIconsShown] = useState(false)
  const canUse = () => setInteractive(build.get() > 0.3 && leave.get() < 0.02)
  useMotionValueEvent(leave, 'change', canUse)
  useMotionValueEvent(build, 'change', (b) => {
    canUse()
    if (!bioActive && b > 0.3) setBioActive(true)
    if (!iconsShown && b > 0.6) setIconsShown(true)
  })

  // The photo's tile and its dither break up last.
  useEffect(() => {
    const go = (k: number) => {
      const v = 1 - broken(k, -1)
      if (profileTileRef.current) ditherTo(profileTileRef.current, v, !!still)
      const dither = dogLayerRef.current?.querySelector<HTMLElement>('.photo-dither')
      if (dither && !still) ditherTo(dither, v)
    }
    go(leave.get())
    return leave.on('change', go)
  }, [leave, profileTileRef, still])

  // ── Mobile vertical pan ─────────────────────────────────────────────────────
  // The mobile bento is taller than the viewport; the leftover section scroll
  // pans it up so every tile is reachable. Overflow is measured (recomputed on
  // resize); pan holds at 0 while the tiles fill in, then runs 0 → −overflow.
  const gridRef = useRef<HTMLDivElement | null>(null)
  const overflowRef = useRef(0)
  useEffect(() => {
    if (!isMobile) { overflowRef.current = 0; return }
    const compute = () => {
      const grid = gridRef.current
      if (!grid) return
      const avail = window.innerHeight - 112 // header pill + top/bottom clearance
      overflowRef.current = Math.max(0, grid.scrollHeight - avail)
    }
    compute()
    const raf = requestAnimationFrame(compute)
    const late = setTimeout(compute, 300)
    window.addEventListener('resize', compute)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(late)
      window.removeEventListener('resize', compute)
    }
  }, [isMobile])

  const panY = useTransform(progress, (p) => {
    if (!isMobile) return 0
    const t = Math.max(0, Math.min(1, (p - 0.47) / 0.3))
    return -overflowRef.current * t
  })

  // ── The dogs ────────────────────────────────────────────────────────────────
  // Out of dots once the last tile has filled in, and back to dots before the
  // page lets go or the tiles do. Behind a page transition's ripple they do
  // neither: they are just there, or not.
  const { phase } = useTransitionContext()
  const snug = useMediaQuery('(max-width: 1100px), (max-height: 780px)')
  const wiperRef = useRef<Wiper | null>(null)
  const onBall = useCallback<Wiper['wipe']>((...way) => wiperRef.current?.wipe(...way), [])
  const dogFrames = useCallback(() => [
    ...(gridRef.current?.querySelectorAll<HTMLElement>('[data-frame], .ab-profile') ?? []),
  ], [])
  const glowReady = useCallback(() => build.get() === 1 && leave.get() <= 0, [build, leave])
  const dogCue = useCallback((): Cue => {
    const p = progress.get()
    const b = build.get()
    const past = p > (isMobile ? DOGS_OUT.MOBILE : DOGS_OUT.DESKTOP)
    if (phase !== 'idle') return p >= 1 || b === 0 ? 'hide' : 'wait'
    if (past) return p >= 1 ? 'hide' : 'out'
    if (p < BUILD.AT && b < 1) return b > 0 ? 'out' : 'hide'
    return b === 1 ? 'in' : 'wait'
  }, [progress, build, isMobile, phase])

  return (
    <>
    <div
      className={`pointer-events-none absolute inset-0 flex justify-center ${isMobile ? 'items-start' : 'items-center'}`}
      style={{ paddingTop: isMobile ? 96 : 104, paddingBottom: isMobile ? 16 : 32, zIndex: 4 }}
    >
      <motion.div
        ref={gridRef}
        className="about-bento pointer-events-auto"
        inert={interactive ? undefined : true}
        style={{ y: panY }}
      >

        {/* ── Contribution bonsai + tagline ────────────────────────────────── */}
        <Assemble build={build} leave={leave} turn={0} area="ab-bonsai">
          <BonsaiTile build={build} />
        </Assemble>

        {/* ── Profile photo ────────────────────────────────────────────────── */}
        <motion.div className="ab-profile" ref={profileTileRef} style={{ opacity: photoTileOpacity }}>
          <div className="ab-tile ab-tile-hover relative h-full w-full">
            <motion.img
              src="/art/profile.webp"
              alt="Andrew Jiang"
              className="absolute inset-0 h-full w-full object-cover"
              style={{ objectPosition: 'top center', opacity: photoOpacity }}
            />
          </div>
        </motion.div>

        {/* ── New York clock + calendar ────────────────────────────────────── */}
        <Assemble build={build} leave={leave} turn={1} area="ab-clock">
          <ClockTile />
        </Assemble>

        {/* ── Tech stack ───────────────────────────────────────────────────── */}
        <Assemble build={build} leave={leave} turn={2} area="ab-tech">
          <TechTile shown={iconsShown} />
        </Assemble>

        {/* ── About description ────────────────────────────────────────────── */}
        <Assemble build={build} leave={leave} turn={3} area="ab-about">
          <BioTile paragraphs={BIO_PARAGRAPHS} active={bioActive} />
        </Assemble>

        {/* ── Status (rotating) ────────────────────────────────────────────── */}
        <Assemble build={build} leave={leave} turn={4} area="ab-status">
          <StatusTicker />
        </Assemble>

        {/* ── Spotify (custom player) ──────────────────────────────────────── */}
        <Assemble build={build} leave={leave} turn={5} area="ab-spotify">
          <SpotifyCard />
        </Assemble>

        {/* ── Resume + socials ──────────────────────────────────────────────────────── */}
        <Assemble build={build} leave={leave} turn={6} area="ab-social">
          <SocialTile shown={iconsShown} />
        </Assemble>

      </motion.div>
    </div>

    {/* Over ArtWall (6), which draws the photo: its dither, and the dogs */}
    <div className="dog-layer" style={{ zIndex: 7 }}>
      <motion.div ref={dogLayerRef} className="dog-layer text-cream" style={{ y: panY }}>
        <ProximityGlow within={gridRef} ready={glowReady} />
        <PhotoDither ref={wiperRef} src="/art/profile.webp" progress={progress} tileRef={profileTileRef} />
        <Dogs frames={dogFrames} cue={dogCue} scale={isMobile ? 1.25 : snug ? 1.5 : 2} layerRef={dogLayerRef} onBall={onBall} />
      </motion.div>
    </div>
    </>
  )
}
