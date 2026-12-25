/**
 * PhotoEdge.tsx — the photo's edge, still in grains, inside its tile (edgeDots.ts)
 *
 * It lies in the dogs' layer, over ArtWall, which draws the photo. It comes
 * apart once the photo has formed; the cursor (or a finger) on the photo fills it in.
 */
import { useEffect, useRef, type RefObject } from 'react'
import { motion, useReducedMotion, useTransform, type MotionValue } from 'framer-motion'
import { createPhotoEdge } from './edgeDots'
import { PHOTO, through } from './wallLayout'

/** How bright `img` is at each of `w` × `h` dots, cropped as in the tile (cover, from the top). */
function lightOf(img: HTMLImageElement, w: number, h: number) {
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!pen || !img.naturalWidth) return null
  pen.canvas.width = w
  pen.canvas.height = h
  const k = Math.max(w / img.naturalWidth, h / img.naturalHeight)
  pen.imageSmoothingQuality = 'high'
  pen.drawImage(img, (w - img.naturalWidth * k) / 2, 0, img.naturalWidth * k, img.naturalHeight * k)
  const { data } = pen.getImageData(0, 0, w, h)
  return Float32Array.from({ length: w * h }, (_, i) => (data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114) / 255)
}

interface Props {
  src: string
  progress: MotionValue<number>
  tileRef: RefObject<HTMLDivElement | null>
}

export default function PhotoEdge({ src, progress, tileRef }: Props) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  const still = !!useReducedMotion()
  const opacity = useTransform(progress, (v) => through(v, PHOTO.FILL))

  useEffect(() => {
    const canvas = ref.current
    const tile = tileRef.current
    if (!canvas || !tile) return
    const img = new Image()
    const edge = createPhotoEdge(canvas, still, (w, h) => lightOf(img, w, h))
    let at: { x: number; y: number } | null = null
    let raf = 0
    let last = 0
    const formed = () => progress.get() >= PHOTO.FILL[1]
    const draw = (now: number) => {
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000))
      last = now
      raf = formed() && edge.step(at, dt) ? requestAnimationFrame(draw) : 0
    }
    const wake = () => {
      if (raf || !formed()) return
      last = performance.now()
      raf = requestAnimationFrame(draw)
    }
    const place = () => {
      const t = tile.getBoundingClientRect()
      const l = canvas.parentElement!.getBoundingClientRect()
      // Inside the tile's 1px border.
      canvas.style.left = `${t.left - l.left + 1}px`
      canvas.style.top = `${t.top - l.top + 1}px`
      edge.size(t.width - 2, t.height - 2)
      wake()
    }
    place()
    img.src = src
    img.decode().then(() => { edge.shine(); wake() }, () => { /* it stays plain ink */ })
    const ro = new ResizeObserver(place)
    ro.observe(tile)
    ro.observe(canvas.parentElement!)

    const off = new AbortController()
    const on = { signal: off.signal, passive: true }
    const point = (e: PointerEvent) => {
      const r = tile.getBoundingClientRect()
      const over = formed() && e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom
      if (over === !!at) return
      at = over ? { x: e.clientX - r.left, y: e.clientY - r.top } : null // from where it came in
      wake()
    }
    const leave = () => { if (at) { at = null; wake() } }
    window.addEventListener('pointermove', point, on)
    window.addEventListener('pointerdown', point, on)
    for (const kind of ['pointerup', 'pointercancel'] as const) window.addEventListener(kind, (e) => { if (e.pointerType !== 'mouse') leave() }, on)
    window.addEventListener('scroll', leave, on)
    document.documentElement.addEventListener('pointerleave', leave, on)
    const unsub = progress.on('change', wake)
    return () => { cancelAnimationFrame(raf); ro.disconnect(); off.abort(); unsub() }
  }, [src, progress, tileRef, still])

  return <motion.canvas ref={ref} className="photo-edge" aria-hidden="true" style={{ opacity }} />
}
