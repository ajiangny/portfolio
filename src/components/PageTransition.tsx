/**
 * PageTransition.tsx — Dithered Ripple Page Transition
 *
 * A fixed full-screen veil driven by TransitionContext: a dithered ripple in
 * the next section's colour spreads from the click until it covers the page
 * (`cover`), the scroll jump happens underneath, then a second ripple opens
 * from the same point (`reveal`). Drawing lives in rippleVeil.ts.
 * Reduced motion, or no WebGL → plain opacity fade.
 */
import { useLayoutEffect, useRef, useState } from 'react'
import { motion, useMotionValue, animate, useReducedMotion } from 'framer-motion'
import { useTransitionContext, COVER_S, REVEAL_S } from '../context/TransitionContext'
import { createRippleVeil, type DrawRipple } from './rippleVeil'
import * as sfx from '../style/sfx'

const FADE_S = 0.3

export default function PageTransition() {
  const { phase, color, origin, onCovered, onRevealed } = useTransitionContext()
  const reduceMotion = useReducedMotion()
  const [unsupported, setUnsupported] = useState(false)
  const fade = reduceMotion || unsupported
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const drawRef = useRef<DrawRipple | null>(null)
  const opacity = useMotionValue(0)

  // Layout effect: the reveal's first frame must replace the cover's last one
  // before paint.
  useLayoutEffect(() => {
    if (phase === 'idle') return
    const reveal = phase === 'reveal'
    if (!fade && canvasRef.current && !drawRef.current) {
      drawRef.current = createRippleVeil(canvasRef.current)
      if (!drawRef.current) { setUnsupported(true); return }
    }
    if (!reveal) sfx.wipe()
    const step = (t: number) => {
      if (fade) opacity.set(reveal ? 1 - t : t)
      else drawRef.current?.({ reveal, color, origin }, t)
    }
    step(0)
    const controls = animate(0, 1, {
      duration: fade ? FADE_S : reveal ? REVEAL_S : COVER_S,
      ease: reveal ? [0.3, 0, 0.6, 1] : [0.4, 0, 0.7, 1],
      onUpdate: step,
      onComplete: reveal ? onRevealed : onCovered,
    })
    return () => controls.stop()
  }, [phase, color, origin, fade, opacity, onCovered, onRevealed])

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 overflow-hidden pointer-events-none z-9999"
      style={{ visibility: phase === 'idle' ? 'hidden' : 'visible' }}
    >
      {fade
        ? <motion.div className="absolute inset-0" style={{ backgroundColor: color, opacity }} />
        : <canvas ref={canvasRef} className="absolute bottom-0 left-0" style={{ imageRendering: 'pixelated' }} />}
    </div>
  )
}
