/**
 * Gallery.tsx — the artwork
 *
 * On desktop and tablets an endless wall of straight prints to drag about
 * (gallery/PrintWall.tsx); on phones a slider (gallery/Slider.tsx). Pressing a
 * print opens it large (gallery/GalleryLightbox.tsx).
 *
 * It is pinned to the screen from one screen before its own box arrives, so that
 * it can form over the end of Work: the dots of Work's lines settle round the
 * prints (gallery/departure.ts has the timings). It stays pinned while Contact forms
 * over it out of its prints (contact/arrival.ts).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useMotionValue, useReducedMotion } from 'framer-motion'
import useCatch from '../hooks/useCatch'
import useMediaQuery, { PHONE } from '../hooks/useMediaQuery'
import useRestSnap from '../hooks/useRestSnap'
import { useLenisContext } from '../context/LenisContext'
import { artworks } from '../data/galleryData'
import { CATCH, linesFor, MAX_LINES } from './projects/arrival'
import DotFlight, { type Flight } from './projects/DotFlight'
import GalleryLightbox from './gallery/GalleryLightbox'
import PrintWall, { type WallHandle } from './gallery/PrintWall'
import Slider from './gallery/Slider'
import { departureOf, fillAt, galleryScreens, leaveStart, light, lineLeft, restsFor } from './gallery/departure'
import { hintLeft } from './contact/arrival'
import { farOf } from './gallery/wallGrid'
import { ditherTo } from './style/ditherMask'

const RESTS = restsFor(false)
const RESTS_PHONE = restsFor(true)
const DOTS = { DESKTOP: 24000, PHONE: 7000 }

export default function Gallery() {
  const section = useRef<HTMLElement | null>(null)
  const wall = useRef<WallHandle | null>(null)
  const hint = useRef<HTMLParagraphElement | null>(null)
  const ground = useRef<HTMLDivElement | null>(null)
  const screen = useRef<HTMLDivElement | null>(null)
  const phone = useMediaQuery(PHONE)
  const still = !!useReducedMotion()
  const lenisRef = useLenisContext()
  const [moved, setMoved] = useState(false)
  // Opening: the wall is flying the print over. Up: the viewer is there.
  const [viewing, setViewing] = useState<{ index: number; up: boolean; flown: boolean } | null>(null)
  const [at, setAt] = useState(0)
  const back = useRef<number | null>(null) // the print keys go back to

  const open = useCallback((index: number) => {
    const up = () => setViewing((was) => was && { ...was, up: true })
    const flown = !!wall.current?.open(artworks[index].id, up)
    setViewing({ index, up: !flown, flown })
  }, [])
  const openId = useCallback((id: number) => open(artworks.findIndex((a) => a.id === id)), [open])
  const onShown = useCallback(() => wall.current?.shown(), [])
  const onMoved = useCallback(() => setMoved(true), [])
  const close = (index: number) => {
    wall.current?.close(artworks[index].id)
    setAt(index)
    back.current = artworks[index].id
    setViewing(null)
  }

  // The page holds still, and the nav steps back, while a print is up.
  const busy = viewing !== null
  useEffect(() => {
    if (!busy) {
      const id = back.current
      if (id === null) return
      const raf = requestAnimationFrame(() => section.current?.querySelector<HTMLElement>(`[data-id="${id}"]`)?.focus({ preventScroll: true }))
      return () => cancelAnimationFrame(raf)
    }
    const lenis = lenisRef?.current
    lenis?.stop()
    document.documentElement.dataset.viewing = ''
    return () => { lenis?.start(); delete document.documentElement.dataset.viewing }
  }, [busy, lenisRef])

  // A scroll that stops on the way glides on, and one swipe can't fly past.
  const raw = useMotionValue(-1)
  const toScroll = useCallback((k: number) => {
    const box = section.current!.getBoundingClientRect()
    return window.scrollY + box.top + ((k - 1) * box.height) / galleryScreens(phone)
  }, [phone])
  useRestSnap(phone ? RESTS_PHONE : RESTS, raw, toScroll, still)
  useCatch(raw, CATCH.AT, 1, toScroll, CATCH.MS, !phone)

  useEffect(() => {
    const update = () => {
      const k = departureOf(section.current!.getBoundingClientRect(), phone)
      raw.set(k)
      // While it waits under the end of Work, Safari would tint its lower bar for it.
      screen.current!.style.visibility = phone && k <= 0 ? 'hidden' : ''
      if (hint.current) ditherTo(hint.current, moved ? 0 : Math.min(fillAt(k, 1), hintLeft(k - galleryScreens(phone))), still)
      // Reduced motion keeps the background still, so the dark ground is a panel.
      if (ground.current) ground.current.style.opacity = String(1 - light(k))
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => { window.removeEventListener('scroll', update); window.removeEventListener('resize', update) }
  }, [phone, still, moved, raw])

  // The dots, from Work's lines to the prints.
  const read = useCallback((): Flight | null => {
    const k = departureOf(section.current!.getBoundingClientRect(), phone)
    if (k <= 0 || k >= 1) return null
    const view = { w: window.innerWidth, h: window.innerHeight }
    const rules = [...document.querySelectorAll<HTMLElement>('#projects [data-rule]')].map((el) => el.getBoundingClientRect())
    const seen = [...section.current!.querySelectorAll<HTMLElement>('[data-print]')].flatMap((el) => {
      const r = el.getBoundingClientRect()
      return r.width && r.right > 0 && r.left < view.w && r.bottom > 0 && r.top < view.h ? [{ x: r.left, y: r.top, w: r.width, h: r.height }] : []
    })
    const all = seen.reduce((sum, f) => sum + f.w * f.h, 0) || 1
    return {
      frames: seen.map((f) => ({ ...f, start: leaveStart(phone ? 0 : farOf(f, view)), dots: Math.round(((f.w * f.h) / all) * (phone ? DOTS.PHONE : DOTS.DESKTOP)) })),
      lines: linesFor(rules, 1, view.h),
      solid: Array.from({ length: MAX_LINES }, (_, n) => lineLeft(k, n)),
      k: 1 - k,
      light: light(k),
    }
  }, [phone])

  const screens = galleryScreens(phone)
  return (
    <section id="gallery" ref={section} aria-labelledby="gallery-title" className="gallery" style={{ height: `${screens * 100}vh` }}>
      <h2 id="gallery-title" className="sr-only">Gallery</h2>
      {/* From a screen above the section to a screen below it. */}
      <div className="gallery-pin" style={{ height: `${(screens + 2) * 100}vh` }}>
        <div ref={screen} className="gallery-screen">
          {still && <div ref={ground} aria-hidden="true" className="gallery-ground" />}
          {phone
            ? <Slider section={section} at={at} busy={busy} onOpen={open} />
            : <PrintWall ref={wall} section={section} busy={busy} onOpen={openId} onMoved={onMoved} />}
          {!phone && <p ref={hint} className="gallery-hint" aria-hidden="true">Drag to look around</p>}
        </div>
      </div>
      {!still && <DotFlight read={read} />}
      {viewing?.up && <GalleryLightbox start={viewing.index} flown={viewing.flown} onShown={onShown} onClose={close} />}
    </section>
  )
}
