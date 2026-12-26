/**
 * CampCanvas.tsx — runs the camp (campScene.ts): the light, the sparks, the cursor
 *
 * Only draws while Contact is on screen. The cursor bends it and draws sparks from
 * the fire when it comes near; at night it draws in the stars (stars.ts). Reduced motion: one still picture. No WebGL2: a saved one.
 */
import { useEffect, useImperativeHandle, useRef, useState, type Ref, type RefObject } from 'react'
import { cancelFrame, frame, useReducedMotion } from 'framer-motion'
import type { Shade } from '../about/Dogs'
import type { Fire } from '../about/dogLight'
import { TRAIL_MAX, type Trail } from '../about/wallScene'
import { createCursorTrail } from '../style/cursorTrail'
import { DOT } from '../style/dither'
import { contactAt, fireLit } from './arrival'
import { campOf } from './campLayout'
import { campLook, campNow, keepNight } from './campNow'
import { createCampScene, inDots, type Box, type CampScene } from './campScene'

const NEAR = 110       // px from the fire at which the cursor stirs it
const LEAN_S = 0.35
const CLEAR = 7        // dots kept free round the words

export interface CampHandle {
  flare: () => void
  /** Where its dots are, for the ones on their way (CampFall.tsx); a new array when they move. */
  dots: () => Float32Array | null
  /** For what it shines on, in px of the screen it is on. */
  fire: () => Fire | null
  /** What stands in its light. */
  shade: (dogs: Shade[]) => void
}
interface Props {
  ref: Ref<CampHandle>
  /** #contact */
  section: RefObject<HTMLElement | null>
  words: RefObject<HTMLElement | null>
}

export default function CampCanvas({ ref, section, words }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const scene = useRef<CampScene | null>(null)
  const dots = useRef<Float32Array | null>(null)
  const light = useRef<{ x: number; y: number } | null>(null)
  const still = !!useReducedMotion()
  const [plain, setPlain] = useState(false)
  const shades = useRef<Shade[]>([])
  const moved = useRef(false)
  useImperativeHandle(ref, () => ({
    shade: (dogs) => {
      moved.current ||= dogs.some((d, i) => d.x !== shades.current[i]?.x || d.solid !== shades.current[i]?.solid)
      shades.current = dogs
    },
    flare: () => scene.current?.flare(70, 1), dots: () => dots.current, fire: () => {
      const { eve, day } = campLook()
      return light.current ? { ...light.current, power: (scene.current?.power() ?? 0.95) * (0.3 + 0.7 * eve), day: day * (1 - 0.75 * eve) } : null
    } }), [])

  useEffect(() => {
    if (plain) return
    const canvas = canvasRef.current!
    const made = createCampScene(canvas)
    if (!made) {
      keepNight()
      const { light: at } = campOf({ w: document.documentElement.clientWidth, h: window.innerHeight })
      light.current = { x: at.x * DOT, y: at.y * DOT }
      const id = setTimeout(() => setPlain(true))
      return () => clearTimeout(id)
    }
    scene.current = made
    const view = () => ({ w: document.documentElement.clientWidth, h: canvas.parentElement!.clientHeight || window.innerHeight })
    let camp = campOf(view())
    let box = { x0: 0, y0: 0, x1: 0, y1: 0 }
    let text: Box[] = []
    let drawn = NaN
    const measure = () => {
      camp = campOf(view())
      light.current = { x: camp.light.x * DOT, y: camp.light.y * DOT }
      canvas.style.width = `${camp.w * DOT}px`
      canvas.style.height = `${camp.h * DOT}px`
      const at = canvas.parentElement!.getBoundingClientRect()
      const r = words.current!.getBoundingClientRect()
      box = { x0: (r.left - at.left) / DOT - CLEAR, y0: (r.top - at.top) / DOT - CLEAR, x1: (r.right - at.left) / DOT + CLEAR, y1: (r.bottom - at.top) / DOT + CLEAR }
      text = [...words.current!.querySelectorAll('h2, a, button, .contact-now')].map((el) => {
        const line = document.createRange()
        line.selectNodeContents(el)
        const t = line.getBoundingClientRect()
        return { x0: (t.left - at.left) / DOT, y0: (t.top - at.top) / DOT, x1: (t.right - at.left) / DOT, y1: (t.bottom - at.top) / DOT }
      })
      drawn = NaN
      dots.current = null
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(canvas.parentElement!)
    ro.observe(words.current!)
    void made.ready.then(() => { drawn = NaN }).catch((e) => { console.warn('[camp]', e); keepNight(); setPlain(true) })

    const cursor = createCursorTrail(() => (still || canvas.style.visibility === 'hidden' ? null : canvas.getBoundingClientRect().top))
    const trail: Trail = { data: new Float32Array(TRAIL_MAX * 4), count: 0 }
    const lean = { x: 0, y: 0 }
    const to = { x: 0, y: 0 }
    let mouse: { x: number; y: number } | null = null // on the screen, in px
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || still) return
      mouse = { x: e.clientX, y: e.clientY }
      to.x = (e.clientX / window.innerWidth) * 2 - 1
      to.y = (e.clientY / window.innerHeight) * 2 - 1
      const fast = Math.hypot(e.movementX, e.movementY)
      if (fast > 5 && Math.hypot(e.clientX - camp.light.x * DOT, e.clientY - camp.light.y * DOT) < NEAR) made.flare(1, Math.min(0.05, fast / 600))
    }
    const onLeave = () => { mouse = null }
    window.addEventListener('pointermove', onMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)

    let last = performance.now()
    let under = campNow().sky
    let was = campLook()
    const render = () => {
      const now = performance.now()
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const k = Math.min(1, contactAt(section.current!.getBoundingClientRect()))
      const seen = k > 0 ? 'visible' : 'hidden'
      if (canvas.style.visibility !== seen) canvas.style.visibility = seen
      const { sky } = campNow()
      const look = still ? campNow().look : campLook(now)
      if (sky !== under || look !== was) { under = sky; was = look; drawn = NaN; dots.current = null }
      if (k <= 0 || (still && drawn === 1 && !moved.current)) return
      moved.current = false
      cursor.update(now)
      inDots(cursor.trail, trail)
      const ease = 1 - Math.exp(-dt / LEAN_S)
      lean.x += (to.x - lean.x) * ease
      lean.y += (to.y - lean.y) * ease
      const moment = { camp, k: still ? 1 : k, lit: still ? 1 : fireLit(k), trail, words: box, text, lean, mouse: mouse && { x: mouse.x / DOT, y: mouse.y / DOT }, time: now / 1000, dt, still, shades: shades.current, sky, look }
      if (!still && k < 1) dots.current ??= made.dots(moment)
      made.draw(moment)
      drawn = 1
    }
    frame.postRender(render, true)
    return () => {
      cancelFrame(render)
      ro.disconnect()
      cursor.dispose()
      window.removeEventListener('pointermove', onMove)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      made.dispose()
      scene.current = null
    }
  }, [still, plain, section, words])

  return plain
    ? (
      <picture>
        <source media="(orientation: portrait)" srcSet="/animation/camp/still-tall.webp" />
        <img src="/animation/camp/still.webp" alt="" data-nav-tone="dark" className="camp-plain" />
      </picture>
    )
    : <canvas ref={canvasRef} aria-hidden="true" className="camp" style={{ visibility: 'hidden' }} />
}
