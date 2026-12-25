/**
 * TransitionProvider.tsx — Page Transition State Provider
 *
 * When `navigate()` is called:
 *   1. `cover`: PageTransition's ripple spreads from the click, in the next
 *      section's colour
 *   2. Once it reports full cover, an instant Lenis jump to the section
 *   3. `reveal`: a second ripple opens the page from the same point
 * Moving on is driven by the animation finishing, not by timers, so a slow
 * device never shows the jump.
 */
import { useState, useRef, useCallback, type ReactNode } from 'react'
import { useReducedMotion } from 'framer-motion'
import { TransitionContext, COVER_S, REVEAL_S, type TransitionPhase } from './TransitionContext'
import { useLenisContext } from './LenisContext'
import type { NavigateFn } from '../config/sections'
import { pulseSignal } from '../components/gradient/pulseSignal'
import { setHoverSection } from '../components/gradient/hoverSignal'

const SETTLE_MS = 60 // for the page to settle after the jump

export function TransitionProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<TransitionPhase>('idle')
  const [look, setLook] = useState({ color: 'rgb(14, 14, 16)', origin: { x: 0, y: 0 } })
  const lenisRef = useLenisContext()
  const job = useRef<{ jump: () => void; origin: { x: number; y: number } } | null>(null)
  const reduceMotion = useReducedMotion()

  const navigate = useCallback<NavigateFn>((href, options, color, origin) => {
    if (job.current) return
    job.current = {
      origin,
      jump: () => lenisRef?.current?.scrollTo(href, { ...options, immediate: true, duration: 0 }),
    }
    setLook({ color, origin })
    setPhase('cover')
    if (!reduceMotion) pulseSignal.fire?.(origin.x, origin.y, 1, COVER_S * 1.6)
  }, [lenisRef, reduceMotion])

  const onCovered = useCallback(() => {
    if (!job.current) return
    job.current.jump()
    setHoverSection(-1) // the nav's preview has done its work
    const { origin } = job.current
    setTimeout(() => {
      setPhase('reveal')
      if (!reduceMotion) pulseSignal.fire?.(origin.x, origin.y, 1, REVEAL_S * 1.8)
    }, SETTLE_MS)
  }, [reduceMotion])

  const onRevealed = useCallback(() => {
    job.current = null
    setPhase('idle')
  }, [])

  return (
    <TransitionContext.Provider value={{ navigate, phase, ...look, onCovered, onRevealed }}>
      {children}
    </TransitionContext.Provider>
  )
}
