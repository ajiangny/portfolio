/**
 * PhotoDither.tsx — the dither that hides the photo in its tile (photoDots.ts)
 *
 * It lies in the dogs' layer, over ArtWall, which draws the photo, and takes over
 * from ArtWall's grains as the photo fills in under it. The cursor, or a finger
 * going sideways, pushes its dots out of the way; so does the dogs' ball (`wipe`).
 *
 * `onCleared` (upright phones): once it has been seen for a moment, or is tapped, all
 * of its dots go by themselves, and it is done.
 */
import { useEffect, useImperativeHandle, useRef, type Ref, type RefObject } from 'react'
import { motion, useReducedMotion, useTransform, type MotionValue } from 'framer-motion'
import { inSight } from './inSight'
import { BALL_BRUSH, createPhotoDither } from './photoDots'
import { DOT } from '../style/dither'
import { PHOTO, through } from './wallLayout'

const SEEN_S = 1.1    // before it clears by itself
const GONE_S = 2.2    // from the first dot to the last
const FACE = [0.5, 0.42] // of the tile, where that starts
const CRISP = 1.1 // how far each dot is pushed from the average round it: a face reads better in 1 bit

/** How bright `img` is at each of `w` × `h` dots, cropped as in the tile (cover, `focus` of the way down). */
function lightOf(img: HTMLImageElement, w: number, h: number, focus: number) {
  const canvas = document.createElement('canvas')
  const pen = canvas.getContext('2d', { willReadFrequently: true })
  if (!pen || !img.naturalWidth) return null
  const k = Math.max(w / img.naturalWidth, h / img.naturalHeight)
  const at = (scale: number) => {
    canvas.width = Math.ceil(w * scale)
    canvas.height = Math.ceil(h * scale)
    pen.imageSmoothingQuality = 'high'
    pen.drawImage(img, ((w - img.naturalWidth * k) / 2) * scale, (h - img.naturalHeight * k) * focus * scale, img.naturalWidth * k * scale, img.naturalHeight * k * scale)
    const { data, width, height } = pen.getImageData(0, 0, canvas.width, canvas.height)
    const v = Float32Array.from({ length: width * height }, (_, i) => ((data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114) / 255) ** 0.8)
    // Between its pixels, too
    return (x: number, y: number) => {
      const u = Math.max(0, Math.min(width - 1, (x + 0.5) * scale - 0.5))
      const t = Math.max(0, Math.min(height - 1, (y + 0.5) * scale - 0.5))
      const i = Math.floor(u)
      const j = Math.floor(t)
      const px = (a: number, b: number) => v[Math.min(height - 1, b) * width + Math.min(width - 1, a)]
      return (px(i, j) * (1 - u + i) + px(i + 1, j) * (u - i)) * (1 - t + j) + (px(i, j + 1) * (1 - u + i) + px(i + 1, j + 1) * (u - i)) * (t - j)
    }
  }
  const sharp = at(1)
  const round = at(1 / 10)
  return Float32Array.from({ length: w * h }, (_, i) => {
    const x = i % w
    const y = Math.floor(i / w)
    const v = sharp(x, y)
    return v + (v - round(x, y)) * CRISP
  })
}

export interface Wiper {
  /** The ball has gone from one point of the screen to another. */
  wipe: (x0: number, y0: number, x1: number, y1: number) => void
}

interface Props {
  ref?: Ref<Wiper>
  src: string
  progress: MotionValue<number>
  tileRef: RefObject<HTMLDivElement | null>
  /** PHOTO_FOCUS in wallLayout.ts. */
  focus: number
  onCleared?: () => void
}

export default function PhotoDither({ ref: wiperRef, src, progress, tileRef, focus, onCleared }: Props) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  const still = !!useReducedMotion()
  const byBall = useRef<Wiper['wipe']>(() => {})
  useImperativeHandle(wiperRef, () => ({ wipe: (...way) => byBall.current(...way) }), [])
  const opacity = useTransform(progress, (v) => through(v, PHOTO.FILL))

  useEffect(() => {
    const canvas = ref.current
    const tile = tileRef.current
    if (!canvas || !tile) return
    const img = new Image()
    const dither = createPhotoDither(canvas, still, (w, h) => lightOf(img, w, h, focus))
    let at: { x: number; y: number } | null = null // where it is pushing
    let raf = 0
    let last = 0
    let unseen = 0
    let waits = false
    let seen = 0     // seconds, for onCleared
    let gone = -1    // since it started to clear
    const draw = (now: number) => {
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000))
      last = now
      if (!inSight(tile)) { // nothing to draw: it goes on at the first scroll that brings it back
        at = null
        waits = ++unseen > 10 // frames, as it shows a little after the scroll
        raf = waits ? 0 : requestAnimationFrame(draw)
        return
      }
      unseen = 0
      if (onCleared) {
        const r = tile.getBoundingClientRect()
        const whole = progress.get() >= PHOTO.FILL[1] && r.top > -r.height / 3
        if (gone >= 0) gone += dt
        else if (!whole) seen = 0
        else if ((seen += dt) > SEEN_S) { gone = 0; dither.burst(r.width * FACE[0], r.height * FACE[1]) }
        if (gone > GONE_S) { onCleared(); return }
        if (gone >= 0) dither.step(dt)
        raf = requestAnimationFrame(draw)
        return
      }
      if (at) dither.push(at.x, at.y, at.x, at.y) // what is under a resting cursor stays clear
      raf = dither.step(dt) ? requestAnimationFrame(draw) : 0
    }
    const place = () => {
      const t = tile.getBoundingClientRect()
      const l = canvas.parentElement!.getBoundingClientRect()
      // Inside the tile's 1px border.
      canvas.style.left = `${t.left - l.left + 1}px`
      canvas.style.top = `${t.top - l.top + 1}px`
      dither.size(t.width - 2, t.height - 2)
    }
    place()
    img.src = src
    img.decode().then(dither.shine, () => { /* no dots, just the photo */ })
    const ro = new ResizeObserver(place)
    ro.observe(tile)
    ro.observe(canvas.parentElement!)

    const off = new AbortController()
    const on = { signal: off.signal, passive: true }
    const wake = () => { if (!raf) { unseen = 0; waits = false; last = performance.now(); raf = requestAnimationFrame(draw) } }
    const rub = (e: PointerEvent) => {
      const r = tile.getBoundingClientRect()
      const to = { x: e.clientX - r.left - 1, y: e.clientY - r.top - 1 }
      const over = to.x > 0 && to.y > 0 && to.x < r.width && to.y < r.height
      if (!over || !inSight(tile) || progress.get() < PHOTO.FILL[1] || document.documentElement.classList.contains('holding-dog')) { at = null; return }
      const from = at ?? to
      dither.push(from.x, from.y, to.x, to.y)
      at = to
      wake()
    }
    byBall.current = (x0, y0, x1, y1) => {
      if (progress.get() < PHOTO.FILL[1]) return
      const r = tile.getBoundingClientRect()
      const near = BALL_BRUSH * DOT
      if (Math.max(x0, x1) < r.left - near || Math.min(x0, x1) > r.right + near || Math.max(y0, y1) < r.top - near || Math.min(y0, y1) > r.bottom + near) return
      dither.push(x0 - r.left - 1, y0 - r.top - 1, x1 - r.left - 1, y1 - r.top - 1, BALL_BRUSH)
      wake()
    }
    const lift = () => { at = null }
    if (onCleared) {
      tile.addEventListener('click', (e) => {
        if (gone >= 0 || progress.get() < PHOTO.FILL[1]) return
        const r = tile.getBoundingClientRect()
        gone = 0
        dither.burst(e.clientX - r.left, e.clientY - r.top)
      }, on)
      window.addEventListener('scroll', () => { if (waits) wake() }, on)
      wake()
      return () => { cancelAnimationFrame(raf); ro.disconnect(); off.abort() }
    }
    window.addEventListener('pointermove', rub, on)
    window.addEventListener('pointerdown', rub, on)
    for (const kind of ['pointerup', 'pointercancel'] as const) window.addEventListener(kind, (e) => { if (e.pointerType !== 'mouse') lift() }, on)
    window.addEventListener('scroll', () => { lift(); if (waits) wake() }, on)
    document.documentElement.addEventListener('pointerleave', lift, on)
    return () => { cancelAnimationFrame(raf); ro.disconnect(); off.abort(); byBall.current = () => {} }
  }, [src, progress, tileRef, focus, still, onCleared])

  return <motion.canvas ref={ref} className="photo-dither" aria-hidden="true" style={{ opacity }} />
}
