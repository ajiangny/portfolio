/**
 * DitherReveal.tsx — content that fills in through the site's dots
 *
 * A mask of the 8×8 Bayer matrix, one more dot of each cell at a time. Give it
 * `t` to drive it (0 hidden .. 1 whole), or `on`, or neither: then it runs once
 * when it scrolls into view. At rest there is no mask. Reduced motion: a fade.
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { animate, useMotionValue, useReducedMotion, type MotionValue } from 'framer-motion'
import { ditherTo } from './ditherMask'

interface Props {
  t?: MotionValue<number>
  on?: boolean
  /** Seconds, when it isn't driven by `t`. */
  duration?: number
  delay?: number
  className?: string
  style?: CSSProperties
  children: ReactNode
}

export default function DitherReveal({ t, on, duration = 0.7, delay = 0, className, style, children }: Props) {
  const ref = useRef<HTMLDivElement | null>(null)
  const own = useMotionValue(0)
  const fade = !!useReducedMotion()
  const [seen, setSeen] = useState(false)
  const v = t ?? own
  const show = on ?? seen

  useEffect(() => {
    const el = ref.current
    if (!el || t || on !== undefined) return
    const io = new IntersectionObserver(([en]) => { if (en.isIntersecting) { setSeen(true); io.disconnect() } }, { rootMargin: '0px 0px -8% 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [t, on])

  useEffect(() => {
    if (t) return
    const run = animate(own, show ? 1 : 0, { duration: show ? duration : duration * 0.6, delay: show ? delay : 0, ease: 'linear' })
    return () => run.stop()
  }, [t, own, show, duration, delay])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    ditherTo(el, v.get(), fade)
    return v.on('change', (n) => ditherTo(el, n, fade))
  }, [v, fade])

  return <div ref={ref} className={className} style={style}>{children}</div>
}
