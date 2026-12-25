/**
 * Handoff.tsx — the dots flying from About's frames to the list's lines
 *
 * What DotFlight.tsx needs to know while one turns into the other (arrival.ts):
 * the frames ([data-frame], .ab-profile) and the lines ([data-rule]).
 */
import { useCallback } from 'react'
import type { MotionValue } from 'framer-motion'
import { breakStart, lineSolid, linesFor, rise, MAX_LINES } from './arrival'
import DotFlight, { type Flight } from './DotFlight'
import type { Breaking } from './frameDots'

const DOTS = { DESKTOP: 22000, MOBILE: 7000 } // from all the tiles; the photo adds its own

const photoDots = () => document.querySelector<HTMLCanvasElement>('#about .photo-dither')

interface Props {
  /** 0..1 over the transition. */
  leave: MotionValue<number>
  isMobile: boolean
}

export default function Handoff({ leave, isMobile }: Props) {
  const read = useCallback((): Flight | null => {
    const k = leave.get()
    const root = document.getElementById('about')
    if (k <= 0 || k >= 1 || !root) return null
    const H = window.innerHeight
    const seen = [...root.querySelectorAll<HTMLElement>('[data-frame]')].map((el, turn) => {
      const r = el.getBoundingClientRect()
      const area = r.bottom > 0 && r.top < H ? r.width * r.height : 0
      return { x: r.left, y: r.top, w: r.width, h: r.height, start: breakStart(turn), dots: area }
    })
    const all = seen.reduce((sum, f) => sum + f.dots, 0) || 1
    const budget = isMobile ? DOTS.MOBILE : DOTS.DESKTOP
    const frames: Breaking[] = seen.map((f) => ({ ...f, dots: Math.round((f.dots / all) * budget) })).filter((f) => f.dots > 0)
    const p = root.querySelector<HTMLElement>('.ab-profile')?.getBoundingClientRect()
    if (p && p.bottom > 0 && p.top < H) frames.push({ x: p.left, y: p.top, w: p.width, h: p.height, start: breakStart(-1), dots: 0, photo: true })
    const rules = [...document.querySelectorAll('#projects [data-rule]')].map((el) => el.getBoundingClientRect())
    return { frames, lines: linesFor(rules, k, H), solid: Array.from({ length: MAX_LINES }, (_, n) => lineSolid(k, n)), k, light: rise(k) }
  }, [leave, isMobile])
  return <DotFlight read={read} photo={photoDots} />
}
