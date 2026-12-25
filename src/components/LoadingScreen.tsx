/**
 * LoadingScreen.tsx — Entry Loading Veil
 *
 * A fixed full-viewport cover that hides the page while the WebGL gradient
 * prewarms and fonts finish loading. The monogram gathers out of dither grains
 * (logoGrains.ts): most of the way while the site loads, the rest once it is
 * ready. Then a slow dithered ripple from the centre, the page transition's
 * (rippleVeil.ts), opens the page, its crests carrying the logo's grains outward. Lenis is
 * paused while visible and started on exit.
 *
 * Reduced motion: a still logo and a plain opacity fade (the fade also covers
 * for missing WebGL).
 */
import { useEffect, useLayoutEffect, useState, useRef } from 'react'
import { motion, useMotionValue, animate, useReducedMotion } from 'framer-motion'
import { useLenisContext } from '../context/LenisContext'
import { createRippleVeil, rippleFront } from './rippleVeil'
import { createLogoGrains, type LogoGrains } from './logoGrains'
import { getSectionColor } from '../config/sections'
import { pulseSignal } from './gradient/pulseSignal'
import * as sfx from '../style/sfx'

const LOGO = '/favicon/logo.svg'
const LOGO_PX = 132
const COLOR = getSectionColor('hero')

const GATHER_S = 1.9   // for the logo to gather, if nothing holds it up
const WAIT_AT = 0.72   // how formed it gets before the site is ready
const HOLD_MS = 350    // the finished logo, before the ripple
const STILL_MS = 800   // reduced motion: minimum display time
const OPEN_S = 3       // the ripple
const FADE_S = 0.3

export default function LoadingScreen({ ready }: { ready: boolean }) {
  const reduceMotion = useReducedMotion()
  const lenisRef = useLenisContext()
  const [formed, setFormed] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const readyRef = useRef(ready)
  useEffect(() => { readyRef.current = ready }, [ready])

  const veilRef = useRef<HTMLCanvasElement | null>(null)
  const groundRef = useRef<HTMLDivElement | null>(null)
  const grains = useRef<LogoGrains | null>(null)
  const grainsRef = useRef<HTMLCanvasElement | null>(null)
  const logoRef = useRef<HTMLImageElement | null>(null)
  const opacity = useMotionValue(1)

  // Block scroll while the loader is showing.
  useEffect(() => {
    lenisRef?.current?.stop()
  }, [lenisRef])

  // ---- The logo gathers ----
  useEffect(() => {
    let raf = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false
    const run = (made: LogoGrains | null) => {
      if (stopped) return
      grains.current = made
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

  // ---- The page opens ----
  // Layout effect: the ripple's first frame (solid) replaces the plain ground
  // before paint, so the page never flashes through.
  const open = ready && formed
  useLayoutEffect(() => {
    if (!open) return
    sfx.wipe() // silent unless this visitor has sound on
    const draw = !reduceMotion && veilRef.current ? createRippleVeil(veilRef.current) : null
    const from = { x: window.innerWidth / 2, y: window.innerHeight / 2 }
    const step = (t: number) => {
      if (!draw) { opacity.set(1 - t); return }
      draw({ reveal: true, color: COLOR, origin: from }, t)
      const { front, wave } = rippleFront(from, t)
      if (grains.current) grains.current.ripple(t, front, wave)
      else if (logoRef.current) logoRef.current.style.opacity = String(Math.max(0, 1 - t * 3))
    }
    step(0)
    if (draw) {
      if (groundRef.current) groundRef.current.style.visibility = 'hidden'
      if (grains.current && logoRef.current) logoRef.current.style.opacity = '0' // the grains are the logo now
      pulseSignal.fire?.(from.x, from.y, 1, OPEN_S * 1.4) // the title bends as it is uncovered
    }
    const controls = animate(0, 1, {
      duration: draw ? OPEN_S : FADE_S,
      ease: [0.35, 0, 0.6, 1],
      onUpdate: step,
      onComplete: () => {
        setDismissed(true)
        lenisRef?.current?.start()
      },
    })
    return () => controls.stop()
  }, [open, opacity, reduceMotion, lenisRef])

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
        opacity,
      }}
    >
      {/* Solid ground (the hero's bone) until the ripple canvas takes over. */}
      <div ref={groundRef} style={{ position: 'absolute', inset: 0, background: COLOR }} />
      <canvas ref={veilRef} aria-hidden="true" style={{ position: 'absolute', left: 0, bottom: 0, imageRendering: 'pixelated' }} />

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
  )
}
