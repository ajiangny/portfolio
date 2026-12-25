/**
 * useCatch.ts — one swipe can't fly past a page that is just arriving
 *
 * When the scroll comes down past `line` with more momentum than would stop at
 * `rest`, it lands on `rest` and the rest of that swipe is dropped. A pause in
 * the wheel, or `holdMs`, ends it. Other ways of scrolling are left alone.
 */
import { useEffect } from 'react'
import type { MotionValue } from 'framer-motion'
import { useLenisContext } from '../context/LenisContext'

const PAUSE_MS = 120 // between wheel events: a new swipe or notch, not momentum
const LAND_S = 0.7

export default function useCatch(at: MotionValue<number>, line: number, rest: number, toScroll: (p: number) => number, holdMs: number, on: boolean) {
  const lenisRef = useLenisContext()
  useEffect(() => {
    if (!on) return
    let was = at.get()
    let lastWheel = -Infinity
    let until = 0
    const onWheel = (e: WheelEvent) => {
      const now = performance.now()
      if (now - lastWheel > PAUSE_MS || e.deltaY < 0) until = 0
      lastWheel = now
      if (now > until || e.ctrlKey) return
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    const off = at.on('change', (p) => {
      const jumped = Math.abs(toScroll(p) - toScroll(was)) > window.innerHeight * 0.6 // the nav's doing
      const crossed = was < line && p >= line && !jumped
      was = p
      const lenis = lenisRef?.current
      if (!crossed || !lenis || performance.now() - lastWheel > 1000) return
      const y = toScroll(rest)
      if (lenis.targetScroll <= y) return
      until = performance.now() + holdMs
      lenis.scrollTo(y, { duration: LAND_S, easing: (t) => 1 - (1 - t) ** 3 })
    })
    window.addEventListener('wheel', onWheel, { capture: true, passive: false })
    return () => { off(); window.removeEventListener('wheel', onWheel, { capture: true }) }
  }, [at, line, rest, toScroll, holdMs, on, lenisRef])
}
