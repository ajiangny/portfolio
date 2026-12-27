/**
 * ArtWall.tsx — the About art wall, drawn on one canvas (wallScene.ts)
 *
 * As the Hero's ink floods the screen, bone grains fall out of it and gather
 * into the pictures: the profile first, then ring by ring. They stay in 1-bit dots;
 * the real picture opens round a mouse over it, or a finger, and the dots are quick
 * to come back. Further on, the pictures come apart again and their grains
 * draw the outlines of the About tiles; each outline thins out as its real tile
 * arrives. The photo sets off early, crossing as grains to re-form in its own tile.
 * Scrubbed by scroll, so it runs both ways.
 *
 * At rest the pictures float a little, the outer ones more. The wall leans with the
 * cursor, and the picture under it comes forward (floatOf in wallLayout.ts).
 *
 * Moving a mouse over the pictures drags them like wet ink, and their colours
 * part. On desktop this layer keeps drawing the photo in its tile for the
 * rest of About, so it bends there too, with the tiles' outlines and the page's
 * other pictures (pageWarp.ts); phones hand over to the tile's <img>.
 *
 * The canvas stays fixed to the screen until About has pinned, which lets the
 * pictures form before the section itself has scrolled into place.
 */
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { frame, cancelFrame, type MotionValue } from 'framer-motion'
import { bare, fitW, floatOf, layoutWall, restless, through, BUILD, FORM_LEN, LEAVE_LEN, PHOTO, WALL_FOOT_PX, WALL_NAV_PX, type Bare, type WallCell } from './wallLayout'
import { readTone, type Tone } from './wallTone'
import { createPageWarp } from './pageWarp'
import { ditherTo } from '../style/ditherMask'
import { BREAK_LEN, broken } from '../projects/arrival'
import { createCursorTrail } from '../style/cursorTrail'
import { createWallScene, type Frame, type Picture, type Trail } from './wallScene'

const DRIFT_END = 0.15   // progress at which the pictures stop drifting apart
const FIXED_UNTIL = 0.3  // anywhere while About is pinned; the swap is unseen
const LOAD_S = 0.8       // a picture that arrives late still forms, over this

const TOUCH_MS = 1400    // a picture stays bare after a finger has left it
const RAGGED = 90        // px, as in wallScene.ts

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

const STILL: Trail = { data: new Float32Array(0), count: 0 }

interface Props {
  images: string[]
  cols: number
  profileIndex: number
  /** An upright phone's wall. */
  tall: boolean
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
  /** PHOTO_FOCUS in wallLayout.ts. */
  photoFocus: number
  onUnavailable: () => void
}

export default function ArtWall({ images, cols, profileIndex, tall, raw, build, leave, tileRef, keepPhoto, photoFocus, onUnavailable }: Props) {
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
    const l = layoutWall(images, cols, profileIndex, size.w * fitW(tall), size.h - WALL_NAV_PX - WALL_FOOT_PX, tall)
    const left = (size.w - l.width) / 2
    const top = WALL_NAV_PX + (size.h - WALL_NAV_PX - WALL_FOOT_PX - l.height) / 2
    return l.cells.map((c) => ({ ...c, x: c.x + left, y: c.y + top })).sort((a, b) => a.z - b.z)
  }, [images, cols, profileIndex, tall, size])

  // The loop reads the latest layout without tearing the GL scene down.
  const live = useRef({ wall, keepPhoto, photoFocus, size, dirty: true })
  useEffect(() => { live.current = { wall, keepPhoto, photoFocus, size, dirty: true } }, [wall, keepPhoto, photoFocus, size])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const scene = createWallScene(canvas)
    if (!scene) { onUnavailable(); return }
    const onLost = () => onUnavailable()
    canvas.addEventListener('webglcontextlost', onLost)

    // ── Pictures ──
    const loaded = new Map<string, { texture: WebGLTexture; ratio: number; at: number; tone: Tone }>()
    let gone = false
    images.forEach(async (src, i) => {
      const img = new Image()
      img.src = src
      try {
        await img.decode()
        const h = Math.min(img.naturalHeight, i === profileIndex ? 1100 : 720)
        const bitmap = await createImageBitmap(img, { resizeHeight: h, resizeWidth: Math.round(h * img.naturalWidth / img.naturalHeight), resizeQuality: 'high' })
        const texture = gone ? null : scene.upload(bitmap)
        const tone = readTone(bitmap)
        bitmap.close()
        if (texture) loaded.set(src, { tone, texture, ratio: img.naturalWidth / img.naturalHeight, at: performance.now() })
      } catch { /* a missing picture leaves its place empty */ }
    })

    const cursor = createCursorTrail(() => (canvas.style.visibility === 'hidden' ? null : canvas.getBoundingClientRect().top))
    const trail = cursor.trail

    // ── Drawing ──
    // The tiles, measured live: on phones they scroll.
    let canvasTop = 0 // off the screen's top once About scrolls away
    const NOWHERE: Frame = { x: 0, y: 0, w: 0, h: 0, hold: 0 }
    const root = canvas.closest<HTMLElement>('#about')!
    const tiles = [...root.querySelectorAll<HTMLElement>('[data-frame]')]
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

    // How it floats: the cursor, followed softly, and how far each picture has come forward.
    const mouse = { x: 0, y: 0, on: false }
    const lean = { x: 0, y: 0 }
    const near = new Map<number, number>()
    const keyOf = (c: WallCell) => c.x * 10000 + c.y
    const onMouse = (e: PointerEvent) => { if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = true } }
    const offMouse = () => { mouse.on = false }
    // A finger has nothing to hover with: the picture it touches opens, and stays so a moment.
    const touch = { x: 0, y: 0, until: 0 }
    const onTouch = (e: PointerEvent) => { if (e.pointerType !== 'mouse') { touch.x = e.clientX; touch.y = e.clientY; touch.until = performance.now() + TOUCH_MS } }
    window.addEventListener('pointerdown', onTouch, { passive: true })
    const bared = new Map<number, Bare & { x: number; y: number }>() // and where it opened, px from the picture's middle
    const uncover = (cells: WallCell[], rests: boolean, now: number, dt: number) => {
      const p = mouse.on ? mouse : now < touch.until ? touch : null
      const over = p && rests ? [...cells].reverse().find((c) => Math.abs(p.x - c.x) < c.w / 2 && Math.abs(p.y - canvasTop - c.y) < c.h / 2) : undefined
      let any = false
      for (const c of cells) {
        const was = bared.get(keyOf(c)) ?? { open: 0, kept: 0, x: 0, y: 0 }
        if (c !== over && !was.kept) continue
        const from = c === over && !was.open && p ? { x: p.x - c.x, y: p.y - canvasTop - c.y } : was
        bared.set(keyOf(c), { x: from.x, y: from.y, ...bare(was, c === over, dt) })
        any = true
      }
      return any
    }
    /** What of it is dots: all, but for what the cursor has opened. */
    const printOf = (c: WallCell) => {
      const b = bared.get(keyOf(c))
      if (!b?.kept) return { x: 0, y: 0, r: -RAGGED, kept: 0 }
      const far = Math.hypot(c.w / 2 + Math.abs(b.x), c.h / 2 + Math.abs(b.y)) * 1.1 + RAGGED
      return { x: b.x, y: b.y, r: (1 - (1 - b.open) ** 2) * far - RAGGED / 2, kept: b.kept }
    }
    window.addEventListener('pointermove', onMouse, { passive: true })
    document.documentElement.addEventListener('pointerleave', offMouse)
    const follow = (cells: WallCell[], w: number, h: number, dt: number) => {
      const soft = 1 - Math.exp(-dt / 0.35)
      lean.x += ((mouse.on ? (mouse.x / w) * 2 - 1 : 0) - lean.x) * soft
      lean.y += ((mouse.on ? (mouse.y / h) * 2 - 1 : 0) - lean.y) * soft
      const over = mouse.on ? [...cells].reverse().find((c) => Math.abs(mouse.x - c.x) < c.w / 2 && Math.abs(mouse.y - canvasTop - c.y) < c.h / 2) : undefined
      for (const c of cells) {
        const was = near.get(keyOf(c)) ?? 0
        near.set(keyOf(c), was + ((c === over ? 1 : 0) - was) * (1 - Math.exp(-dt / 0.16)))
      }
    }
    const afloat = (p: Picture, c: WallCell, v: number, now: number): Picture => {
      const much = restless(v)
      if (much <= 0) return p
      const close = (near.get(keyOf(c)) ?? 0) * much
      const f = floatOf(c, (now - start) / 1000, lean, near.get(keyOf(c)) ?? 0)
      const scale = 1 + (f.scale - 1) * much
      return {
        ...p,
        x: p.x + f.x * much, y: p.y + f.y * much, w: p.w * scale, h: p.h * scale,
        tiltX: p.tiltX + f.tiltX * much * p.fill, tiltY: p.tiltY + f.tiltY * much * p.fill,
        opacity: p.opacity + (1 - p.opacity) * close * 0.8,
      }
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
        tone: tex.tone,
        print: printOf(c),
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
      const look = { tone: tex.tone, texture: tex.texture, ratio: tex.ratio, focus: [0.5, live.current.photoFocus] as [number, number], tiltX: 0, tiltY: 0, opacity: 1 }
      const arrived = clamp01((now - tex.at) / (LOAD_S * 1000))
      const onWall = { x: c.x, y: c.y, w: c.w, h: c.h }
      const broken = through(v, PHOTO.BREAK)
      if (broken <= 0) {
        const t = Math.min(clamp01((v - c.formStart) / FORM_LEN), arrived)
        return t <= 0 ? [] : [{ ...look, ...onWall, print: printOf(c), form: clamp01(t / 0.66), fill: clamp01((t - 0.62) / 0.38), route: { kind: 'ink' }, shadow: c.shadow }]
      }
      const b = tileRef.current?.getBoundingClientRect()
      if (!b) return []
      // Inside the tile's 1px border.
      const inTile = { x: b.left + b.width / 2, y: b.top - canvasTop + b.height / 2, w: b.width - 2, h: b.height - 2 }
      const across = through(v, PHOTO.CROSS)
      const out: Picture[] = []
      if (across < 1) out.push({ ...look, ...onWall, print: printOf(c), form: 1 - across, fill: 1 - broken, route: { kind: 'place', ...inTile }, shadow: c.shadow })
      const fill = through(v, PHOTO.FILL)
      if (across > 0 && (live.current.keepPhoto || fill < 1)) {
        out.push({ ...look, ...inTile, form: Math.min(across, arrived), fill: Math.min(fill, arrived), route: { kind: 'place', ...onWall }, shadow: { y: 0, blur: 1, a: 0 } })
      }
      return out
    }

    // The photo goes from under its dither just before that breaks up.
    const bareAt = (k: number) => broken(k + BREAK_LEN * 0.4, -1)
    const under = (k: number) => { ditherTo(canvas, 1 - bareAt(k)) }
    const offLeave = leave.on('change', under)
    under(leave.get())

    const page = createPageWarp(root, scene)

    let lastV = NaN
    let lastBuild = NaN
    let moving = true
    let wasTrailing = false
    let lastAt = 0
    const start = performance.now()
    const render = () => {
      const { wall: cells, size: s } = live.current
      const v = raw.get()
      const fixed = v < FIXED_UNTIL
      const onScreen = v > -0.12 && bareAt(leave.get()) < 1 && canvas.parentElement!.getBoundingClientRect().bottom > 0
      const position = fixed ? 'fixed' : 'absolute'
      if (canvas.style.position !== position) canvas.style.position = position
      const visibility = onScreen ? 'visible' : 'hidden'
      if (canvas.style.visibility !== visibility) canvas.style.visibility = visibility
      if (!onScreen || !s.w) return

      // Draw only when something changes: scroll, layout, cursor or grains.
      const now = performance.now()
      cursor.update(now)
      const b = build.get()
      const floats = restless(v) > 0
      const dt = Math.min(0.05, (now - lastAt) / 1000)
      if (floats) follow(cells, s.w, s.h, dt)
      const changes = uncover(cells, floats, now, dt)
      lastAt = now
      if (!floats && v === lastV && b === lastBuild && !live.current.dirty && !moving && !changes && !trail.count && !wasTrailing) return
      lastV = v
      lastBuild = b
      live.current.dirty = false
      wasTrailing = trail.count > 0
      scene.resize(s.w, s.h, Math.min(window.devicePixelRatio || 1, 2))
      canvasTop = canvas.getBoundingClientRect().top
      const frames = v > 0.1 && (b < 1 || v < BUILD.AT) ? framesNow() : []
      const pictures = cells.flatMap((c, i) => (c.isProfile ? photosOf(c, v, now) : [pictureOf(c, i, v, now, frames) ?? []].flat()).map((p) => (floats ? afloat(p, c, v, now) : p)))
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
      cursor.dispose()
      window.removeEventListener('pointermove', onMouse)
      window.removeEventListener('pointerdown', onTouch)
      document.documentElement.removeEventListener('pointerleave', offMouse)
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
