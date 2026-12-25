/**
 * LoadingScreen.tsx — Entry Loading Veil
 *
 * A fixed full-viewport cover that hides the page while the WebGL gradient
 * prewarms and fonts finish loading. The monogram gathers out of dither grains
 * (logoGrains.ts): most of the way while the site loads, the rest once it is
 * ready. Then the whole cover fades into the page, which cannot be scrolled
 * until it is gone (lockScroll).
 *
 * Reduced motion: a still logo and a shorter fade.
 */
import { useEffect, useLayoutEffect, useState, useRef } from 'react'
import { motion, useMotionValue, animate, useReducedMotion } from 'framer-motion'
import { createLogoGrains, type LogoGrains } from './logoGrains'
import { getSectionColor } from '../config/sections'
import * as sfx from '../style/sfx'

const LOGO = '/favicon/logo.svg'
const LOGO_PX = 132
const COLOR = getSectionColor('hero')

const GATHER_S = 1.0   // for the logo to gather, if nothing holds it up
const WAIT_AT = 0.72   // how formed it gets before the site is ready
const HOLD_MS = 150    // the finished logo, before the fade
const STILL_MS = 500   // reduced motion: minimum display time
const FADE_S = 0.6     // the cover fading into the page
const LOGO_FADE_S = 0.3 // the logo goes first, so it never overlaps the title

const SCROLL_KEYS = new Set([' ', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', 'Tab'])

/** Hold the page still: no wheel, swipe or keys (Tab too: focus scrolls).
 *  Not Lenis's own stop(): this effect runs before Lenis exists, and the
 *  gallery starts it again when it mounts. Caught on the way down, so Lenis
 *  never hears of it. */
function lockScroll() {
  const block = (e: Event) => {
    if (e.cancelable) e.preventDefault()
    e.stopImmediatePropagation()
  }
  const key = (e: KeyboardEvent) => {
    if (SCROLL_KEYS.has(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) block(e)
  }
  const how = { capture: true, passive: false }
  window.addEventListener('wheel', block, how)
  window.addEventListener('touchmove', block, how)
  window.addEventListener('keydown', key, how)
  document.documentElement.classList.add('scroll-locked')
  return () => {
    window.removeEventListener('wheel', block, how)
    window.removeEventListener('touchmove', block, how)
    window.removeEventListener('keydown', key, how)
    document.documentElement.classList.remove('scroll-locked')
  }
}

export default function LoadingScreen({ ready }: { ready: boolean }) {
  const reduceMotion = useReducedMotion()
  const [formed, setFormed] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const readyRef = useRef(ready)
  useEffect(() => { readyRef.current = ready }, [ready])

  const grainsRef = useRef<HTMLCanvasElement | null>(null)
  const logoRef = useRef<HTMLImageElement | null>(null)
  const opacity = useMotionValue(1)
  const logoOpacity = useMotionValue(1)

  useLayoutEffect(() => {
    if (!dismissed) return lockScroll()
  }, [dismissed])

  // ---- The logo gathers ----
  useEffect(() => {
    let raf = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false
    const run = (made: LogoGrains | null) => {
      if (stopped) return
      if (!made) { // reduced motion, or the logo could not be read
        if (logoRef.current) logoRef.current.style.opacity = '1'
        timer = setTimeout(() => setFormed(true), STILL_MS)
        return
      }
      let form = 0
      let last = performance.now()
      const frame = (now: number) => {
        // Short steps, so a busy main thread delays the logo instead of skipping it.
        const dt = Math.min(now - last, 34) / 1000
        last = now
        // Until the site is ready, slow down towards WAIT_AT and never quite stop.
        const pace = readyRef.current ? 1 : Math.max(0, 1 - form / WAIT_AT)
        form = Math.min(1, form + (dt / GATHER_S) * pace)
        made.draw(form)
        // The clean outline settles over the grains at the very end.
        if (logoRef.current) logoRef.current.style.opacity = String(Math.max(0, (form - 0.94) / 0.06))
        if (form < 1) raf = requestAnimationFrame(frame)
        else timer = setTimeout(() => setFormed(true), HOLD_MS)
      }
      raf = requestAnimationFrame(frame)
    }
    if (reduceMotion || !grainsRef.current) run(null)
    else void createLogoGrains(grainsRef.current, LOGO, LOGO_PX).then(run)
    return () => { stopped = true; cancelAnimationFrame(raf); clearTimeout(timer) }
  }, [reduceMotion])

  // ---- It fades into the page ----
  const open = ready && formed
  useEffect(() => {
    if (!open) return
    sfx.wipe() // silent unless this visitor has sound on
    const logo = animate(logoOpacity, 0, { duration: LOGO_FADE_S, ease: 'easeOut' })
    const cover = animate(opacity, 0, {
      duration: reduceMotion ? 0.3 : FADE_S,
      delay: LOGO_FADE_S * 0.7,
      ease: 'easeInOut',
      onComplete: () => setDismissed(true),
    })
    return () => { logo.stop(); cover.stop() }
  }, [open, opacity, logoOpacity, reduceMotion])

  if (dismissed) return null

  return (
    <motion.div
      data-loading
      role="status"
      aria-label="Loading"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000, // under the cursor (Cursor.tsx, z-10050)
        overflow: 'hidden',
        background: COLOR,
        opacity,
      }}
    >
      <motion.div style={{ position: 'absolute', inset: 0, opacity: logoOpacity }}>
        <canvas ref={grainsRef} aria-hidden="true" style={{ position: 'absolute', left: 0, top: 0, imageRendering: 'pixelated' }} />
        <img
          ref={logoRef}
          src={LOGO}
          alt=""
          draggable={false}
          width={LOGO_PX}
          height={LOGO_PX}
          style={{ position: 'absolute', left: '50%', top: '50%', translate: '-50% -50%', filter: 'invert(1)', opacity: 0 }}
        />
      </motion.div>
    </motion.div>
  )
}
