/**
 * PrintWall.tsx — the Gallery's wall: straight rows of prints that go on for ever
 *
 * Drag anywhere to move all of it (wallGrid.ts has the places and the glide). The
 * prints are drawn on one canvas with the About wall's scene, so they bend and split
 * along the cursor's path; buttons lie over them for the mouse, keys and screen
 * readers. The page's wheel still scrolls the page; a sideways swipe moves the wall.
 * Left alone, the wall lies round a ball that keeps turning, very slowly, the way it
 * was last thrown. Its middle is in full colour, and towards the rim the prints break
 * into black and white dots. The print under the mouse clears and comes a little nearer, bent as the wall
 * is, and the others step back into the dark. Without WebGL2 the buttons hold plain images instead.
 */
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref, type RefObject } from 'react'
import { frame, cancelFrame, useReducedMotion } from 'framer-motion'
import { createWallScene, type Outline, type Picture, type Trail } from '../about/wallScene'
import { readLights, toned, type Tone } from '../about/wallTone'
import { toneSignal } from '../gradient/toneSignal'
import { createCursorTrail } from '../style/cursorTrail'
import { artworks } from '../../data/galleryData'
import { departureOf, exitOf, fillAt, formAt, outlineAt } from './departure'
import { printLeft } from '../contact/arrival'
import { FAR, boxOn, capped, farOf, flatAt, glide, makeWall, openedAt, placesOf, startOf, towards, type Place, type Vec } from './wallGrid'

const DRIFT = 16         // px/s, as the ball turns by itself
const DRIFT_S = 1        // it gets going, and stops, over this
const SWAY = { BY: 0.4, S: 11 } // radians its way wanders to either side; S: how slowly
const LOOK_S = 1.6       // after the mouse last moved on a print the ball turns on
const DRAG_PX = 5        // moved further than this it is a drag, not a press
const ORB_IN_S = 0.9
const ORB_HELD_S = 0.16  // the same, once it is dragged
const ORB_OUT_S = 0.3
const NEAR = { BY: 9, IN_S: 0.09, OUT_S: 0.18, PRESSED: 0.35 } // the print pointed at: px it grows to each side (gaps are 20)
const DIM = { BY: 0.25, S: 0.22 } // the others, while the mouse is looking
const DOTS_S = 0.25      // for the far prints to break into dots, or clear
const OPEN_S = 0.55
const LOAD_S = 0.6       // a picture that arrives late still forms, over this
const LINE = 0.3         // round the one that is up
const SMALL = 1.12       // a print's dots gather from an area this much larger
const LIGHT = new Set([14, 15, 16, 17, 18, 22, 23]) // where the nav's type has to be ink

const byId = new Map(artworks.map((a) => [a.id, a]))
const ratioOf = (id: number) => byId.get(id)!.w / byId.get(id)!.h
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const smooth = (t: number) => t * t * (3 - 2 * t)

export interface WallHandle {
  /** Brings a print from its place to the middle; then `done`. False if it can't: show it at once. */
  open: (id: number, done: () => void) => boolean
  /** The viewer has the picture up: the wall can let go of its own. */
  shown: () => void
  /** Sends the print that is up back to its place. */
  close: (id: number) => void
}

interface Props {
  ref: Ref<WallHandle>
  /** #gallery */
  section: RefObject<HTMLElement | null>
  /** Something is open, or opening. */
  busy: boolean
  onOpen: (id: number) => void
  /** The first time it is dragged. */
  onMoved: () => void
}

export default function PrintWall({ ref, section, busy, onOpen, onMoved }: Props) {
  const root = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const still = !!useReducedMotion()
  const [plain, setPlain] = useState(false)
  const cells = useMemo(() => makeWall({ w: 1440, h: 900 }, ratioOf).cells, []) // for their order alone
  const live = useRef({ busy, onOpen, onMoved })
  useEffect(() => { live.current = { busy, onOpen, onMoved } }, [busy, onOpen, onMoved])
  const hands = useRef<WallHandle>({ open: () => false, shown: () => {}, close: () => {} })
  useImperativeHandle(ref, () => ({
    open: (id, done) => hands.current.open(id, done),
    shown: () => hands.current.shown(),
    close: (id) => hands.current.close(id),
  }), [])

  useEffect(() => {
    const el = root.current!
    const canvas = canvasRef.current
    const link = live
    const buttons = [...el.querySelectorAll<HTMLElement>('[data-print]')]
    const buttonOf = new Map(buttons.map((b) => [b.dataset.print!, b]))
    let wall = makeWall({ w: el.clientWidth || window.innerWidth, h: el.clientHeight || window.innerHeight }, ratioOf)
    let pos = startOf(wall)
    let was = pos // as last drawn
    let v: Vec = { x: 0, y: 0 }
    let going: { from: Vec; by: Vec; at: number } | null = null
    let held: { id: number; x: number; y: number; start: Vec; grip: Vec; to: Vec; moved: boolean; print: number | null; path: { x: number; y: number; t: number }[] } | null = null
    let touched = false
    let looked = -1e9 // when the mouse last moved on a print
    let mouse: Vec = { x: -1, y: -1 }
    let over = false // the mouse is on the wall
    const near = new Map<string, number>() // prints on their way to the mouse or back, 0..1
    let dim = 0
    let dots = 1 // of the far prints; none while the keys are on the wall or one is up
    let keyed = false // the keys are on a print: it stays put, and flat, until the mouse moves
    let drift = 0 // px/s
    let way = Math.PI // of the drift, radians
    let orb = 0 // how far the wall lies round the ball
    let dirty = true

    // ── Pictures ──
    const scene = still || plain ? null : createWallScene(canvas!)
    if (!scene && !still && !plain) { const id = setTimeout(() => setPlain(true)); return () => clearTimeout(id) }
    const loaded = new Map<number, { texture: WebGLTexture; at: number; tone: Tone; light: (u: number, v: number) => number }>()
    let gone = false
    const load = async () => {
      // One after another: together they would hold the page up.
      const near = placesOf(wall, pos).filter((p) => p.seen).map((p) => p.id)
      for (const id of [...new Set([...near, ...artworks.map((a) => a.id)])]) {
        if (gone) return
        const img = new Image()
        img.src = byId.get(id)!.src
        try {
          await img.decode()
          const h = Math.min(img.naturalHeight, 760)
          const bitmap = await createImageBitmap(img, { resizeHeight: h, resizeWidth: Math.round(h * ratioOf(id)), resizeQuality: 'high' })
          const texture = gone ? null : scene!.upload(bitmap)
          const { tone, at: light } = readLights(bitmap)
          bitmap.close()
          if (texture) loaded.set(id, { texture, tone, light, at: performance.now() })
        } catch { /* a missing picture leaves its frame empty */ }
      }
    }
    const io = new IntersectionObserver(([en]) => { if (en.isIntersecting) { io.disconnect(); if (scene) void load(); else el.dataset.near = '' } }, { rootMargin: '150% 0px' })
    io.observe(section.current!)

    // ── The print that is open, or on its way ──
    let up: { id: number; t: number; way: 1 | -1; from: Place; done?: () => void; hidden: boolean } | null = null
    hands.current = {
      open(id, done) {
        if (!scene || !loaded.has(id)) return false
        const p = placesOf(wall, pos).filter((q) => q.id === id && q.seen).sort((a, b) => Math.abs(a.y + a.h / 2 - wall.view.h / 2) - Math.abs(b.y + b.h / 2 - wall.view.h / 2))[0]
        if (!p) return false
        v = { x: 0, y: 0 }
        up = { id, t: 0, way: 1, from: p, done, hidden: false }
        return true
      },
      shown() { if (up) up.hidden = true },
      close(id) {
        const by = towards(wall, pos, id)
        was = pos = { x: pos.x + by.x, y: pos.y + by.y }
        v = { x: 0, y: 0 }
        dirty = true
        if (!scene || !loaded.has(id)) { up = null; return }
        up = { id, t: 1, way: -1, from: placesOf(wall, pos).find((q) => q.id === id && q.seen)!, hidden: false }
      },
    }

    // ── Dragging ──
    const stop = () => { v = { x: 0, y: 0 }; going = null; drift = 0 }
    const touch = () => { if (!touched) { touched = true; link.current.onMoved() } }
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || link.current.busy) return
      stop()
      keyed = false
      const print = (e.target as Element).closest<HTMLElement>('[data-print]')
      held = { id: e.pointerId, x: e.clientX, y: e.clientY, start: pos, grip: flatAt({ x: e.clientX, y: e.clientY }, orb, wall.view), to: { x: e.clientX, y: e.clientY }, moved: false, print: print ? Number(print.dataset.id) : null, path: [] }
    }
    const onMove = (e: PointerEvent) => {
      // Prints that pass under a mouse that is still don't count.
      if (e.pointerType === 'mouse' && (e.clientX !== mouse.x || e.clientY !== mouse.y)) {
        mouse = { x: e.clientX, y: e.clientY }
        keyed = false
        over = true
        looked = (e.target as Element).closest?.('[data-print]') ? performance.now() : -1e9
      }
      if (!held || held.id !== e.pointerId) return
      const dx = e.clientX - held.x
      const dy = e.clientY - held.y
      if (!held.moved) {
        if (Math.hypot(dx, dy) < DRAG_PX) return
        held.moved = true
        el.setPointerCapture(e.pointerId)
        el.dataset.held = ''
        touch()
      }
      held.to = { x: e.clientX, y: e.clientY }
      held.path.push({ x: e.clientX, y: e.clientY, t: performance.now() })
      if (held.path.length > 12) held.path.shift()
    }
    const onUp = (e: PointerEvent) => {
      if (!held || held.id !== e.pointerId) return
      const drag = held
      held = null
      delete el.dataset.held
      if (e.type === 'pointercancel' || !drag.moved || still) return
      const now = performance.now()
      const recent = drag.path.filter((p) => now - p.t < 90)
      const [a, b] = [recent[0], recent[recent.length - 1]]
      if (a && b.t - a.t > 8) v = capped({ x: ((b.x - a.x) / (b.t - a.t)) * 1000, y: ((b.y - a.y) / (b.t - a.t)) * 1000 })
    }
    // A press opens; the click that ends a drag doesn't. Keys arrive here too.
    let dragged = false
    const onDownAll = () => { dragged = false }
    const onUpAll = () => { if (held?.moved) dragged = true }
    const onClick = (e: MouseEvent) => {
      const print = (e.target as Element).closest<HTMLElement>('[data-print]')
      if (!print || link.current.busy || (dragged && e.detail > 0)) return
      stop()
      link.current.onOpen(Number(print.dataset.id))
    }
    // Sideways on a trackpad. Anything else is the page's.
    const onWheel = (e: WheelEvent) => {
      if (link.current.busy || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return
      e.preventDefault()
      e.stopPropagation()
      stop()
      touch()
      pos = { x: pos.x - e.deltaX, y: pos.y }
    }
    const onFocus = (e: FocusEvent) => {
      const id = (e.target as HTMLElement).dataset.id
      if (!id || !(e.target as Element).matches(':focus-visible')) return
      const by = towards(wall, pos, Number(id))
      keyed = true
      v = { x: 0, y: 0 }
      touch()
      if (still) pos = { x: pos.x + by.x, y: pos.y + by.y }
      else going = { from: pos, by, at: performance.now() }
    }
    el.addEventListener('pointerdown', onDownAll, true)
    el.addEventListener('pointerup', onUpAll, true)
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointercancel', onUp)
    el.addEventListener('click', onClick)
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('focusin', onFocus)
    const onBlur = () => { keyed = false }
    el.addEventListener('focusout', onBlur)
    const onLeave = () => { looked = -1e9; over = false }
    el.addEventListener('pointerleave', onLeave)

    const ro = new ResizeObserver(() => {
      const old = wall
      wall = makeWall({ w: el.clientWidth, h: el.clientHeight }, ratioOf)
      pos = { x: (pos.x / old.w) * wall.w, y: (pos.y / old.tall) * wall.tall }
      was = pos
      dirty = true
    })
    ro.observe(el)

    // ── Drawing ──
    const cursor = createCursorTrail(() => (el.style.visibility === 'hidden' ? null : el.getBoundingClientRect().top))
    const trail: Trail = cursor.trail
    let lastK = NaN
    let lastOrb = 0
    let last = performance.now()
    let settled = false
    // For the nav's type over it: the middle of a few points, so half on a print counts as half.
    let shown = false
    const behind = (box: { left: number; top: number; width: number; height: number }) => {
      if (!shown || up) return null
      const places = placesOf(wall, pos).filter((p) => p.seen)
      let sum = 0
      for (let i = 0; i < 15; i++) {
        const at = { x: box.left + (box.width * ((i % 5) + 0.5)) / 5, y: box.top + (box.height * (0.25 + Math.floor(i / 5) * 0.25)) }
        const q = flatAt(at, orb, wall.view)
        const p = places.find((r) => q.x >= r.x && q.x <= r.x + r.w && q.y >= r.y && q.y <= r.y + r.h)
        const tex = p && loaded.get(p.id)
        if (!p || !tex) continue // the dark between them
        const l = tex.light((q.x - p.x) / p.w, (q.y - p.y) / p.h)
        const far = Math.hypot(at.x - wall.view.w / 2, at.y - wall.view.h / 2) / (Math.hypot(wall.view.w, wall.view.h) / 2)
        sum += (dots * far > (FAR[0] + FAR[1]) / 2 ? toned(l, tex.tone) : l) * (1 - 0.2 * orb)
      }
      return sum / 15
    }
    if (scene) toneSignal.wall = behind
    const render = () => {
      const now = performance.now()
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const box = section.current!.getBoundingClientRect()
      const k = departureOf(box, false)
      const exit = exitOf(box, false)
      const on = k > 0 && exit < 1
      const seen = on ? 'visible' : 'hidden'
      if (el.style.visibility !== seen) { el.style.visibility = seen; dirty = true }
      if (!on) { v = { x: 0, y: 0 }; drift = orb = dim = 0; shown = false; near.clear(); return }
      const ready = k > 0.97 && exit < 0.3
      shown = k > 0.9 && exit <= 0.1
      el.style.pointerEvents = ready ? 'auto' : 'none'

      // Where the wall is
      const alone = !still && !up && !keyed && !link.current.busy && k > 0.995 && exit <= 0
      const turns = alone && !held && !going && !v.x && !v.y && now - looked > LOOK_S * 1000
      drift += ((turns ? DRIFT : 0) - drift) * (1 - Math.exp(-dt / DRIFT_S))
      if (!turns && drift < 0.2) drift = 0
      if (going) {
        const t = Math.min(1, (now - going.at) / 450)
        const e = 1 - (1 - t) ** 3
        pos = { x: going.from.x + going.by.x * e, y: going.from.y + going.by.y * e }
        if (t === 1) going = null
      } else if (!held && (v.x || v.y)) {
        way = Math.atan2(v.y, v.x)
        const g = glide(v, dt)
        v = g.v
        pos = { x: pos.x + g.by.x, y: pos.y + g.by.y }
      } else if (!held && drift && !up && !link.current.busy) {
        const to = way + SWAY.BY * Math.sin(now / 1000 / SWAY.S)
        pos = { x: pos.x + Math.cos(to) * drift * dt, y: pos.y + Math.sin(to) * drift * dt }
      }
      const round = scene && (alone || held?.moved) ? 1 : 0
      orb += (round - orb) * (1 - Math.exp(-dt / (!round ? ORB_OUT_S : held?.moved ? ORB_HELD_S : ORB_IN_S)))
      if (Math.abs(round - orb) < 0.002) orb = round
      trail.orb = orb
      // What was picked up stays under the hand, however far it has curved.
      if (held?.moved) {
        const b = flatAt(held.to, orb, wall.view)
        pos = { x: held.start.x + b.x - held.grip.x, y: held.start.y + b.y - held.grip.y }
      }
      cursor.update(now)

      if (up) {
        up.t = clamp01(up.t + (up.way * dt) / OPEN_S)
        if (up.way === 1 && up.t === 1 && up.done) { up.done(); up.done = undefined }
      }
      const places = placesOf(wall, pos)
      // Which print the mouse is on: asked of the curve itself, not of the buttons' boxes.
      let easing = false
      if (scene) {
        const m = over && ready && !up && !keyed && !held?.moved && !link.current.busy ? flatAt(mouse, orb, wall.view) : null
        const on = m && places.find((p) => p.seen && m.x >= p.x && m.x <= p.x + p.w && m.y >= p.y && m.y <= p.y + p.h)
        const key = on ? `${on.id}-${on.copy}` : ''
        if (key && !near.has(key)) near.set(key, 0)
        for (const [id, n] of near) {
          const to = id !== key ? 0 : held ? NEAR.PRESSED : 1
          const next = n + (to - n) * (1 - Math.exp(-dt / (to > n ? NEAR.IN_S : NEAR.OUT_S)))
          if (n !== to) easing = true
          if (Math.abs(to - next) > 0.004) near.set(id, next)
          else if (to) near.set(id, to)
          else near.delete(id)
        }
        const to = on && now - looked < LOOK_S * 1000 ? 1 : 0
        if (dim !== to) easing = true
        dim += (to - dim) * (1 - Math.exp(-dt / DIM.S))
        if (Math.abs(to - dim) < 0.004) dim = to
        const dotted = up || keyed || link.current.busy ? 0 : 1
        if (dots !== dotted) easing = true
        dots += (dotted - dots) * (1 - Math.exp(-dt / DOTS_S))
        if (Math.abs(dotted - dots) < 0.004) dots = dotted
      }
      const moved = pos !== was
      was = pos
      if (!moved && !dirty && k === lastK && !up && !trail.count && orb === lastOrb && !easing && settled && exit <= 0) return
      const relaid = moved || dirty || orb !== lastOrb
      lastOrb = orb
      dirty = false
      lastK = k

      if (relaid) {
        for (const [i, p] of places.entries()) {
          // The button keys can reach is always the one on screen.
          const swap = places[i ^ 1].seen !== p.seen && places[i - p.copy + 1].seen
          const copy = swap ? 1 - p.copy : p.copy
          const b = buttonOf.get(`${p.id}-${copy}`)!
          b.style.display = p.seen || !copy ? '' : 'none'
          if (b.style.display) continue
          b.style.width = `${p.w}px`
          b.style.height = `${p.h}px`
          const on = boxOn(p, orb, wall.view)
          b.style.transform = `translate(${on.x}px, ${on.y}px) scale(${on.w / p.w}, ${on.h / p.h})`
        }
      }
      if (!scene) {
        el.style.opacity = String(Math.min(clamp01((k - 0.55) / 0.4), clamp01(1 - exit / 0.4)))
        settled = k >= 1
        return
      }

      const apart = up ? smooth(up.t) : 0 // the others, while one is up
      settled = loaded.size === artworks.length && (!up || up.hidden)
      const pictures: Picture[] = []
      const nearest: Picture[] = [] // drawn over the rest
      const outlines: Outline[] = []
      const none = { y: 0, blur: 1, a: 0 }
      const look = { focus: [0.5, 0.5] as [number, number], tiltX: 0, tiltY: 0, opacity: 1, shadow: none }
      for (const p of places) {
        if (!p.seen) continue
        const mine = up?.id === p.id && up.from.copy === p.copy
        const close = smooth(near.get(`${p.id}-${p.copy}`) ?? 0)
        const grow = 1 + (2 * NEAR.BY * close) / Math.max(p.w, p.h)
        const far = farOf(p, wall.view)
        const at = { x: p.x + p.w / 2, y: p.y + p.h / 2 }
        const left = printLeft(exit, at.y / wall.view.h)
        const line = Math.min(outlineAt(k, far), left.line) * (1 - clamp01(apart * 1.4)) * (1 - clamp01(orb * 4))
        if (line > 0) outlines.push({ ...at, w: p.w, h: p.h, alpha: line })
        const tex = loaded.get(p.id)
        if (!tex || mine) continue
        const late = clamp01((now - tex.at) / (LOAD_S * 1000))
        if (late < 1) settled = false
        const form = Math.min(formAt(k, far), left.form, clamp01(late / 0.6), clamp01((1 - apart) / 0.6))
        const fill = Math.min(fillAt(k, far), left.fill, clamp01((late - 0.4) / 0.6), clamp01((1 - apart - 0.4) / 0.6))
        if (form <= 0) continue
        const one: Picture = { ...look, ...at, w: p.w * grow, h: p.h * grow, dim: DIM.BY * dim * (1 - close), far: dots * (1 - close), tone: tex.tone, texture: tex.texture, ratio: ratioOf(p.id), form, fill, route: { kind: 'place', ...at, w: p.w * SMALL, h: p.h * SMALL } }
        if (close) nearest.push(one)
        else pictures.push(one)
      }
      pictures.push(...nearest)
      if (up && !up.hidden) {
        const a = up.from
        const b = openedAt(ratioOf(up.id), byId.get(up.id)!.h, wall.view)
        const t = smooth(up.t)
        const mix = (m: number, n: number) => m + (n - m) * t
        const grow = 1 + (2 * NEAR.BY * smooth(near.get(`${a.id}-${a.copy}`) ?? 0)) / Math.max(a.w, a.h) // still going back
        const [w, h] = [mix(a.w, b.w) * grow, mix(a.h, b.h) * grow]
        const at = { x: mix(a.x + a.w / 2, b.x + b.w / 2), y: mix(a.y + a.h / 2, b.y + b.h / 2) }
        pictures.push({ ...look, ...at, w, h, texture: loaded.get(up.id)!.texture, ratio: ratioOf(up.id), form: 1, fill: 1, route: { kind: 'ink' } })
        outlines.push({ ...at, w, h, alpha: LINE })
      }
      if (up && up.way === -1 && up.t === 0) { up = null; dirty = true }
      scene.resize(wall.view.w, wall.view.h, Math.min(window.devicePixelRatio || 1, 2))
      scene.draw(pictures, outlines, trail, now / 1000)
    }
    frame.postRender(render, true)

    return () => {
      gone = true
      if (toneSignal.wall === behind) toneSignal.wall = null
      cancelFrame(render)
      io.disconnect()
      ro.disconnect()
      cursor.dispose()
      el.removeEventListener('pointerdown', onDownAll, true)
      el.removeEventListener('pointerup', onUpAll, true)
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onUp)
      el.removeEventListener('click', onClick)
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('focusin', onFocus)
      el.removeEventListener('focusout', onBlur)
      el.removeEventListener('pointerleave', onLeave)
      scene?.dispose()
    }
  }, [section, still, plain])

  const images = still || plain
  return (
    <div ref={root} className="wall" data-plain={images || undefined} inert={busy} style={{ visibility: 'hidden' }}>
      <canvas key={String(images)} ref={canvasRef} aria-hidden="true" />
      <div role="group" aria-label="Artwork. Drag to look around.">
        {cells.flatMap(({ id }) => [0, 1].map((copy) => (
          <button
            key={`${id}-${copy}`}
            type="button"
            data-print={`${id}-${copy}`}
            data-id={id}
            data-cursor-pill={images ? 'frame' : undefined}
            data-nav-tone={LIGHT.has(id) ? 'light' : 'dark'}
            aria-hidden={copy === 1 || undefined}
            tabIndex={copy === 1 ? -1 : undefined}
            aria-label={byId.get(id)!.title}
          >
            {images && <img src={byId.get(id)!.src} alt="" loading="lazy" draggable={false} />}
          </button>
        )))}
      </div>
    </div>
  )
}
