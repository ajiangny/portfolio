/**
 * ArtWall.tsx — the About art wall, drawn on one canvas (wallScene.ts)
 *
 * As the Hero's ink floods the screen, bone grains fall out of it and gather
 * into the pictures: the profile first, then ring by ring, 1-bit at first and
 * then in full tone. Further on, the pictures come apart again and their grains
 * draw the outlines of the About tiles; each outline thins out as its real tile
 * arrives. The photo sets off early, crossing as grains to re-form in its own tile.
 * Scrubbed by scroll, so it runs both ways.
 *
 * Moving a mouse over the pictures drags them like wet ink, with red and cyan
 * fringes. On desktop this layer keeps drawing the photo in its tile for the
 * rest of About, so it bends there too, with the tiles' outlines and the page's
 * other pictures (pageWarp.ts); phones hand over to the tile's <img>.
 *
 * The canvas stays fixed to the screen until About has pinned, which lets the
 * pictures form before the section itself has scrolled into place.
 */
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { frame, cancelFrame, type MotionValue } from 'framer-motion'
import { layoutWall, through, BUILD, FORM_LEN, LEAVE_LEN, PHOTO, type WallCell } from './wallLayout'
import { createPageWarp } from './pageWarp'
import { ditherTo } from '../style/ditherMask'
import { BREAK_LEN, broken } from '../projects/arrival'
import { createWallScene, TRAIL_MAX, type Frame, type Picture, type Trail } from './wallScene'

const NAV_PX = 80        // kept clear above the wall
const FOOT_PX = 16
const FIT_W = 0.88
const DRIFT_END = 0.15   // progress at which the pictures stop drifting apart
const FIXED_UNTIL = 0.3  // anywhere while About is pinned; the swap is unseen
const LOAD_S = 0.8       // a picture that arrives late still forms, over this

// The cursor's trail: each point pulls, swings back once and settles.
const TRAIL_S = 1.3
const TRAIL_GAP_MS = 40
const PULL = 30          // px of pull per px/ms of cursor speed
const PULL_MAX = 44

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

const STILL: Trail = { data: new Float32Array(0), count: 0 }

interface Point { x: number; y: number; px: number; py: number; at: number }

interface Props {
  images: string[]
  cols: number
  profileIndex: number
  /** About progress, below 0 while the Hero is still leaving. */
  raw: MotionValue<number>
  /** 0..1 as the tiles fill in. */
  build: MotionValue<number>
  /** 0..1 as the page turns into Projects. */
  leave: MotionValue<number>
  /** The photo's tile in the bento. */
  tileRef: RefObject<HTMLDivElement | null>
  /** Keep drawing the photo once it has formed there. */
  keepPhoto: boolean
  onUnavailable: () => void
}

export default function ArtWall({ images, cols, profileIndex, raw, build, leave, tileRef, keepPhoto, onUnavailable }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ro = new ResizeObserver(() => setSize({ w: canvas.clientWidth, h: canvas.clientHeight }))
    ro.observe(canvas)
    return () => ro.disconnect()
  }, [])

  const wall = useMemo(() => {
    const l = layoutWall(images, cols, profileIndex, size.w * FIT_W, size.h - NAV_PX - FOOT_PX)
    const left = (size.w - l.width) / 2
    const top = NAV_PX + (size.h - NAV_PX - FOOT_PX - l.height) / 2
    return l.cells.map((c) => ({ ...c, x: c.x + left, y: c.y + top })).sort((a, b) => a.z - b.z)
  }, [images, cols, profileIndex, size])

  // The loop reads the latest layout without tearing the GL scene down.
  const live = useRef({ wall, keepPhoto, size, dirty: true })
  useEffect(() => { live.current = { wall, keepPhoto, size, dirty: true } }, [wall, keepPhoto, size])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const scene = createWallScene(canvas)
    if (!scene) { onUnavailable(); return }
    const onLost = () => onUnavailable()
    canvas.addEventListener('webglcontextlost', onLost)

    // ── Pictures ──
    const loaded = new Map<string, { texture: WebGLTexture; ratio: number; at: number }>()
    let gone = false
    images.forEach(async (src, i) => {
      const img = new Image()
      img.src = src
      try {
        await img.decode()
        const h = Math.min(img.naturalHeight, i === profileIndex ? 1100 : 720)
        const bitmap = await createImageBitmap(img, { resizeHeight: h, resizeWidth: Math.round(h * img.naturalWidth / img.naturalHeight), resizeQuality: 'high' })
        const texture = gone ? null : scene.upload(bitmap)
        bitmap.close()
        if (texture) loaded.set(src, { texture, ratio: img.naturalWidth / img.naturalHeight, at: performance.now() })
      } catch { /* a missing picture leaves its place empty */ }
    })

    // ── Cursor trail ──
    let points: Point[] = []
    let last: { x: number; y: number; t: number } | null = null
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || canvas.style.visibility === 'hidden') { last = null; return }
      const now = performance.now()
      const x = e.clientX
      const y = e.clientY - canvas.getBoundingClientRect().top
      if (!last || now - last.t > 120) { last = { x, y, t: now }; return }
      const dt = now - last.t
      if (dt < TRAIL_GAP_MS) return
      const dx = x - last.x
      const dy = y - last.y
      const dist = Math.hypot(dx, dy)
      if (dist > 2) {
        const pull = Math.min(PULL_MAX, (dist / dt) * PULL) / dist
        points.push({ x, y, px: dx * pull, py: dy * pull, at: now })
        if (points.length > TRAIL_MAX) points.shift()
      }
      last = { x, y, t: now }
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    const trail: Trail = { data: new Float32Array(TRAIL_MAX * 4), count: 0 }
    const updateTrail = (now: number) => {
      points = points.filter((p) => now - p.at < TRAIL_S * 1000)
      points.forEach((p, i) => {
        const age = (now - p.at) / 1000
        // Eases in, so a new point never makes the picture jump.
        const k = Math.min(1, age / 0.09) * Math.exp(-age * 3.2) * Math.cos(age * 5) * (1 - age / TRAIL_S)
        trail.data.set([p.x, p.y, p.px * k, p.py * k], i * 4)
      })
      trail.count = points.length
    }

    // ── Drawing ──
    // The tiles, measured live: on phones the grid pans while they assemble.
    let canvasTop = 0 // off the screen's top once About scrolls away
    const NOWHERE: Frame = { x: 0, y: 0, w: 0, h: 0, hold: 0 }
    const tiles = [...canvas.parentElement!.querySelectorAll<HTMLElement>('[data-frame]')]
    const framesNow = (): Frame[] => tiles.map((el) => {
      const r = el.getBoundingClientRect()
      const start = Number(el.dataset.frame)
      return { x: r.left, y: r.top - canvasTop, w: r.width, h: r.height, hold: 1 - through(build.get(), [start, start + BUILD.SPAN]) }
    })
    // The nearest tile, plus one dealt in turn so that every tile gets drawn.
    const framesFor = (c: WallCell, turn: number, frames: Frame[]): [Frame, Frame] => {
      if (!frames.length) return [NOWHERE, NOWHERE]
      const far = (f: Frame) => Math.hypot(f.x + f.w / 2 - c.x, f.y + f.h / 2 - c.y)
      return [frames.reduce((a, f) => (far(f) < far(a) ? f : a)), frames[turn % frames.length]]
    }

    const pictureOf = (c: WallCell, turn: number, v: number, now: number, tileFrames: Frame[]): Picture | null => {
      const tex = loaded.get(c.src)
      if (!tex) return null
      const arrived = clamp01((now - tex.at) / (LOAD_S * 1000))
      const leave = clamp01((v - c.leaveStart) / LEAVE_LEN)
      const t = Math.min(clamp01((v - c.formStart) / FORM_LEN), arrived, 1 - leave)
      const frames = framesFor(c, turn, tileFrames)
      if (t <= 0 && (leave < 1 || frames.every((f) => f.hold <= 0))) return null
      const fill = clamp01((t - 0.62) / 0.38)
      const drift = clamp01(v / DRIFT_END)
      return {
        x: c.x + c.driftX * drift,
        y: c.y + c.driftY * drift,
        w: c.w,
        h: c.h,
        texture: tex.texture,
        ratio: tex.ratio,
        focus: [0.5, 0.5],
        tiltX: c.tiltX * fill,
        tiltY: c.tiltY * fill,
        opacity: c.opacity,
        form: clamp01(t / 0.66),
        fill,
        route: leave > 0 ? { kind: 'frames', frames } : { kind: 'ink' },
        shadow: c.shadow,
      }
    }

    // The photo: on the wall, in its tile, or crossing between them.
    const photosOf = (c: WallCell, v: number, now: number): Picture[] => {
      const tex = loaded.get(c.src)
      if (!tex) return []
      const look = { texture: tex.texture, ratio: tex.ratio, focus: [0.5, 0] as [number, number], tiltX: 0, tiltY: 0, opacity: 1 }
      const arrived = clamp01((now - tex.at) / (LOAD_S * 1000))
      const onWall = { x: c.x, y: c.y, w: c.w, h: c.h }
      const broken = through(v, PHOTO.BREAK)
      if (broken <= 0) {
        const t = Math.min(clamp01((v - c.formStart) / FORM_LEN), arrived)
        return t <= 0 ? [] : [{ ...look, ...onWall, form: clamp01(t / 0.66), fill: clamp01((t - 0.62) / 0.38), route: { kind: 'ink' }, shadow: c.shadow }]
      }
      const b = tileRef.current?.getBoundingClientRect()
      if (!b) return []
      // Inside the tile's 1px border.
      const inTile = { x: b.left + b.width / 2, y: b.top - canvasTop + b.height / 2, w: b.width - 2, h: b.height - 2 }
      const across = through(v, PHOTO.CROSS)
      const out: Picture[] = []
      if (across < 1) out.push({ ...look, ...onWall, form: 1 - across, fill: 1 - broken, route: { kind: 'place', ...inTile }, shadow: c.shadow })
      const fill = through(v, PHOTO.FILL)
      if (across > 0 && (live.current.keepPhoto || fill < 1)) {
        out.push({ ...look, ...inTile, form: Math.min(across, arrived), fill: Math.min(fill, arrived), route: { kind: 'place', ...onWall }, shadow: { y: 0, blur: 1, a: 0 } })
      }
      return out
    }

    // The photo goes from under its dither just before that breaks up.
    const bared = (k: number) => broken(k + BREAK_LEN * 0.4, -1)
    const under = (k: number) => { ditherTo(canvas, 1 - bared(k)) }
    const offLeave = leave.on('change', under)
    under(leave.get())

    const page = createPageWarp(canvas.parentElement!, scene)

    let lastV = NaN
    let lastBuild = NaN
    let moving = true
    let wasTrailing = false
    const start = performance.now()
    const render = () => {
      const { wall: cells, size: s } = live.current
      const v = raw.get()
      const fixed = v < FIXED_UNTIL
      const onScreen = v > -0.12 && bared(leave.get()) < 1 && canvas.parentElement!.getBoundingClientRect().bottom > 0
      const position = fixed ? 'fixed' : 'absolute'
      if (canvas.style.position !== position) canvas.style.position = position
      const visibility = onScreen ? 'visible' : 'hidden'
      if (canvas.style.visibility !== visibility) canvas.style.visibility = visibility
      if (!onScreen || !s.w) return

      // Draw only when something changes: scroll, layout, cursor or grains.
      const now = performance.now()
      updateTrail(now)
      const b = build.get()
      if (v === lastV && b === lastBuild && !live.current.dirty && !moving && !trail.count && !wasTrailing) return
      lastV = v
      lastBuild = b
      live.current.dirty = false
      wasTrailing = trail.count > 0
      scene.resize(s.w, s.h, Math.min(window.devicePixelRatio || 1, 2))
      canvasTop = canvas.getBoundingClientRect().top
      const frames = v > 0.1 && (b < 1 || v < BUILD.AT) ? framesNow() : []
      const pictures = cells.flatMap((c, i) => (c.isProfile ? photosOf(c, v, now) : pictureOf(c, i, v, now, frames) ?? []))
      moving = loaded.size < new Set(images).size || pictures.some((p) => p.fill < 1 && !(p.route.kind === 'frames' && p.form <= 0))
      // The page bends once it has finished building.
      const bent = page.update(live.current.keepPhoto && b >= 1 && leave.get() <= 0 ? trail : STILL, canvasTop)
      scene.draw([...pictures, ...bent.pictures], bent.outlines, trail, (now - start) / 1000)
    }
    // After Framer has moved the tiles for this frame.
    frame.postRender(render, true)

    return () => {
      gone = true
      offLeave()
      cancelFrame(render)
      window.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('webglcontextlost', onLost)
      page.dispose()
      scene.dispose()
    }
  }, [images, profileIndex, raw, build, leave, tileRef, onUnavailable])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none"
      style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100vh', zIndex: 6, visibility: 'hidden' }}
    />
  )
}
