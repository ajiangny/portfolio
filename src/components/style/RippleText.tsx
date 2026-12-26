/**
 * RippleText.tsx — small type that only the ripple bends
 *
 * Each letter is moved, tilted and fringed in orange and blue by the ripple going
 * past, in step with the headings the background draws. It is the page's own
 * type throughout, so it stays sharp and the cursor leaves it alone.
 */
import { useEffect, useRef } from 'react'
import { pulseSignal } from '../gradient/pulseSignal'
import { bendLetter } from './bend'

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
      if (!box.width || box.bottom < 0 || box.top > window.innerHeight) { rest(); return }
      const at = letters.map((l) => ({ x: l.offsetLeft, y: l.offsetTop + l.offsetHeight / 2, w: l.offsetWidth }))
      el.dataset.bent = ''
      letters.forEach((l, i) => bendLetter(l, box.left + at[i].x, box.top + at[i].y, at[i].w))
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
