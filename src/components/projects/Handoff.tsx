/**
 * Handoff.tsx — the dots flying from About's frames to the list's lines
 *
 * A canvas over both sections, there only while one turns into the other
 * (arrival.ts). Frames ([data-frame], .ab-profile) and lines ([data-rule]) are
 * measured as they are each frame, so it holds through resizes and phones' panning.
 */
import { useEffect, useRef, type RefObject } from 'react'
import { frame, cancelFrame, type MotionValue } from 'framer-motion'
import { breakStart, lineSolid, linesFor, rise, MAX_LINES } from './arrival'
import { createFrameDots, type Breaking } from './frameDots'

const DOTS = { DESKTOP: 22000, MOBILE: 7000 } // from all the tiles; the photo adds its own

interface Props {
  /** 0..1 over the transition. */
  leave: MotionValue<number>
  about: RefObject<HTMLElement | null>
  isMobile: boolean
}

export default function Handoff({ leave, about, isMobile }: Props) {
  const ref = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = ref.current
    const root = about.current
    if (!canvas || !root) return
    const dots = createFrameDots(canvas)
    if (!dots) return // the frames just dissolve, and the lines come up by themselves
    const tiles = [...root.querySelectorAll<HTMLElement>('[data-frame]')]
    const photo = root.querySelector<HTMLElement>('.ab-profile')
    let on = false

    const frames = (): Breaking[] => {
      const H = window.innerHeight
      const seen = tiles.map((el, turn) => {
        const r = el.getBoundingClientRect()
        const area = r.bottom > 0 && r.top < H ? r.width * r.height : 0
        return { x: r.left, y: r.top, w: r.width, h: r.height, start: breakStart(turn), dots: area }
      })
      const all = seen.reduce((sum, f) => sum + f.dots, 0) || 1
      const budget = isMobile ? DOTS.MOBILE : DOTS.DESKTOP
      const out: Breaking[] = seen.map((f) => ({ ...f, dots: Math.round((f.dots / all) * budget) })).filter((f) => f.dots > 0)
      const p = photo?.getBoundingClientRect()
      if (p && p.bottom > 0 && p.top < H) out.push({ x: p.left, y: p.top, w: p.width, h: p.height, start: breakStart(-1), dots: 0, photo: true })
      return out
    }

    const render = () => {
      const k = leave.get()
      const now = k > 0 && k < 1
      if (now !== on) {
        on = now
        canvas.style.display = on ? 'block' : 'none'
        const dither = root.querySelector<HTMLCanvasElement>('.photo-dither')
        if (on && dither) dots.photo(dither)
      }
      if (!on) return
      dots.resize(window.innerWidth, window.innerHeight, Math.min(window.devicePixelRatio || 1, 2))
      const rules = [...document.querySelectorAll('#projects [data-rule]')].map((el) => el.getBoundingClientRect())
      const lines = linesFor(rules, k, window.innerHeight)
      const solid = Array.from({ length: MAX_LINES }, (_, n) => lineSolid(k, n))
      dots.draw(frames(), lines, solid, k, rise(k), performance.now() / 1000)
    }
    frame.postRender(render, true)
    return () => { cancelFrame(render); dots.dispose() }
  }, [leave, about, isMobile])

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 h-full w-full" style={{ zIndex: 8, display: 'none' }} />
}
