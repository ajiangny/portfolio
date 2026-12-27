/**
 * SiteHeader.tsx — Global navigation, set like a museum wall label
 *
 * One header for the whole site (rendered in App.tsx, fixed, z-200, below the
 * PageTransition curtain). No bar: the AJ monogram sits top-left and a short
 * numbered catalogue of the sections top-right, straight on the page.
 *
 *   • Hero (and reduced motion, desktop): the full list, then Settings.
 *   • Past Hero: the list folds down to the current section's entry, like a
 *     room sign; hovering or focusing it unfolds the rest.
 *   • Settings opens a small ink panel under the list (SettingsPanel).
 *   • Phones: monogram + current entry ("Menu" on Hero), which opens the same
 *     panel holding the sections and the settings.
 *
 * Colour: each entry is ink or bone depending on what is behind it: the canvas
 * brightness (gradient/toneSignal.ts), the Gallery's wall, or a [data-nav-tone]
 * element passing under. So entries turn over one by one as the Hero's ink flood arrives.
 * Hovering a link previews that section's palette in the fluid gradient (gated
 * to Hero inside FluidGradient). The monogram goes Home.
 */
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useTransitionContext } from '../context/TransitionContext'
import { SECTIONS, NAV_SECTIONS, goToSection } from '../config/sections'
import useMediaQuery, { PHONE } from '../hooks/useMediaQuery'
import useKeepPlace from '../hooks/useKeepPlace'
import useActiveSection from '../hooks/useActiveSection'
import { setHoverSection } from './gradient/hoverSignal'
import { SECTION_PALETTES } from './gradient/gradientConfig'
import { campNow, useCampNow } from './contact/campNow'
import { toneSignal } from './gradient/toneSignal'
import GearIcon from './style/GearIcon'
import SettingsPanel from './style/SettingsPanel'
import * as sfx from '../style/sfx'

const LOGO = '/favicon/logo.svg'
const OPEN_DELAY = 120  // ms of hover before the folded label opens
const CLOSE_DELAY = 350 // ms of grace before it folds again
const GUARD = 450       // ms after opening in which clicks are ignored (entries are still sliding)
const SETTLE = 3        // canvas samples (~0.1s apart) that must agree before an entry changes tone
const FOLD = { duration: 0.45, ease: [0.22, 1, 0.36, 1] as const }

type Tone = 'light' | 'dark'

// Before the canvas has answered (or when it is static, under reduced motion):
// the section palette's top colour.
const paletteTone = (id: string): Tone => {
  if (id === 'contact') return campNow().look.light ? 'light' : 'dark'
  const [r, g, b] = (SECTION_PALETTES[id] ?? SECTION_PALETTES.hero).base[0]
  return 0.299 * r + 0.587 * g + 0.114 * b > 0.5 ? 'light' : 'dark'
}

export default function SiteHeader() {
  const { navigate } = useTransitionContext()
  const isMobile = useMediaQuery(PHONE)
  const reduce = useReducedMotion()
  useKeepPlace()
  const { index } = useActiveSection()
  const section = SECTIONS[index] ?? SECTIONS[0]

  const [open, setOpen] = useState(false)
  const headerRef = useRef<HTMLElement | null>(null)
  const [panel, setPanelState] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const openedAt = useRef(-Infinity)
  const setOpenAfter = (next: boolean, ms: number) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      if (next) openedAt.current = performance.now()
      setOpen(next)
    }, ms)
  }
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const expanded = !isMobile && (!!reduce || index === 0 || open || panel)

  // Opening slides the entries out from under the pointer, so a click that
  // lands while they move (or that itself opens the label) only opens it.
  const stillOpening = (clickedAt: number) => {
    if (reduce || isMobile || index === 0 || panel) return false
    if (!open) { setOpenAfter(true, 0); return true }
    return clickedAt - openedAt.current < GUARD
  }

  // ── Ink or bone, per entry ─────────────────────────────────────────────
  useEffect(() => {
    const header = headerRef.current
    if (!header) return
    const parts = () => [...header.querySelectorAll<HTMLElement>('[data-tone]')]
    // Samples in a row that disagree with an entry's current tone.
    const doubts = new Map<HTMLElement, number>()
    const paint = (canvas: number[] | null) => {
      const els = parts()
      const nexts: [HTMLElement, Tone, Tone][] = []
      let onWall = false
      // 0 (dark) … 1 (light) behind each entry.
      const behind = els.map((el, i) => {
        const r = el.getBoundingClientRect()
        const wall = toneSignal.wall?.(r) ?? null // moving pictures: all of what is behind it counts
        const over = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2)
          .map((e) => e.closest<HTMLElement>('[data-nav-tone]')).find(Boolean)
        el.toggleAttribute('data-over', !!over || wall !== null)
        if (wall !== null) { onWall = true; return wall }
        const tone = over?.dataset.navTone ?? (canvas ? null : paletteTone(section.id))
        return tone ? Number(tone === 'light') : canvas![i]
      })
      for (const [i, el] of els.entries()) {
        const was = el.dataset.tone as Tone
        // Two thresholds, so an entry on a mid-grey does not flicker.
        const seen: Tone = behind[i] > (was === 'light' ? 0.42 : 0.5) ? 'light' : 'dark'
        nexts.push([el, was, seen])
      }
      for (const [el, was, seen] of nexts) {
        // A change has to last, so a passing swirl of cursor ink does not
        // blink the entry. (Reduced motion samples only on scroll: no wait.)
        const doubt = seen === was ? 0 : (doubts.get(el) ?? 0) + 1
        const wait = canvas !== null && doubt > 0 && doubt < SETTLE
        if (wait) doubts.set(el, doubt)
        else doubts.delete(el)
        const next = wait ? was : seen
        if (next !== el.dataset.tone) el.dataset.tone = next
      }
      return doubts.size > 0 || onWall // it keeps turning: ask again soon
    }
    if (reduce) {
      const onScroll = () => paint(null)
      onScroll()
      window.addEventListener('scroll', onScroll, { passive: true })
      return () => window.removeEventListener('scroll', onScroll)
    }
    // Without WebGL nobody asks, and the ground is the page's own.
    const alone = setInterval(() => paint(null), 300)
    toneSignal.probe = {
      points: () => parts().map((el) => {
        const r = el.getBoundingClientRect()
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
      }),
      answer: (tones) => { clearInterval(alone); return paint(tones) },
    }
    return () => { clearInterval(alone); toneSignal.probe = null }
  }, [reduce, isMobile, section.id])

  const { light: daylight } = useCampNow().look
  // The page's own ground, which the browser's bars take their colour from.
  useEffect(() => {
    const dark = paletteTone(section.id) === 'dark'
    document.documentElement.toggleAttribute('data-dark', dark)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0E0E10' : '#EEECE7')
  }, [section.id, daylight])

  const [hoveredId, setHoveredId] = useState<string | null>(null)

  // ── The panel (Settings; on phones the sections too) ───────────────────
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const setPanel = (next: boolean) => {
    if (next) sfx.open()
    else sfx.close()
    setPanelState(next)
  }
  useEffect(() => {
    if (!panel) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      sfx.close()
      setPanelState(false)
      triggerRef.current?.focus()
    }
    const onDown = (e: PointerEvent) => {
      if (!headerRef.current?.contains(e.target as Node)) { sfx.close(); setPanelState(false) }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('pointerdown', onDown) }
  }, [panel])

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
    if (stillOpening(e.timeStamp)) return
    sfx.confirm()
    setPanelState(false) // no close sound: the page transition follows
    goToSection(navigate, id, e.nativeEvent)
  }

  const fold = reduce ? { duration: 0 } : FOLD
  // Full strength: the hovered entry, else the current one, else (Hero) all.
  const lit = hoveredId ?? (index === 0 ? null : section.id)

  return (
    // Full-width, pointer-events-none strip so the fixed header never blocks
    // clicks across the top of the page; only the entries are interactive.
    <header ref={headerRef} className="wall-nav" data-sky={section.id === 'contact' && daylight ? '' : undefined} data-lone={isMobile ? '' : undefined} data-fades={isMobile && (section.id === 'about' || section.id === 'projects') ? '' : undefined}>
      <button
        type="button"
        className="wall-nav-logo"
        data-tone="light"
        data-cursor-pill="round"
        aria-label="Home"
        onClick={(e) => { e.stopPropagation(); sfx.confirm(); setPanelState(false); goToSection(navigate, 'hero', e.nativeEvent) }}
      >
        <img src={LOGO} alt="" width={34} height={34} draggable={false} />
      </button>

      {isMobile ? (
        <button
          ref={triggerRef}
          type="button"
          className="wall-nav-link"
          data-tone="light"
          aria-expanded={panel}
          aria-controls="nav-panel"
          aria-label={panel ? 'Close menu' : 'Open menu'}
          onClick={() => setPanel(!panel)}
        >
          {panel ? 'Close' : index === 0 ? 'Menu' : section.label}
        </button>
      ) : (
        <nav
          aria-label="Sections"
          className="wall-nav-list"
          onMouseEnter={() => setOpenAfter(true, OPEN_DELAY)}
          onMouseLeave={() => setOpenAfter(false, CLOSE_DELAY)}
          onFocus={() => setOpenAfter(true, 0)}
          onBlur={() => setOpenAfter(false, CLOSE_DELAY)}
        >
          {/* The cursor pours itself in here, behind the type (Cursor.tsx). */}
          <svg className="wall-nav-goo" width={1} height={1} aria-hidden><path data-cursor-goo="" /></svg>
          <ul>
            {NAV_SECTIONS.map((s, i) => {
              const shown = expanded || s.id === section.id
              return (
                <motion.li
                  key={s.id}
                  initial={false}
                  animate={{ width: shown ? 'auto' : 0, opacity: shown ? 1 : 0 }}
                  transition={fold}
                >
                  <button
                    type="button"
                    className="wall-nav-link"
                    data-tone="light"
                    data-dim={lit === null || lit === s.id ? undefined : ''}
                    aria-current={s.id === section.id ? 'true' : undefined}
                    data-cursor-pill="" // not bare: React would make that "true"
                    onClick={(e) => go(s.id, e)}
                    onMouseEnter={() => onEnter(s.id, i)}
                    onMouseLeave={onLeave}
                  >
                    {s.label}
                  </button>
                </motion.li>
              )
            })}
            <motion.li
              initial={false}
              animate={{ width: expanded ? 'auto' : 0, opacity: expanded ? 1 : 0 }}
              transition={fold}
            >
              <button
                ref={triggerRef}
                type="button"
                className="wall-nav-link wall-nav-settings"
                data-tone="light"
                data-sfx
                aria-label="Settings"
                data-cursor-pill="round"
                aria-expanded={panel}
                aria-controls="nav-panel"
                onClick={(e) => { if (!stillOpening(e.timeStamp)) setPanel(!panel) }}
              >
                <GearIcon />
              </button>
            </motion.li>
          </ul>
        </nav>
      )}

      <AnimatePresence>
        {panel && (
          <motion.div
            id="nav-panel"
            className="wall-nav-panel glass-strong"
            role="group"
            aria-label={isMobile ? 'Menu' : 'Settings'}
            data-lenis-prevent
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={reduce ? { duration: 0 } : { duration: 0.25, ease: FOLD.ease }}
          >
            {isMobile && (
              <nav aria-label="Sections">
                <ul className="wall-nav-index">
                  {NAV_SECTIONS.map((s) => (
                    <li key={s.id}>
                      <button type="button" aria-current={s.id === section.id ? 'true' : undefined} onClick={(e) => go(s.id, e)}>
                        {s.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
            <SettingsPanel />
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  )
}
