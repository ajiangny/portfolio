/**
 * useKeepPlace.ts — turning the phone keeps you where you were
 *
 * Every section is as tall as so many screens, so on its side the page is a different
 * length and the same scroll is somewhere else. This goes back to the same section, as
 * far through it as before.
 */
import { useEffect } from 'react'
import { useLenisContext } from '../context/LenisContext'
import { SECTIONS } from '../config/sections'

const SETTLE_MS = 250 // for the new layout to be there

export default function useKeepPlace() {
  const lenisRef = useLenisContext()
  useEffect(() => {
    if (!window.matchMedia('(pointer: coarse)').matches) return
    let width = window.innerWidth
    let place: { id: string; part: number } | null = null
    let timer = 0
    const note = () => {
      if (timer || window.innerWidth !== width) return
      for (const { id } of SECTIONS) {
        const box = document.getElementById(id)?.getBoundingClientRect()
        if (box && box.top <= 1 && box.bottom > 1) place = { id, part: -box.top / box.height }
      }
    }
    const turn = () => {
      if (window.innerWidth === width) return
      clearTimeout(timer)
      timer = window.setTimeout(() => {
        timer = 0
        width = window.innerWidth
        const box = place && document.getElementById(place.id)?.getBoundingClientRect()
        if (!box || !place) return
        const y = window.scrollY + box.top + place.part * box.height
        const lenis = lenisRef?.current
        lenis?.resize()
        if (lenis) lenis.scrollTo(y, { immediate: true, force: true })
        else window.scrollTo(0, y)
      }, SETTLE_MS)
    }
    window.addEventListener('scroll', note, { passive: true })
    window.addEventListener('resize', turn)
    return () => { clearTimeout(timer); window.removeEventListener('scroll', note); window.removeEventListener('resize', turn) }
  }, [lenisRef])
}
