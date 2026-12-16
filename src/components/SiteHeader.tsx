/**
 * SiteHeader.tsx — Global Morphing Navigation Header (frosted glass)
 *
 * One header for the whole site (rendered in App.tsx, fixed, z-200, below the
 * PageTransition curtain). Expanded = AJ monogram (left) + equal links
 * + sound toggle (right). Desktop shows the full bar on Hero; past it the bar
 * collapses to a monogram pill wrapped in a scroll-progress ring, which
 * re-expands after a ~1s hover. A shared-layout pill indicator tracks the
 * hovered/active link. Glass + text colours adapt to the active section's
 * background (logo inverts to black on light sections). Hovering a link
 * previews that section's palette in the fluid gradient (gated to Hero inside
 * FluidGradient). The monogram opens the full-screen StyleMenu everywhere
 * (on mobile it is the only nav).
 */
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import { motion, useReducedMotion, useAnimation, useScroll } from 'framer-motion'
import { useTransitionContext } from '../context/TransitionContext'
import { SECTIONS, NAV_SECTIONS, goToSection } from '../config/sections'
import useMediaQuery from '../hooks/useMediaQuery'
import useActiveSection from '../hooks/useActiveSection'
import { setHoverSection } from './gradient/hoverSignal'
import { SECTION_PALETTES } from './gradient/gradientConfig'
import type { Vec3 } from './gradient/colors'
import { openMenu } from './style/menuSignal'
import SoundIcon from './style/SoundIcon'
import * as sfx from '../style/sfx'
import { isSoundOn, onSoundChange, setSound } from '../style/sfx'

const GUTTER = 40      // px viewport inset at each side when expanded
const MAX_W = 2200     // px expanded pill cap (stays wide on 2560+ monitors)
const BAR_H = 46       // px slab height (collapsed width == height → square)
const LOGO = '/favicon/logo.svg'
const EXPAND_DELAY = 1000 // ms of hovering the collapsed slab before it opens into the full bar

// Perceived luminance of a normalised (0..1) rgb triple. The header sits at the
// top of the viewport, so we read the gradient's TOP base colour (base[0]) for
// the section behind it — that's the real background, which can differ from a
// section's themeRgb (e.g. Contact: cream themeRgb but a near-black gradient).
const lum = ([r, g, b]: Vec3) => 0.299 * r + 0.587 * g + 0.114 * b
const isLightSection = (id: string) => lum((SECTION_PALETTES[id] ?? SECTION_PALETTES.hero).base[0]) > 0.6

export default function SiteHeader() {
  const { navigate } = useTransitionContext()
  const isMobile = useMediaQuery('(max-width: 767px)')
  const reduce = useReducedMotion()
  const { index } = useActiveSection()

  // Expanded pill width tracks the viewport (minus gutters), capped at MAX_W.
  const [expandedW, setExpandedW] = useState(MAX_W)
  useEffect(() => {
    const calc = () => setExpandedW(Math.min(window.innerWidth - GUTTER * 2, MAX_W))
    calc()
    window.addEventListener('resize', calc)
    return () => window.removeEventListener('resize', calc)
  }, [])

  const section = SECTIONS[index] ?? SECTIONS[0]
  const light = isLightSection(section.id)

  // Colour system adapts to the section background; CSS transitions tween it
  // across the seam so there's no hard flip.
  const textColor = light ? 'rgba(20,22,34,0.92)' : 'rgba(255,255,255,0.92)'
  const glassBg = light ? 'rgba(255,255,255,0.55)' : 'rgba(18,22,46,0.40)'
  const glassBorder = light ? 'rgba(20,22,34,0.12)' : 'rgba(255,255,255,0.18)'
  const activeFill = light ? 'rgba(20,22,34,0.92)' : 'rgba(255,255,255,0.95)'
  const activeText = light ? 'rgba(255,255,255,0.98)' : 'rgba(18,22,46,0.95)'

  // Desktop: full bar only while Hero is active; past it, a logo pill that
  // re-expands once hovered for EXPAND_DELAY. Mobile is always the pill;
  // reduced-motion always expanded.
  const [pillHovered, setPillHovered] = useState(false)
  const hoverTimer = useRef<number | undefined>(undefined)
  const onPillEnter = () => {
    window.clearTimeout(hoverTimer.current)
    hoverTimer.current = window.setTimeout(() => setPillHovered(true), EXPAND_DELAY)
  }
  const onPillLeave = () => {
    window.clearTimeout(hoverTimer.current)
    setPillHovered(false)
  }
  useEffect(() => () => window.clearTimeout(hoverTimer.current), [])
  const expanded = reduce ? true : isMobile ? false : index === 0 || pillHovered

  // Whole-page scroll progress drives the ring around the collapsed pill.
  const { scrollYProgress } = useScroll()

  const logoAnim = useAnimation()
  const onLogoHover = async () => {
    if (reduce) return
    await logoAnim.start({ rotate: 360, transition: { duration: 0.5, ease: 'easeInOut' } })
    logoAnim.set({ rotate: 0 })
  }

  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [soundOn, setSoundOn] = useState(isSoundOn)
  useEffect(() => onSoundChange(setSoundOn), [])
  // Bumped on every toggle so SoundIcon replays its punch + burst. Turning
  // sound off plays the falling slash first, as the last sound you hear
  // (turning it on already confirms inside setSound).
  const [burst, setBurst] = useState(0)
  const toggleSound = () => {
    if (soundOn) sfx.close()
    setSound(!soundOn)
    setBurst((n) => n + 1)
  }

  // Hover previews the section palette (FluidGradient gates it to Hero).
  const onEnter = (id: string, navIdx: number) => {
    setHoveredId(id)
    sfx.tick(navIdx)
    setHoverSection(navIdx + 1) // NAV index → SECTIONS index (1..4)
  }
  const onLeave = () => {
    setHoveredId(null)
    setHoverSection(-1)
  }
  useEffect(() => () => setHoverSection(-1), [])

  const go = (id: string, e: ReactMouseEvent) => {
    e.stopPropagation()
    sfx.confirm()
    // Pin the indicator on the clicked link instead of clearing hoveredId —
    // clearing it here would fall back to the (still-old) active section and
    // rubberband the pill back before the transition ever moves it forward.
    setHoveredId(id)
    setHoverSection(-1)
    goToSection(navigate, id)
  }

  // Once the real active section catches up to the clicked target, drop the
  // pin so hover/leave behaves normally again.
  useEffect(() => {
    // Deliberate: unpin exactly once when the scroll catches up to the clicked
    // section; the functional update is a no-op re-render in every other case.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHoveredId((prev) => (prev === section.id ? null : prev))
  }, [section.id])

  // Collapsed = just the monogram square.
  const pillWidth = isMobile ? BAR_H : expanded ? expandedW : BAR_H

  return (
    // Full-width, pointer-events-none strip so the fixed header never blocks
    // clicks across the top of the page; only the pill itself is interactive.
    <div
      style={{
        position: 'fixed',
        top: 18,
        left: 0,
        right: 0,
        zIndex: 200,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
      }}
    >
      <div
        onMouseEnter={onPillEnter}
        onMouseLeave={onPillLeave}
        style={{ position: 'relative', pointerEvents: 'auto' }}
      >
        <motion.div
          animate={{ width: pillWidth }}
          transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 200, damping: 30 }}
          style={{
            position: 'relative',
            height: BAR_H,
            borderRadius: BAR_H / 2,
            background: glassBg,
            border: `1px solid ${glassBorder}`,
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            boxShadow: '0 8px 30px rgba(8,12,40,0.18)',
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            transition: 'background 0.5s ease, border-color 0.5s ease',
          }}
        >
          {/* Monogram — the menu button everywhere: it opens the full-screen
              StyleMenu (the nav's expanded form; Home lives there). */}
          <button
            type="button"
            aria-label="Open menu"
            data-cursor-label="Menu"
            onClick={() => openMenu()}
            style={{
              flex: '0 0 auto',
              width: BAR_H,
              height: BAR_H,
              display: 'grid',
              placeItems: 'center',
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
            }}
          >
            <motion.img
              src={LOGO} alt="" width={24} height={24} draggable={false}
              animate={logoAnim}
              onHoverStart={onLogoHover}
              style={{ filter: light ? 'invert(1)' : 'none', transition: 'filter 0.5s ease' }}
            />
          </button>

          {/* Links — fade in when expanded, clipped by the pill while collapsed */}
          {!isMobile && (
            <motion.ul
              animate={{ opacity: expanded ? 1 : 0 }}
              transition={{ duration: 0.2 }}
              className="font-sans font-bold uppercase"
              style={{
                flex: 1,
                minWidth: 0,
                overflow: 'hidden',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-evenly',
                listStyle: 'none',
                whiteSpace: 'nowrap',
                letterSpacing: '0.16em',
                fontSize: 'var(--text-label)',
                pointerEvents: expanded ? 'auto' : 'none',
              }}
            >
              {NAV_SECTIONS.map((s, i) => {
                // One shared-layout pill slides to the hovered link, resting
                // on the active section when nothing is hovered.
                const targeted = (hoveredId ?? section.id) === s.id
                return (
                  <li key={s.id} style={{ position: 'relative', display: 'flex' }}>
                    {targeted && (
                      <motion.span
                        layoutId="nav-indicator"
                        transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 34 }}
                        style={{
                          position: 'absolute',
                          inset: 0,
                          borderRadius: 999,
                          background: activeFill,
                        }}
                      />
                    )}
                    <button
                      type="button"
                      onClick={(e) => go(s.id, e)}
                      onMouseEnter={() => onEnter(s.id, i)}
                      onMouseLeave={onLeave}
                      style={{
                        position: 'relative',
                        background: 'transparent',
                        color: targeted ? activeText : textColor,
                        border: 'none',
                        cursor: 'pointer',
                        padding: '8px 16px',
                        borderRadius: 999,
                        font: 'inherit',
                        letterSpacing: 'inherit',
                        textTransform: 'inherit',
                        transition: 'color 0.25s ease',
                      }}
                    >
                      {s.label}
                    </button>
                  </li>
                )
              })}
            </motion.ul>
          )}

          {/* Sound toggle — an animated speaker (SoundIcon): waves pulse when on,
              struck through when off, and every click punches + bursts.
              Expanded bar only; the collapsed slab clips it away. Its cursor
              label opens leftward, since the bar's right end is near the
              viewport edge. */}
          {!isMobile && (
          <motion.button
            type="button"
            onClick={toggleSound}
            className="snd-btn"
            data-sfx
            aria-pressed={soundOn}
            aria-label={soundOn ? 'Turn sound off' : 'Turn sound on'}
            data-cursor-label={soundOn ? 'Sound off' : 'Sound on'}
            data-cursor-side="left"
            tabIndex={expanded ? 0 : -1}
            animate={{ opacity: expanded ? 1 : 0 }}
            transition={{ duration: 0.2 }}
            style={{
              flex: '0 0 auto',
              width: BAR_H,
              height: BAR_H,
              pointerEvents: expanded ? 'auto' : 'none',
              display: 'grid',
              placeItems: 'center',
              background: 'transparent',
              border: 'none',
              color: textColor,
              cursor: 'pointer',
              transition: 'color 0.5s ease',
            }}
          >
            <SoundIcon on={soundOn} burst={burst} />
          </motion.button>
          )}
        </motion.div>

        {/* Scroll-progress ring around the collapsed logo pill */}
        <motion.svg
          width={BAR_H}
          height={BAR_H}
          viewBox={`0 0 ${BAR_H} ${BAR_H}`}
          animate={{ opacity: expanded ? 0 : 1 }}
          transition={{ duration: 0.25 }}
          style={{ position: 'absolute', top: 0, left: 0, pointerEvents: 'none', rotate: -90 }}
        >
          <motion.circle
            cx={BAR_H / 2}
            cy={BAR_H / 2}
            r={BAR_H / 2 - 1.5}
            fill="none"
            stroke={textColor}
            strokeWidth={2.5}
            strokeLinecap="round"
            style={{ pathLength: scrollYProgress, transition: 'stroke 0.5s ease' }}
          />
        </motion.svg>
      </div>
    </div>
  )
}
