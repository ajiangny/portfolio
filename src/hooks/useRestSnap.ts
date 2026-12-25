/**
 * useRestSnap.ts — a scroll that stops mid-transition glides on to a resting place
 *
 * `rests` are the stretches where the page looks finished, in order. When the
 * scroll comes to a stop between two of them, it waits a beat and carries on
 * the way it was going, or goes back if it had only just set off. It never
 * holds the scroll: a wheel takes over mid-glide, and a touch, press or key
 * stops it.
 */
import { useEffect } from 'react'
import type { MotionValue } from 'framer-motion'
import { useLenisContext } from '../context/LenisContext'

export interface Rest {
  from: number
  to: number
  /** Where a glide lands, within from..to. */
  at: number
  /** The same for a glide back up from below, if not `at`. A scroll that had
   *  only just set off then goes back to `to`, no further. */
  back?: number
}

const WAIT_MS = 420       // stillness before gliding
const STILL = 0.8         // px per frame that counts as stopped
const SET_OFF = 0.12      // less than this share of the way: go back
const GLIDE_S = [0.7, 2.2]
const S_PER_SCREEN = 1.2

const easeInOut = (t: number) => 0.5 - Math.cos(Math.PI * t) / 2

/** `at` is the current position and `toScroll` turns a position into px. */
export default function useRestSnap(rests: Rest[], at: MotionValue<number>, toScroll: (p: number) => number, reduced: boolean) {
  const lenisRef = useLenisContext()
  useEffect(() => {
    let timer = 0
    let down = true      // direction of the last real movement
    let held = false     // a finger or button is on the page
    let gliding = false

    const settle = () => {
      const lenis = lenisRef?.current
      if (!lenis || held || gliding || lenis.isStopped) return
      const p = at.get()
      const i = rests.findIndex((r, n) => p > r.to && n + 1 < rests.length && p < rests[n + 1].from)
      if (i < 0) return
      const [a, b] = [rests[i], rests[i + 1]]
      const way = (p - a.to) / (b.from - a.to)
      const next = down ? way > SET_OFF : way > 1 - SET_OFF
      const y = toScroll(next ? b.at : a.back === undefined ? a.at : down ? a.to : a.back)
      const screens = Math.abs(y - lenis.scroll) / window.innerHeight
      gliding = true
      lenis.scrollTo(y, {
        immediate: reduced,
        duration: Math.max(GLIDE_S[0], Math.min(GLIDE_S[1], screens * S_PER_SCREEN)),
        easing: easeInOut,
        onComplete: () => { gliding = false },
      })
    }
    const wait = () => { clearTimeout(timer); timer = window.setTimeout(settle, WAIT_MS) }
    const onScroll = ({ velocity }: { velocity: number }) => {
      if (gliding || Math.abs(velocity) < STILL) return // the tail of a wheel's easing is as good as still
      down = velocity > 0
      wait()
    }
    const stop = () => {
      clearTimeout(timer)
      if (!gliding) return
      gliding = false
      lenisRef?.current?.stop()
      lenisRef?.current?.start()
    }
    const onWheel = () => { gliding = false; wait() } // Lenis itself moves on from here
    const onDown = () => { held = true; stop() }
    const onUp = () => { held = false; wait() }
    const onKey = () => { stop(); wait() }

    let unlisten = () => {}
    const mount = setTimeout(() => { // Lenis is created after child effects have run
      const lenis = lenisRef?.current
      lenis?.on('scroll', onScroll)
      unlisten = () => lenis?.off('scroll', onScroll)
    }, 0)
    const passive = { passive: true, capture: true }
    window.addEventListener('wheel', onWheel, passive)
    window.addEventListener('keydown', onKey, passive)
    window.addEventListener('mousedown', onDown, passive)
    window.addEventListener('mouseup', onUp, passive)
    window.addEventListener('touchstart', onDown, passive)
    window.addEventListener('touchend', onUp, passive)
    window.addEventListener('touchcancel', onUp, passive)
    return () => {
      clearTimeout(mount)
      clearTimeout(timer)
      unlisten()
      window.removeEventListener('wheel', onWheel, passive)
      window.removeEventListener('keydown', onKey, passive)
      window.removeEventListener('mousedown', onDown, passive)
      window.removeEventListener('mouseup', onUp, passive)
      window.removeEventListener('touchstart', onDown, passive)
      window.removeEventListener('touchend', onUp, passive)
      window.removeEventListener('touchcancel', onUp, passive)
    }
  }, [rests, at, toScroll, reduced, lenisRef])
}
