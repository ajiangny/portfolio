/**
 * WorkPreview.tsx — the picture beside the cursor while a row is hovered
 *
 * Drawn on one canvas with the About wall's scene: ink dots gather into the
 * picture, which then fills in. It trails the cursor and bends as it is pulled
 * along. Going to another row, one picture comes apart as the next one forms.
 * Mouse only; without WebGL2 there is no preview, and the rows still open.
 */
import { useEffect, useRef, type RefObject } from 'react'
import { useReducedMotion } from 'framer-motion'
import { createWallScene, TRAIL_MAX, type Picture, type Trail, type WallScene } from '../about/wallScene'
import { cursorCover } from '../style/cursorCover'
import { previewPlace, previewSize } from './previewPlace'

const IN_S = 0.62
const OUT_S = 0.3
const LAG_S = 0.11     // how far behind the cursor it trails
const PULL = 0.55      // of that distance, how much it bends
const RATIO = 1152 / 596
const SMALL = 1.3      // its dots gather from an area this much larger

interface Props {
  /** One per row, in order. */
  pictures: string[]
  /** A silent clip that plays in its place, fetched the first time it is wanted. */
  clips: (string | null)[]
  /** The row under the mouse, or null. */
  over: number | null
  names: RefObject<(HTMLElement | null)[]>
}

export default function WorkPreview({ pictures, clips, over, names }: Props) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  const still = !!useReducedMotion()
  const live = useRef({ over, still, wake: () => {} })
  useEffect(() => { live.current.over = over; live.current.still = still; live.current.wake() }, [over, still])

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const link = live.current
    let scene: WallScene | null = null
    let gone = false
    const textures = new Map<number, { texture: WebGLTexture; ratio: number }>()
    const videos = new Map<number, { el: HTMLVideoElement; texture: WebGLTexture | null }>()
    const play = (row: number | null) => {
      const file = row === null ? null : clips[row]
      if (file && !videos.has(row!)) {
        const el = document.createElement('video')
        el.muted = el.loop = el.playsInline = true
        el.src = file
        videos.set(row!, { el, texture: null })
      }
      videos.forEach(({ el }, i) => {
        if (i !== row) el.pause()
        else if (el.paused) void el.play().catch(() => {})
      })
    }
    const amount = pictures.map(() => 0)
    const at = { x: 0, y: 0 }
    const mouse = { x: 0, y: 0 }
    const trail: Trail = { data: new Float32Array(TRAIL_MAX * 4), count: 0 }
    let raf = 0
    let last = 0

    // Only once the list is near, and then all of them, so that none is late.
    const load = () => {
      if (scene || gone) return
      scene = createWallScene(canvas)
      if (!scene) return
      pictures.forEach(async (src, i) => {
        const img = new Image()
        img.src = src
        try {
          await img.decode()
          const w = Math.min(img.naturalWidth, 1040)
          const bitmap = await createImageBitmap(img, { resizeWidth: w, resizeHeight: Math.round((w * img.naturalHeight) / img.naturalWidth), resizeQuality: 'high' })
          const texture = gone ? null : scene!.upload(bitmap)
          bitmap.close()
          if (texture) { textures.set(i, { texture, ratio: img.naturalWidth / img.naturalHeight }); link.wake() }
        } catch { /* a missing picture: no preview for that row */ }
      })
    }
    const io = new IntersectionObserver(([en]) => { if (en.isIntersecting) { io.disconnect(); load() } }, { rootMargin: '100% 0px' })
    io.observe(canvas.parentElement!)

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 20)
      last = now
      const { over: row, still: calm } = link
      const view = { w: window.innerWidth, h: window.innerHeight }
      const size = previewSize(view.w, RATIO)
      const nameBox = row === null ? null : names.current[row]?.getBoundingClientRect()
      let off = { x: 0, y: 0 }
      if (nameBox) {
        const to = previewPlace(mouse, nameBox, size, view)
        const k = calm || amount.every((a) => a === 0) ? 1 : 1 - Math.exp(-dt / LAG_S)
        at.x += (to.x - at.x) * k
        at.y += (to.y - at.y) * k
        off = { x: to.x - at.x, y: to.y - at.y }
      }
      let busy = Math.hypot(off.x, off.y) > 0.3
      if (!calm) play(row)
      const drawn: Picture[] = []
      amount.forEach((a, i) => {
        const tex = textures.get(i)
        const on = i === row && !!tex
        const next = calm ? (on ? 1 : 0) : on ? Math.min(1, a + dt / IN_S) : Math.max(0, a - dt / OUT_S)
        amount[i] = next
        if (next !== (on ? 1 : 0)) busy = true
        if (!next || !tex) return
        const clip = videos.get(i)
        if (clip && on && clip.el.readyState >= 2 && !clip.el.paused) {
          clip.texture = scene!.uploadCanvas(clip.el, clip.texture, false)
          busy = true // for as long as it plays
        } else if (clip && on && !calm) busy = true
        drawn[on ? 'push' : 'unshift']({
          ...at, ...size, texture: clip?.texture ?? tex.texture, ratio: clip?.texture ? clip.el.videoWidth / clip.el.videoHeight : tex.ratio, focus: [0.5, 0.5], tiltX: 0, tiltY: 0, opacity: 1,
          form: Math.min(1, next / 0.6),
          fill: Math.max(0, (next - 0.45) / 0.55),
          route: { kind: 'place', ...at, w: size.w * SMALL, h: size.h * SMALL },
          shadow: { y: 0, blur: 1, a: 0 },
          ink: true,
        })
      })
      cursorCover.box = drawn.length ? { left: at.x - size.w / 2, right: at.x + size.w / 2, top: at.y - size.h / 2, bottom: at.y + size.h / 2 } : null
      // It is held where the cursor is, so its middle is what lags.
      trail.count = 0
      if (!calm && drawn.length && Math.hypot(off.x, off.y) > 1) {
        for (const dx of [-0.3, 0, 0.3]) trail.data.set([at.x + dx * size.w, at.y, -off.x * PULL, -off.y * PULL], trail.count++ * 4)
      }
      scene?.resize(view.w, view.h, Math.min(window.devicePixelRatio || 1, 2))
      scene?.draw(drawn, [], trail, now / 1000)
      raf = busy ? requestAnimationFrame(frame) : 0
    }
    link.wake = () => {
      if (raf || !scene) return
      last = performance.now()
      raf = requestAnimationFrame(frame)
    }
    const onMove = (e: PointerEvent) => {
      mouse.x = e.clientX
      mouse.y = e.clientY
      if (link.over !== null) link.wake()
    }
    // The page can move under a still mouse.
    const onScroll = () => { if (link.over !== null) link.wake() }
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      gone = true
      cursorCover.box = null
      cancelAnimationFrame(raf)
      link.wake = () => {}
      io.disconnect()
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('scroll', onScroll)
      videos.forEach(({ el }) => { el.pause(); el.removeAttribute('src'); el.load() })
      scene?.dispose()
    }
  }, [pictures, clips, names])

  return <canvas ref={ref} className="work-preview" aria-hidden="true" />
}
