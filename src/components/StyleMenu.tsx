/**
 * StyleMenu.tsx — Full-screen "game menu" navigation (frosted glass)
 *
 * The expanded form of the site nav: the header monogram opens it (via
 * menuSignal), as does the M key. The whole screen frosts over (the live
 * fluid background blurs through a translucent navy veil), the sections are
 * listed in big Nevera type, and a soft white glass pill glides to the
 * selected item. One of Andrew's paintings stands on the right and changes
 * with the selection (MENU_FIGURES, full colour, soft shadow).
 *
 * Keyboard-first like a game: arrows move, Enter confirms, Esc backs out.
 * Choosing an item closes the menu and runs the normal goToSection()
 * ink-dissolve transition. The last entry, Settings, swaps the list for the
 * sound options (SettingsPanel) instead.
 *
 * z-index 9000: above the SiteHeader (200), below the PageTransition veil and
 * Cursor (9999) so the dissolve still covers the menu as it leaves.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { useTransitionContext } from '../context/TransitionContext'
import { useLenisContext } from '../context/LenisContext'
import { SECTIONS, goToSection } from '../config/sections'
import { onMenuOpen } from './style/menuSignal'
import SettingsPanel from './style/SettingsPanel'
import Cutout from './style/Cutout'
import { MENU_FIGURES, CUTOUTS, cutoutSrc, cutoutFit } from '../data/cutoutsData'
import useMediaQuery from '../hooks/useMediaQuery'
import * as sfx from '../style/sfx'

const EASE = [0.22, 1, 0.36, 1] as const // soft ease-out (expo-ish)
const GLIDE = { type: 'spring', stiffness: 420, damping: 34 } as const

// The sections, then Settings (opens a sub-screen rather than navigating).
const ITEMS = [...SECTIONS.map((s) => ({ id: s.id, label: s.label })), { id: 'settings', label: 'Settings' }]
const SETTINGS = ITEMS.length - 1

// Selection pill — frosted white glass that glides between items.
function Highlight() {
  return (
    <motion.span
      layoutId="style-menu-highlight"
      transition={GLIDE}
      aria-hidden
      style={{
        position: 'absolute',
        inset: '-0.08em -0.45em',
        zIndex: 0,
        borderRadius: 999,
        background: 'rgba(255,255,255,0.14)',
        border: '1px solid rgba(255,255,255,0.32)',
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.25), 0 10px 30px rgba(8,12,40,0.25)',
      }}
    />
  )
}

// The figure — stands on the right, cropped by the bottom edge. Keyed by
// pose, so a change cross-fades the new painting up into place.
function Figure({ item, isMobile, reduce }: { item: string; isMobile: boolean; reduce: boolean }) {
  const name = MENU_FIGURES[item] ?? 'cape'
  const { size, right } = cutoutFit(name)
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.div
        key={name}
        aria-hidden
        initial={reduce ? { opacity: 0 } : { y: 40, opacity: 0, filter: 'blur(12px)' }}
        animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
        exit={reduce ? { opacity: 0 } : { opacity: 0, filter: 'blur(12px)', transition: { duration: 0.25 } }}
        transition={reduce ? { duration: 0 } : { duration: 0.6, ease: EASE }}
        style={{
          position: 'absolute',
          // The bake pads the figure for its keyline + shadow; sink that
          // padding below the screen edge so the crop reads as deliberate.
          bottom: '-2.5vh',
          right: isMobile ? '-24vw' : `${right}vw`,
          height: `${(isMobile ? 58 : 94) * size}vh`,
          pointerEvents: 'none',
        }}
      >
        {/* On phones the figure sits behind the list, so it steps back. */}
        <Cutout
          name={name}
          style={{ filter: 'drop-shadow(0 24px 48px rgba(8,12,40,0.45))', ...(isMobile ? { opacity: 0.3 } : null) }}
        />
      </motion.div>
    </AnimatePresence>
  )
}

export default function StyleMenu() {
  const { navigate } = useTransitionContext()
  const lenisRef = useLenisContext()
  const reduce = useReducedMotion()
  const isMobile = useMediaQuery('(max-width: 767px)')
  const [open, setOpenState] = useState(false)
  const [view, setView] = useState<'list' | 'settings'>('list')
  // Every open/close goes through here so it carries its slash sound.
  const openRef = useRef(false)
  const setOpen = useCallback((next: boolean) => {
    if (openRef.current !== next) {
      if (next) sfx.open()
      else sfx.close()
    }
    openRef.current = next
    setOpenState(next)
    if (next) setView('list')
  }, [])
  const [active, setActive] = useState(0)

  const select = useCallback((i: number) => {
    const next = (i + ITEMS.length) % ITEMS.length
    if (next === active) return
    setActive(next)
    sfx.tick(next)
  }, [active])

  const confirm = useCallback(
    (i: number) => {
      sfx.confirm()
      if (i === SETTINGS) { setView('settings'); return }
      openRef.current = false
      setOpenState(false) // no close sound: the page transition follows
      goToSection(navigate, SECTIONS[i].id)
    },
    [navigate],
  )

  // Freeze page scroll while the menu owns the screen.
  useEffect(() => {
    const lenis = lenisRef?.current
    if (!lenis) return
    if (open) lenis.stop()
    else lenis.start()
  }, [open, lenisRef])

  // Warm the figure files once the page is idle, so the first open doesn't
  // pop them in.
  useEffect(() => {
    const warm = () => (Object.keys(CUTOUTS) as (keyof typeof CUTOUTS)[]).forEach((n) => { new Image().src = cutoutSrc(n) })
    // Safari has no requestIdleCallback; fall back to a plain delay.
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(warm, { timeout: 4000 })
      return () => window.cancelIdleCallback(id)
    }
    const t = setTimeout(warm, 2500)
    return () => clearTimeout(t)
  }, [])

  // The header monogram (mobile) opens the menu through menuSignal.
  useEffect(() => onMenuOpen(() => setOpen(true)), [setOpen])

  // ── 6. Keyboard-first controls ──
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest('input, textarea, [contenteditable]')
      if (typing) return
      if (!open) {
        if (e.key === 'm' || e.key === 'M') setOpen(true)
        return
      }
      if (view === 'settings') return // SettingsPanel owns the keys (Esc = back)
      if (e.key === 'Escape') setOpen(false)
      else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); select(active + 1) }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); select(active - 1) }
      else if (e.key === 'Enter') { e.preventDefault(); confirm(active) }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, view, active, select, confirm, setOpen])

  return (
    <>

      <AnimatePresence>
        {open && (
          <motion.nav
            key="style-menu"
            aria-label="Site menu"
            // Entrance: the screen frosts over (veil + blur fade in together).
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.35, ease: EASE }}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 9000,
              background: 'linear-gradient(135deg, rgba(14,42,140,0.42), rgba(10,14,36,0.62))',
              backdropFilter: 'blur(28px) saturate(1.3)',
              WebkitBackdropFilter: 'blur(28px) saturate(1.3)',
              overflow: 'hidden',
            }}
          >
            {/* Two soft light blooms give the glass some depth. */}
            <div
              aria-hidden
              style={{
                position: 'absolute',
                inset: 0,
                background:
                  'radial-gradient(60vw 60vh at 15% 20%, rgba(64,172,250,0.22), transparent 70%), radial-gradient(50vw 50vh at 85% 90%, rgba(22,104,222,0.28), transparent 70%)',
                pointerEvents: 'none',
              }}
            />

            {/* Faint title watermark, cropped by the viewport */}
            <motion.div
              aria-hidden
              initial={{ y: -20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 0.8, ease: EASE, delay: 0.1 }}
              className="font-display"
              style={{
                position: 'absolute',
                right: '-2vw',
                top: '-4vw',
                fontSize: 'clamp(5rem, 22vw, 22rem)',
                lineHeight: 0.8,
                color: 'rgba(255,255,255,0.035)',
                userSelect: 'none',
              }}
            >
              MENU
            </motion.div>

            <Figure item={ITEMS[active].id} isMobile={isMobile} reduce={!!reduce} />

            {view === 'settings' && (
              <SettingsPanel onBack={() => { sfx.close(); setView('list') }} />
            )}

            {/* The list */}
            {view === 'list' && <ul
              style={{
                position: 'absolute',
                left: '8vw',
                top: '50%',
                translate: '0 -50%',
                listStyle: 'none',
                margin: 0,
                padding: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                gap: 'clamp(0.3rem, 1.2vh, 0.9rem)',
              }}
            >
              {ITEMS.map((s, i) => {
                const isActive = i === active
                return (
                  <motion.li
                    key={s.id}
                    initial={{ y: 24, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ opacity: 0, transition: { duration: 0.15 } }}
                    transition={{ duration: reduce ? 0 : 0.6, ease: EASE, delay: 0.08 + i * 0.05 }}
                  >
                    <button
                      type="button"
                      onClick={() => confirm(i)}
                      onMouseEnter={() => select(i)}
                      onFocus={() => select(i)}
                      aria-current={isActive ? 'true' : undefined}
                      aria-label={s.label}
                      style={{
                        position: 'relative',
                        display: 'flex',
                        alignItems: 'baseline',
                        gap: '0.5em',
                        background: 'none',
                        border: 'none',
                        padding: '0.08em 0.2em',
                        cursor: 'pointer',
                        fontSize: 'clamp(2.1rem, 6.2vw, 5.6rem)',
                        lineHeight: 1,
                        outline: 'none',
                      }}
                    >
                      {isActive && <Highlight />}
                      <span
                        className="font-mono"
                        style={{
                          position: 'relative',
                          zIndex: 1,
                          fontSize: '0.2em',
                          letterSpacing: '0.12em',
                          color: isActive ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.4)',
                          transition: 'color 0.3s ease',
                        }}
                      >
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <span
                        className="font-display"
                        style={{
                          position: 'relative',
                          zIndex: 1,
                          display: 'inline-block',
                          color: '#fff',
                          opacity: isActive ? 1 : 0.5,
                          transform: isActive ? 'translateX(0.08em)' : 'none',
                          textShadow: isActive ? '0 4px 30px rgba(64,172,250,0.45)' : 'none',
                          transition: 'opacity 0.3s ease, transform 0.4s cubic-bezier(0.22,1,0.36,1), text-shadow 0.3s ease',
                        }}
                      >
                        {s.label.toUpperCase()}
                      </span>
                    </button>
                  </motion.li>
                )
              })}
            </ul>}

            {/* Control hints */}
            <motion.div
              initial={{ y: 16, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 0.6, ease: EASE, delay: 0.3 }}
              className="font-mono uppercase glass-strong"
              style={{
                position: 'absolute',
                right: '4vw',
                bottom: '4vh',
                display: 'flex',
                alignItems: 'center',
                gap: 18,
                padding: '8px 8px 8px 20px',
                borderRadius: 999,
                fontSize: 'var(--text-label)',
                letterSpacing: '0.14em',
                color: 'rgba(255,255,255,0.8)',
              }}
            >
              <span>↑↓ Select</span>
              <span>{view === 'settings' ? '←→ Adjust' : '⏎ Go'}</span>
              <button
                type="button"
                onClick={() => (view === 'settings' ? setView('list') : setOpen(false))}
                className="glass-pill glass-pill--solid font-mono uppercase"
                style={{ padding: '7px 14px', fontSize: 'var(--text-label)' }}
              >
                {view === 'settings' ? 'Esc Back' : 'Esc Close'}
              </button>
            </motion.div>
          </motion.nav>
        )}
      </AnimatePresence>
    </>
  )
}
