/**
 * CampFall.tsx — the Gallery's prints, in dots, falling into place as the camp
 *
 * Each dot has its print's colour until it is nearly there. Where they go is read
 * from the camp itself, so each lands on one of its dots (campScene.ts).
 */
import { useCallback, useEffect, useRef, type RefObject } from 'react'
import { artworks } from '../../data/galleryData'
import type { CampHandle } from './CampCanvas'
import DotFlight, { type Flight } from '../projects/DotFlight'
import { campInk } from './campNow'
import { MAX_LINES } from '../projects/arrival'
import { campFormed, contactAt, dayRise, printStart, SWEEP } from './arrival'

const DOTS = { DESKTOP: 34000, PHONE: 9000 }
const CELL = 64         // px of the atlas a print gets
const ACROSS = 6

interface Props {
  /** #contact */
  section: RefObject<HTMLElement | null>
  camp: RefObject<CampHandle | null>
  phone: boolean
}

export default function CampFall({ section, camp, phone }: Props) {
  const atlas = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    let gone = false
    const load = async () => {
      const canvas = document.createElement('canvas')
      canvas.width = ACROSS * CELL
      canvas.height = Math.ceil(artworks.length / ACROSS) * CELL
      const pen = canvas.getContext('2d')
      await Promise.all(artworks.map(async (a, i) => {
        const img = new Image()
        img.src = a.src.replace('/art/', '/art/thumb/')
        try { await img.decode() } catch { return }
        pen?.drawImage(img, (i % ACROSS) * CELL, Math.floor(i / ACROSS) * CELL, CELL, CELL)
      }))
      if (!gone) atlas.current = canvas
    }
    const io = new IntersectionObserver(([en]) => { if (en.isIntersecting) { io.disconnect(); void load() } }, { rootMargin: '250% 0px' })
    io.observe(section.current!)
    return () => { gone = true; io.disconnect() }
  }, [section])

  const read = useCallback((): Flight | null => {
    const el = document.getElementById('contact')
    if (!el) return null
    const view = { w: window.innerWidth, h: window.innerHeight }
    const k = contactAt(el.getBoundingClientRect())
    if (k <= 0 || k >= 1) return null
    const points = camp.current?.dots()
    if (!points?.length) return null
    const seen = [...document.querySelectorAll<HTMLElement>('#gallery [data-print]')].flatMap((p) => {
      const r = p.getBoundingClientRect()
      if (!r.width || r.right <= 0 || r.left >= view.w || r.bottom <= 0 || r.top >= view.h) return []
      const i = artworks.findIndex((a) => a.id === Number(p.dataset.id))
      const cell: [number, number, number, number] = [(i % ACROSS) / ACROSS, Math.floor(i / ACROSS) / Math.ceil(artworks.length / ACROSS), 1 / ACROSS, 1 / Math.ceil(artworks.length / ACROSS)]
      return [{ x: r.left, y: r.top, w: r.width, h: r.height, cell: atlas.current ? cell : undefined }]
    })
    const all = seen.reduce((sum, f) => sum + f.w * f.h, 0) || 1
    return {
      frames: seen.map((f) => ({ ...f, start: printStart((f.y + f.h / 2) / view.h), dots: Math.round(((f.w * f.h) / all) * (phone ? DOTS.PHONE : DOTS.DESKTOP)) })),
      lines: [],
      solid: Array.from({ length: MAX_LINES }, (_, i) => campFormed(k, i ? 1 : 0)), // at the ground, and at the top
      k,
      light: dayRise(k) * campInk(),
      points,
      atlas: atlas.current,
      sweep: SWEEP,
    }
  }, [camp, phone])

  return <DotFlight read={read} />
}
