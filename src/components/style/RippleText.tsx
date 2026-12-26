/**
 * RippleText.tsx — small type that only the ripple bends
 *
 * Each letter is moved, tilted and fringed red and cyan by the ripple going
 * past, in step with the headings the background draws. It is the page's own
 * type throughout, so it stays sharp and the cursor leaves it alone.
 */
import { useEffect, useRef } from 'react'
import { GRADIENT } from '../gradient/gradientConfig'
import { pulseSignal } from '../gradient/pulseSignal'
import { rippleAt } from '../gradient/ripple'

const FRINGE = 0.45 // of the headings' red and cyan, for type this small
const STILL = 0.05 // px of push that doesn't show

interface Props { children: string; glow?: boolean }

export default function RippleText({ children, glow }: Props) {
  const ref = useRef<HTMLSpanElement | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const letters = [...el.children] as HTMLElement[]
    const rest = () => {
      if (el.dataset.bent === undefined) return
      delete el.dataset.bent
      for (const l of letters) l.style.transform = l.style.textShadow = ''
    }
    const bend = () => {
      const box = el.getBoundingClientRect()
      const w = window.innerWidth
      const h = window.innerHeight
      if (!box.width || box.bottom < 0 || box.top > h) { rest(); return }
      const push = h * GRADIENT.PULSE_PUSH
      const part = h * GRADIENT.PULSE_SPLIT * FRINGE
      const at = letters.map((l) => ({ x: l.offsetLeft, y: l.offsetTop + l.offsetHeight / 2, w: l.offsetWidth }))
      el.dataset.bent = ''
      letters.forEach((l, i) => {
        const { x, y, w: wide } = at[i]
        const a = rippleAt(pulseSignal.now, box.left + x, box.top + y, w, h)
        const b = rippleAt(pulseSignal.now, box.left + x + wide, box.top + y, w, h)
        const mx = (a.x + b.x) / 2
        const my = (a.y + b.y) / 2
        if (Math.hypot(mx, my) * push < STILL) { l.style.transform = l.style.textShadow = ''; return }
        // As wide and as tilted as the wave has it between the letter's two sides.
        const sx = Math.max(0.35, Math.min(1.8, 1 + (b.x - a.x) * push / (wide || 1)))
        const sy = Math.max(-1.2, Math.min(1.2, (b.y - a.y) * push / (wide || 1)))
        l.style.transform = `matrix(${sx.toFixed(3)}, ${sy.toFixed(3)}, 0, 1, ${(mx * push).toFixed(2)}, ${(my * push).toFixed(2)})`
        const ox = mx * part
        const oy = my * part
        l.style.textShadow = `${(-ox).toFixed(2)}px ${(-oy).toFixed(2)}px rgb(255 42 61 / 0.85), ${ox.toFixed(2)}px ${oy.toFixed(2)}px rgb(0 200 240 / 0.85)`
      })
    }
    const hear = (on: boolean) => { if (on) bend(); else rest() }
    pulseSignal.heard.add(hear)
    return () => { pulseSignal.heard.delete(hear); rest() }
  }, [children])

  return (
    <>
      <span className="sr-only select-none">{children}</span>
      <span ref={ref} aria-hidden className="ripple-text" data-glow={glow ? '' : undefined}>
        {[...children].map((c, i) => <span key={i}>{c}</span>)}
      </span>
    </>
  )
}
