/**
 * Dogs.tsx — Chanel (tall) and Coco (small), in About and Contact
 *
 * One layer over the frames with both dogs on it. Once the page is there they
 * gather out of dots (dogDust.ts), and come apart again before it goes. In
 * between they roam their frame and leap from one to another. Drag one to pick it up and put it in another frame, click it for its trick.
 * dogBrain.ts decides where they are, this draws it.
 *
 * The art is eight-frame sheets in /public/animation/<dog>, facing right, with
 * the feet on the lowest row. Frames are stepped by a CSS animation, so a dog
 * standing still costs no DOM writes (which would make Safari flicker).
 */
import { useEffect, useRef, type RefObject } from 'react'
import { useReducedMotion } from 'framer-motion'
import { createDust, type Dust } from './dogDust'
import {
  arrive, carry, grab, lost, makeDog, makeFrame, moveFrame, nudge, release, step, trick, vanish,
  type Box, type Mode, type World,
} from './dogBrain'

const FRAMES = 8
const SHEETS = { idle: 5, walk: 10, run: 14, bark: 10, drag: 9, trick: 9 } // frames a second
type Sheet = keyof typeof SHEETS
const SHEET_OF: Record<Mode, Sheet> = {
  away: 'idle', idle: 'idle', land: 'idle', walk: 'walk', run: 'run', crouch: 'idle', leap: 'run',
  bark: 'bark', trick: 'trick', held: 'drag', fall: 'drag',
}

// In the art's own pixels: a frame, the body's middle, and where it is held.
interface Breed {
  id: 'chanel' | 'coco'
  name: string
  w: number; h: number; mid: number; grip: number
  body: { w: number; h: number }
  walk: number; run: number // a second
  trickW: number; trickS: number
}
const DOGS: Breed[] = [
  { id: 'chanel', name: 'Chanel', w: 80, h: 76, mid: 42, grip: 14, body: { w: 36, h: 62 }, walk: 34, run: 105, trickW: 144, trickS: 2.6 },
  { id: 'coco', name: 'Coco', w: 64, h: 61, mid: 32, grip: 20, body: { w: 32, h: 40 }, walk: 25, run: 95, trickW: 64, trickS: 1.8 },
]
const FORM_S = 0.95
const FADE_S = 0.5
const APART_S = 0.4     // Coco after Chanel
const DRAG_PX = 6       // less than this is a click

/** in: here. out: come apart. wait: stay as you are. hide: gone, unseen. */
export type Cue = 'in' | 'wait' | 'out' | 'hide'

interface DogsProps {
  /** The boxes the dogs can live in; the first is where they start. */
  frames: () => HTMLElement[]
  cue: () => Cue
  /** Size of a pixel of the art, before rounding to the screen's own. */
  scale: number
  layerRef: RefObject<HTMLDivElement | null>
}

export default function Dogs({ frames, cue, scale, layerRef }: DogsProps) {
  const still = !!useReducedMotion()
  const live = useRef({ frames, cue })
  useEffect(() => { live.current = { frames, cue } }, [frames, cue])

  useEffect(() => {
    const layer = layerRef.current
    if (!layer) return
    const buttons = [...layer.querySelectorAll<HTMLButtonElement>('.dog')]
    const dpr = window.devicePixelRatio || 1
    const px = Math.max(1, Math.round(scale * dpr)) / dpr
    const tall = DOGS[0].body.h * px

    let world: World | null = null
    let firstId = ''
    const measure = () => {
      const at = layer.getBoundingClientRect()
      const box = (el: Element, id = ''): Box => {
        const r = el.getBoundingClientRect()
        return { id, x0: r.left - at.left, x1: r.right - at.left, top: r.top - at.top, bottom: r.bottom - at.top }
      }
      const list = live.current.frames()
      if (!list.length || !at.width) return
      const links = list.flatMap((el) => [...el.querySelectorAll('a, button:not(.dog), input, [role="slider"], [data-cursor-pill]')].map((l) => box(l)))
      world = {
        tall, view: [-at.top, window.innerHeight - at.top],
        frames: list.map((el, i) => {
          const ledge = el.querySelector('[data-floor]')
          return makeFrame(box(el, String(i)), links, tall, ledge ? box(ledge) : undefined)
        }),
      }
      firstId = world.frames[0].id
    }
    measure()

    const dogs = DOGS.map((b, i) => {
      const el = buttons[i]
      const pose = el.querySelector<HTMLElement>('.dog-pose')!
      const strips = Object.fromEntries([...el.querySelectorAll<HTMLElement>('[data-sheet]')].map((s) => [s.dataset.sheet, s])) as Record<Sheet, HTMLElement>
      el.style.width = `${b.body.w * px}px`
      el.style.height = `${b.body.h * px}px`
      for (const [name, s] of Object.entries(strips)) {
        const w = (name === 'trick' ? b.trickW : b.w) * px
        s.style.width = `${w}px`
        s.style.height = `${b.h * px}px`
        s.style.left = `${(b.body.w / 2 - b.mid) * px}px`
        const strip = s.firstElementChild as HTMLElement
        strip.style.width = `${w * FRAMES}px`
      }
      return {
        b, el, pose, strips,
        d: makeDog((b.body.w / 2) * px, b.walk * px, b.run * px, b.trickS, firstId),
        hand: null as { id: number; x: number; y: number; moved: boolean } | null,
        dust: createDust(el.querySelector('canvas')!, b, px) as Dust,
        solid: 0, // 0 = dots gone, 1 = all there
        going: false, met: false, wait: 0, shown: '', at: '', posed: '',
      }
    })
    type Pet = (typeof dogs)[number]
    const other = (p: Pet) => dogs[p === dogs[0] ? 1 : 0]

    // ── Hands ────────────────────────────────────────────────────────────
    const letGo = (p: Pet) => {
      p.hand = null
      p.el.removeAttribute('data-cursor-hold')
      p.el.setAttribute('data-cursor-label', p.b.name)
      p.el.style.zIndex = ''
      document.documentElement.classList.remove('holding-dog')
      if (p.d.mode !== 'held' || !world) return
      if (still) { p.d.vx = p.d.vy = 0 }
      release(p.d, world)
    }
    const off = new AbortController()
    const on = { signal: off.signal }
    for (const p of dogs) {
      p.el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || p.hand || p.solid < 1) return
        p.el.setPointerCapture(e.pointerId)
        p.hand = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }
      }, on)
      p.el.addEventListener('pointermove', (e) => {
        if (p.hand?.id !== e.pointerId) return
        if (!p.hand.moved) {
          if (Math.hypot(e.clientX - p.hand.x, e.clientY - p.hand.y) < DRAG_PX) return
          p.hand.moved = true
          grab(p.d)
          p.el.style.zIndex = '2'
          p.el.removeAttribute('data-cursor-label')
          p.el.setAttribute('data-cursor-hold', '')
          document.documentElement.classList.add('holding-dog')
        }
        p.hand.x = e.clientX
        p.hand.y = e.clientY
      }, on)
      p.el.addEventListener('pointerup', (e) => {
        if (p.hand?.id !== e.pointerId) return
        const clicked = !p.hand.moved
        letGo(p)
        if (clicked) trick(p.d)
      }, on)
      p.el.addEventListener('lostpointercapture', () => { if (p.hand) letGo(p) }, on)
      p.el.addEventListener('dragstart', (e) => e.preventDefault(), on)
      p.el.addEventListener('click', (e) => { if (e.detail === 0) trick(p.d) }, on) // keyboard
      p.el.addEventListener('keydown', (e) => {
        if (!world) return
        if (e.key === 'ArrowLeft') nudge(p.d, world, -1)
        else if (e.key === 'ArrowRight') nudge(p.d, world, 1)
        else if (e.key === 'ArrowUp') moveFrame(p.d, other(p).d, world, -1, Math.random)
        else if (e.key === 'ArrowDown') moveFrame(p.d, other(p).d, world, 1, Math.random)
        else return
        e.preventDefault()
      }, on)
    }

    /** Which of the eight frames a sheet is on. */
    const frameOf = (s: HTMLElement) => {
      const at = s.firstElementChild?.getAnimations()[0]?.effect?.getComputedTiming().progress
      return Math.min(FRAMES - 1, Math.floor((at ?? 0) * FRAMES))
    }

    // ── Drawing ──────────────────────────────────────────────────────────
    const draw = (p: Pet) => {
      const { d, b } = p
      const away = d.mode === 'away' || p.solid <= 0
      const whole = p.solid >= 1
      const sheet = SHEET_OF[d.mode]
      const shown = away ? '' : `${sheet} ${whole}`
      if (shown !== p.shown) {
        // The dots start from the frame that was showing.
        if (!away && !whole) p.dust.pose(sheet, frameOf(p.strips[sheet]))
        p.shown = shown
        p.el.style.visibility = away ? 'hidden' : 'visible'
        for (const [name, s] of Object.entries(p.strips)) {
          const now = whole && name === sheet
          s.style.visibility = now ? 'inherit' : 'hidden'
          const strip = s.firstElementChild as HTMLElement
          strip.style.animation = now && !still ? `dog-sheet ${(FRAMES / SHEETS[sheet]).toFixed(3)}s steps(${FRAMES}) infinite` : 'none'
          if (still) strip.style.transform = name === 'trick' ? 'translateX(-25%)' : ''
        }
      }
      p.dust.draw(away || whole ? null : p.solid)
      if (away) return
      const snap = (v: number) => Math.round(v * dpr) / dpr
      const at = `translate(${snap(d.x - (b.body.w / 2) * px)}px, ${snap(d.y - b.body.h * px)}px)`
      if (at !== p.at) { p.at = at; p.el.style.transform = at }
      const sq = d.squash * d.squash
      const posed = `${d.swing ? `rotate(${d.swing.toFixed(3)}rad) ` : ''}scale(${(d.face * (1 + sq * 0.12)).toFixed(3)}, ${(1 - sq * 0.16).toFixed(3)})`
      if (posed !== p.posed) {
        p.posed = posed
        p.pose.style.transform = posed
        p.pose.style.transformOrigin = d.mode === 'held' || d.swing ? `50% ${(b.body.h - b.h + b.grip) * px}px` : '50% 100%'
      }
    }

    // ── Coming, going and everything between ─────────────────────────────
    let raf = 0
    let last = 0
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      if (!world) { measure(); return }
      const w = world
      const at = layer.getBoundingClientRect() // moves as phones pan the tiles
      w.view = [-at.top, window.innerHeight - at.top]
      const c = live.current.cue()
      dogs.forEach((p, i) => {
        const { d } = p
        const o = other(p).d
        if (c === 'hide') {
          if (p.hand) letGo(p)
          p.solid = 0
          vanish(d)
        }
        // Scrolled past: it comes apart, to turn up where the visitor is now.
        p.going = d.mode !== 'away' && c !== 'wait' ? c === 'out' || (d.mode !== 'held' && lost(d, w)) : p.going
        if (p.going) {
          if (p.hand) letGo(p)
          p.wait = 0
          p.solid = still ? 0 : Math.max(0, p.solid - dt / FADE_S)
          if (p.solid <= 0) { vanish(d); p.going = false }
        } else if (c === 'in' && d.mode === 'away') {
          // One after the other.
          if (still || i === 0 || (p.wait += dt) > APART_S) {
            const f = w.frames.find((g) => g.id === d.home) ?? w.frames[0]
            if (arrive(d, o, w, Math.random, p.met ? undefined : f.lo + d.half * (i === 0 ? 3.7 : 1.2))) {
              d.greets = !p.met && i === 1 && !still
              p.met = true
              p.wait = 0
            }
          }
        }
        if (d.mode !== 'away' && !p.going && p.solid < 1) p.solid = still ? 1 : Math.min(1, p.solid + dt / FORM_S)

        if (p.hand?.moved && d.mode === 'held') {
          carry(d, p.hand.x - at.left, p.hand.y - at.top + (p.b.h - p.b.grip - 6) * px, dt)
          if (still) d.swing = d.swingV = 0
        }
        if (p.solid < 1) { /* holds still while it is dots */ }
        else if (still && (d.mode === 'idle' || d.mode === 'bark')) { d.left = 9; d.mode = 'idle' } // moved, but never moving
        else if (still && d.mode === 'fall') { while ((d.mode as Mode) === 'fall') step(d, o, w, 1 / 60, Math.random); d.squash = 0; d.mode = 'idle' }
        else step(d, o, w, dt, Math.random)
        draw(p)
      })
    }
    // Only while the layer is on screen.
    const start = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame) } }
    const stop = () => { cancelAnimationFrame(raf); raf = 0 }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { measure(); start() } else stop() })
    io.observe(layer)
    const ro = new ResizeObserver(measure)
    ro.observe(layer)
    for (const el of live.current.frames()) ro.observe(el)

    return () => {
      stop()
      io.disconnect()
      ro.disconnect()
      off.abort()
      document.documentElement.classList.remove('holding-dog')
    }
  }, [scale, still, layerRef])

  return DOGS.map((b) => (
    <button
      key={b.id}
      type="button"
      className="dog"
      aria-label={`${b.name} the dog. Enter for a trick, arrow keys to move`}
      data-cursor-label={b.name}
    >
      <span className="dog-pose">
        {(Object.keys(SHEETS) as Sheet[]).map((s) => (
          <span key={s} data-sheet={s}><i style={{ backgroundImage: `url(/animation/${b.id}/${s}.png)` }} /></span>
        ))}
        <canvas />
      </span>
    </button>
  ))
}
