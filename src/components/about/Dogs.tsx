/**
 * Dogs.tsx — Chanel (tall) and Coco (small), in About and Contact
 *
 * One layer over the frames with both dogs on it. Once the page is there they
 * gather out of dots (dogDust.ts), and come apart again before it goes. In
 * between they roam their frame, leap from one to another, play catch, nap, and
 * dance when there is music. Drag one to put it in another frame, rub it to pet
 * it, throw the ball. Click it and its name comes apart into what it can be asked
 * (dogBubble.ts): Play brings the ball, Feed something to eat, Talk a thought. Now
 * and then one says something by itself, and the other may answer.
 * dogBrain.ts, dogGame.ts and dogFood.ts decide where they all are, this draws it.
 *
 * The art is eight-frame sheets in /public/animation/<dog>, facing right, with
 * the feet on the lowest row. Frames are stepped by a CSS animation, so a dog
 * standing still costs no DOM writes (which would make Safari flicker).
 */
import { useEffect, useRef, type RefObject } from 'react'
import { useReducedMotion } from 'framer-motion'
import { createDust, type Dust } from './dogDust'
import { BALL, createBall } from './dogBall'
import { createLight, type Fire, type Lit } from './dogLight'
import { createMarks } from './dogMarks'
import { createBubble } from './dogBubble'
import { createDish, DISH } from './dogDish'
import { FOODS, makeFood, serve, stepFood, thank } from './dogFood'
import { hide, makeBall, moveBall, pickUp, stepGame, summon, throwBall } from './dogGame'
import { placeOf } from './dogPlaces'
import { SOLEMN } from './dogHolidays'
import { nextHoliday, POINTED, type Occasion } from './holidays'
import { newYorkAt } from './newYork'
import { cheer, reply, taste, think } from './dogThoughts'
import { weatherNow } from './weather'
import { bark, speak, VOICES, warmDogs } from '../../style/dogSounds'
import { isMusicOn } from '../../style/music'
import {
  BARK_S, DOZE_S, TOSS_S, airborne, arrive, asleep, attend, carry, grab, hearMusic, lost, makeDog, makeFrame, moveFrame, nudge, pet, release, rest, step, vanish,
  type Box, type Dog, type Mode, type World,
} from './dogBrain'

const FRAMES = 8
const SLOW = 1.08 // played once: a little long, so the last frame holds until the brain moves on
const SHEETS = { // frames a second
  idle: 5, walk: 10, run: 14, bark: 10, drag: 9, trick: 9, dance: 9, nap: 2.6, talk: 9, eat: 8,
  doze: FRAMES / (DOZE_S * SLOW), toss: FRAMES / (TOSS_S * SLOW),
}
type Sheet = keyof typeof SHEETS
const SHEET_OF: Record<Mode, Sheet> = {
  away: 'idle', idle: 'idle', land: 'idle', walk: 'walk', run: 'run', crouch: 'idle', leap: 'run',
  bark: 'bark', trick: 'trick', held: 'drag', fall: 'drag',
  doze: 'doze', nap: 'nap', wake: 'doze', dance: 'dance', toss: 'toss', eat: 'eat', talk: 'talk',
}

// In the art's own pixels: a frame, the body's middle, and where it is held.
interface Breed {
  id: 'chanel' | 'coco'
  name: string
  w: number; h: number; mid: number; grip: number
  body: { w: number; h: number }
  walk: number; run: number // a second
  trickW: number; trickS: number
  /** Where the head is lying down: ahead of the middle, and how high. */
  lying: { x: number; up: number }
  /** The middle of what it is eating: ahead of its own, and how high. */
  mouth: { x: number; up: number }
}
const DOGS: Breed[] = [
  { id: 'chanel', name: 'Chanel', w: 80, h: 76, mid: 42, grip: 14, body: { w: 36, h: 62 }, walk: 34, run: 105, trickW: 144, trickS: 2.6, lying: { x: 20, up: 32 }, mouth: { x: 9, up: 37 } },
  { id: 'coco', name: 'Coco', w: 64, h: 61, mid: 32, grip: 20, body: { w: 32, h: 40 }, walk: 25, run: 95, trickW: 64, trickS: 1.8, lying: { x: 12, up: 23 }, mouth: { x: 5, up: 21 } },
]
const BALL_NAME = 'Throw it'
const ASKS = [['play', 'Play'], ['feed', 'Feed'], ['talk', 'Talk']] as const
const ASK_S = 9         // without an answer, the bubbles go
const FIRST_REMARK_S = 9
const REMARK_S = [14, 16] // between remarks: at least, and up to this much more
const REPLIES = 0.4
const AHEAD_DAYS = 7    // they look forward to a holiday this long
const POINTED_S = 5     // between remarks on what is pointed at in the calendar
const BARK_AT = 0.22    // into the bark, when the mouth is open
const newYorkHour = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', hour: 'numeric' })
const FORM_S = 0.95
const FADE_S = 0.5
const APART_S = 0.4     // Coco after Chanel
const DRAG_PX = 6       // less than this is a click
const RUBS = 3          // turns of the pointer on a dog that make a stroke
const QUIET_S = 25      // without a sign of the visitor, they get sleepy

/** in: here. out: come apart. wait: stay as you are. hide: gone, unseen. */
export type Cue = 'in' | 'wait' | 'out' | 'hide'

interface DogsProps {
  /** The boxes the dogs can live in; the first is where they start. */
  frames: () => HTMLElement[]
  cue: () => Cue
  /** Size of a pixel of the art, before rounding to the screen's own. */
  scale: number
  layerRef: RefObject<HTMLDivElement | null>
  /** The ball, flying or rolling, has gone from one point of the screen to another. */
  onBall?: (x0: number, y0: number, x1: number, y1: number) => void
  /** A fire that lights them, in px of the layer (dogLight.ts). */
  fire?: () => Fire | null
  /** Where they and then the ball are, every frame, for the shadows they cast. */
  onShade?: (all: Shade[]) => void
}

/** A dog or the ball in the way of the light: its lowest point, in px of the layer, how far they are off the ground, its size, and 0..1 there. */
export interface Shade { x: number; y: number; lift: number; half: number; tall: number; solid: number }

export default function Dogs({ frames, cue, scale, layerRef, onBall, fire, onShade }: DogsProps) {
  const still = !!useReducedMotion()
  const live = useRef({ frames, cue, onBall, fire, onShade })
  useEffect(() => { live.current = { frames, cue, onBall, fire, onShade } }, [frames, cue, onBall, fire, onShade])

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
        tall, view: [-at.top, window.innerHeight - at.top], music: false, quiet: false, eye: null,
        frames: list.map((el, i) => {
          const ledge = el.querySelector('[data-floor]')
          return makeFrame(box(el, String(i)), links, tall, ledge ? box(ledge) : undefined)
        }),
      }
      const warm = list[0].querySelector('[data-warm]')
      if (warm) { const b = box(warm); world.warm = (b.x0 + b.x1) / 2 }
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
        dust: createDust(pose.querySelector<HTMLCanvasElement>('.dog-dust')!, b, px) as Dust,
        light: createLight(pose.querySelector<HTMLCanvasElement>('.dog-light')!, b, px),
        marks: createMarks(el.querySelector<HTMLCanvasElement>('.dog-mark')!, px),
        rub: { x: 0, dir: 0, turns: 0, at: 0 },
        from: '', // the frame it was picked up in, until it has had its say on the new one
        solid: 0, // 0 = dots gone, 1 = all there
        going: false, met: false, wait: 0, shown: '', at: '', posed: '',
        barked: 0, // seconds into barking
      }
    })
    type Pet = (typeof dogs)[number]
    const other = (p: Pet) => dogs[p === dogs[0] ? 1 : 0]

    const ball = makeBall()
    const ballEl = layer.querySelector<HTMLElement>('.dog-ball')!
    const drawBall = createBall(ballEl, px)
    let ballAt = { x: 0, y: 0, solid: 0 }
    let flew: { x: number; y: number } | null = null // where it was, while it flies or rolls
    const pair: [Dog, Dog] = [dogs[0].d, dogs[1].d]
    // One each: both may be fed at once.
    const foods = dogs.map(makeFood)
    const dishes = [...layer.querySelectorAll<HTMLElement>('.dog-food')].map((el) => createDish(el, px))
    const eating = () => foods.some((f) => f.mode !== 'none')
    let served = 0
    const mouths = DOGS.map((b) => ({ x: b.mouth.x * px, up: b.mouth.up * px }))
    let ate: { food: string; at: number } | null = null
    const bubbleEl = layer.querySelector<HTMLElement>('.dog-bubble')!
    const bubble = createBubble(bubbleEl, still)
    let hung: Pet | null = null // where a closing one hangs
    let host: Pet | null = null // whose bubble it is
    let wants: Pet | null = null // clicked in the air: asked once it is down
    let asked = 0
    let hush = () => {}
    let after: (() => void) | null = null // once it has said its piece
    let remarkIn = FIRST_REMARK_S
    let feted = false // today's holiday
    let pointedAt = 0
    const lately: string[] = []
    let ballHand: { id: number; x: number; y: number } | null = null
    let eye: { x: number; y: number } | null = null
    let stirred = performance.now()
    let heard = false

    // ── Being asked ──────────────────────────────────────────────────────
    /** The bubble goes; the dog, too, unless it has something to do. */
    const leave = (free = true) => {
      if (!host) return
      const p = host
      host = null
      after = null
      hush()
      bubble.close()
      if (free) p.d.busy = false
      if (!p.hand) p.el.setAttribute('data-cursor-label', p.b.name)
      p.el.setAttribute('aria-expanded', 'false')
      if (bubbleEl.contains(document.activeElement)) p.el.focus({ preventScroll: true })
    }
    const ask = (p: Pet, byKey = false) => {
      if (p.solid < 1) return
      if (host === p && bubble.mode === 'menu') { leave(); return }
      leave()
      if (!attend(p.d)) { wants = p.d.mode === 'leap' ? p : null; return }
      host = p
      asked = 0
      warmDogs()
      dishes.forEach((dish) => dish.warm())
      p.el.removeAttribute('data-cursor-label')
      p.el.setAttribute('aria-expanded', 'true')
      // No ball without motion.
      bubble.ask(ASKS.map(([id]) => id).filter((id) => id !== 'play' || !still), `Ask ${p.b.name}`)
      if (byKey) bubble.focus()
    }
    const holiday = () => { const t = newYorkAt(new Date()); return nextHoliday(t.year, t.month, t.day, AHEAD_DAYS) }
    const mood = (p: Pet) => ({
      holiday: holiday(),
      hour: +newYorkHour.format(new Date()) % 24, weather: weatherNow(), music: isMusicOn(), alone: asleep(other(p).d),
      place: placeOf(live.current.frames()[Number(p.d.home)]),
      ate: ate && { food: ate.food, ago: (performance.now() - ate.at) / 1000 },
    })
    /** Has the dog say a line; `soft` when it wasn't asked to. */
    const utter = (p: Pet, line: string, soft: boolean, then: (() => void) | null = null) => {
      if (host !== p) {
        leave()
        if (!attend(p.d)) return
        host = p
        p.el.removeAttribute('data-cursor-label')
      }
      lately.push(line)
      if (lately.length > 12) lately.shift()
      bubbleEl.querySelector('p')!.setAttribute('aria-live', soft ? 'off' : 'polite')
      after = then
      hush = speak(p.b.id, line, soft)
      rest(p.d, 'talk', bubble.say(line, VOICES[p.b.id].rate))
      remarkIn = REMARK_S[0] + Math.random() * REMARK_S[1]
    }
    const atEase = (p: Pet) => p.solid >= 1 && !p.hand && p.d.mode === 'idle' && !p.d.playing && !p.d.busy && !p.d.leap && !p.d.chasing && !p.d.greets
    /** A word on a holiday, and on the day itself they both dance. */
    const celebrate = (p: Pet, h: Occasion) => {
      if (!h.days) feted = true
      utter(p, cheer(p.b.id, h, lately, Math.random), true, h.days || SOLEMN.includes(h.id) || still ? null : () => {
        thank(p.d, Math.random)
        if (atEase(other(p))) thank(other(p).d, Math.random)
      })
    }
    /** Something said by itself, to nobody or to the other one. */
    const remark = () => {
      // One just put somewhere new goes first, once it has settled.
      const put = dogs.find((q) => q.from)
      if (put && (put.from === put.d.home || asleep(put.d)) && !airborne(put.d)) put.from = ''
      if (put?.from && !atEase(put)) { remarkIn = 0.5; return }
      const ready = dogs.filter(atEase)
      if (!ready.length) { remarkIn = 2; return }
      const moved = put?.from ? put : null
      const p = moved ?? ready[Math.floor(Math.random() * ready.length)]
      p.from = ''
      const today = holiday()
      if (!moved && !feted && today?.days === 0) { celebrate(p, today); return }
      const o = other(p)
      utter(p, think(p.b.id, mood(p), lately, Math.random, !!moved), true, () => {
        if (Math.random() > REPLIES || !atEase(o) || o.d.home !== p.d.home) return
        o.d.face = p.d.x > o.d.x ? 1 : -1
        p.d.face = o.d.x > p.d.x ? 1 : -1
        utter(o, reply(o.b.id, lately, Math.random), true)
      })
    }
    const answer = (what: string) => {
      const p = host
      if (!p || !world || bubble.mode !== 'menu') return
      const i = dogs[0] === p ? 0 : 1
      if (what === 'talk') {
        if (bubbleEl.contains(document.activeElement)) p.el.focus({ preventScroll: true })
        utter(p, think(p.b.id, mood(p), lately, Math.random), false)
        return
      }
      leave(false)
      if (what === 'feed') {
        foods[i].kind = served // whoever had it, something else now
        serve(foods[i], pair, world, i, (DISH / 2) * px, Math.random)
        served = foods[i].kind
      } else if (ball.mode !== 'held') summon(ball, pair, world, i)
    }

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
      remarkIn = Math.min(remarkIn, 1)
    }
    const off = new AbortController()
    const on = { signal: off.signal }
    window.addEventListener('pointermove', (e) => {
      stirred = performance.now()
      eye = e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : null
    }, { ...on, passive: true })
    bubbleEl.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLElement>('[data-ask]')
      if (b) answer(b.dataset.ask!)
    }, on)
    window.addEventListener('pointerdown', (e) => {
      const t = e.target as Element
      if (host && !bubbleEl.contains(t) && !host.el.contains(t)) leave()
    }, on)
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && host) leave() }, on)
    window.addEventListener(POINTED, (e) => {
      const now = performance.now()
      if (host || ballHand || eating() || live.current.cue() !== 'in' || now - pointedAt < POINTED_S * 1000) return
      const up = dogs.filter((p) => p.solid >= 1 && !p.hand && !airborne(p.d) && !asleep(p.d) && !p.d.playing && !p.d.busy && !p.d.leap)
      if (!up.length) return
      pointedAt = now
      celebrate(up[Math.floor(Math.random() * up.length)], (e as CustomEvent<Occasion>).detail)
    }, on)
    for (const kind of ['scroll', 'keydown', 'pointerdown']) window.addEventListener(kind, () => { stirred = performance.now() }, { ...on, passive: true })

    const dropBall = () => {
      if (!ballHand) return
      ballHand = null
      ballEl.removeAttribute('data-cursor-hold')
      ballEl.setAttribute('data-cursor-label', BALL_NAME)
      document.documentElement.classList.remove('holding-dog')
      if (ball.mode === 'held' && world) throwBall(ball, pair, world)
    }
    ballEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || ballHand || ball.mode === 'none') return
      e.preventDefault()
      ballEl.setPointerCapture(e.pointerId)
      ballHand = { id: e.pointerId, x: e.clientX, y: e.clientY }
      pickUp(ball)
      ballEl.removeAttribute('data-cursor-label')
      ballEl.setAttribute('data-cursor-hold', '')
      document.documentElement.classList.add('holding-dog')
    }, on)
    ballEl.addEventListener('pointermove', (e) => {
      if (ballHand?.id === e.pointerId) { ballHand.x = e.clientX; ballHand.y = e.clientY }
    }, on)
    ballEl.addEventListener('pointerup', dropBall, on)
    ballEl.addEventListener('lostpointercapture', dropBall, on)

    /** Rubbed to and fro without pressing: being petted. */
    const rubbed = (p: Pet, e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || p.solid < 1 || still) return
      const { rub } = p
      if (e.timeStamp - rub.at > 700) { rub.turns = 0; rub.dir = 0; rub.x = e.clientX; rub.at = e.timeStamp }
      const dx = e.clientX - rub.x
      if (Math.abs(dx) < 8) return
      const dir = Math.sign(dx)
      if (rub.dir && dir !== rub.dir) rub.turns++
      rub.dir = dir
      rub.x = e.clientX
      rub.at = e.timeStamp
      if (rub.turns >= RUBS) { pet(p.d); rub.turns = RUBS - 1 }
    }

    for (const p of dogs) {
      p.el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || p.hand || p.solid < 1) return
        p.el.setPointerCapture(e.pointerId)
        p.hand = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }
      }, on)
      p.el.addEventListener('pointermove', (e) => {
        if (!p.hand) rubbed(p, e)
        if (p.hand?.id !== e.pointerId) return
        if (!p.hand.moved) {
          if (Math.hypot(e.clientX - p.hand.x, e.clientY - p.hand.y) < DRAG_PX) return
          p.hand.moved = true
          if (host === p) leave()
          p.from ||= p.d.home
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
        if (clicked) ask(p)
      }, on)
      p.el.addEventListener('lostpointercapture', () => { if (p.hand) letGo(p) }, on)
      p.el.addEventListener('dragstart', (e) => e.preventDefault(), on)
      p.el.addEventListener('click', (e) => { if (e.detail === 0) ask(p, true) }, on) // keyboard
      p.el.addEventListener('keydown', (e) => {
        if (!world) return
        if (host === p && e.key.startsWith('Arrow')) leave()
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
    const draw = (p: Pet, dt: number) => {
      const { d, b } = p
      const away = d.mode === 'away' || p.solid <= 0
      const whole = p.solid >= 1
      const sheet = SHEET_OF[d.mode]
      const back = d.mode === 'wake'
      const glow = away ? null : live.current.fire?.()
      const lit: Lit | null = glow ? { right: (glow.x - d.x) * d.face, up: d.y - glow.y, power: glow.power, side: d.face, day: glow.day } : null
      const shown = away ? '' : `${sheet} ${whole} ${back}`
      if (shown !== p.shown) {
        // The dots start from the frame that was showing.
        if (!away && !whole) p.dust.pose(sheet, frameOf(p.strips[sheet]), lit ? (data, w) => p.light.tint(data, w, lit) : undefined)
        p.shown = shown
        p.el.style.visibility = away ? 'hidden' : 'visible'
        for (const [name, s] of Object.entries(p.strips)) {
          const now = whole && name === sheet
          s.style.visibility = now ? 'inherit' : 'hidden'
          const strip = s.firstElementChild as HTMLElement
          const secs = FRAMES / SHEETS[sheet]
          // Getting up is lying down backwards, from as far as it had got.
          const how = back ? `${(d.left - secs).toFixed(3)}s reverse both` : 'infinite'
          strip.style.animation = now && !still ? `dog-sheet ${secs.toFixed(3)}s steps(${FRAMES}) ${how}` : 'none'
          if (still) strip.style.transform = name === 'trick' ? 'translateX(-25%)' : ''
        }
      }
      p.dust.draw(away || whole ? null : p.solid)
      p.light.draw(sheet, still && sheet === 'trick' ? 2 : lit && whole ? frameOf(p.strips[sheet]) : 0, whole ? lit : null)
      const mark = away || !whole || still ? null : d.loved > 0 ? 'love' : d.mode === 'nap' ? 'nap' : d.mode === 'dance' ? 'dance' : null
      const low = d.mode === 'nap'
      p.marks.draw(mark, d.face * (low ? b.lying.x : 4), low ? b.lying.up : b.body.h, b.body.w / 2, dt)
      if (away) return
      const snap = (v: number) => Math.round(v * dpr) / dpr
      const high = (low ? b.lying.up : b.body.h) * px // so the name sits on its head
      const at = `translate(${snap(d.x - (b.body.w / 2) * px)}px, ${snap(d.y - high)}px)`
      if (at !== p.at) { p.at = at; p.el.style.transform = at; p.el.style.height = `${high}px` }
      const sq = d.squash * d.squash
      // Chanel dances from the ankles: a lean each way and a small bounce.
      const beat = d.mode === 'dance' && b.id === 'chanel' ? (d.left / (FRAMES / SHEETS.dance)) * Math.PI * 2 : 0
      const sway = beat ? `translateY(${snap(-Math.abs(Math.sin(beat)) * 3 * px)}px) rotate(${(Math.sin(beat) * 0.07).toFixed(3)}rad) ` : ''
      const posed = `${sway}${d.swing ? `rotate(${d.swing.toFixed(3)}rad) ` : ''}scale(${(d.face * (1 + sq * 0.12)).toFixed(3)}, ${(1 - sq * 0.16).toFixed(3)})`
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
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)) // the first can come out negative
      last = now
      if (!world) { measure(); return }
      const w = world
      const at = layer.getBoundingClientRect() // moves as phones pan the tiles
      w.view = [-at.top, window.innerHeight - at.top]
      const c = live.current.cue()
      w.quiet = now - stirred > QUIET_S * 1000
      w.eye = eye && { x: eye.x - at.left, y: eye.y - at.top }
      w.music = isMusicOn()
      if (w.music && !heard && !still) for (const p of dogs) if (p.solid >= 1) hearMusic(p.d, Math.random)
      heard = w.music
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
            if (arrive(d, o, w, Math.random, p.met ? w.warm : w.warm === undefined ? f.lo + d.half * (i === 0 ? 3.7 : 1.2) : w.warm + (i === 0 ? 150 : -150))) {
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
        else if (still && !d.busy && (d.mode === 'idle' || d.mode === 'bark' || d.mode === 'dance' || d.mode === 'trick')) { d.left = 9; d.mode = 'idle' } // moved, but never moving
        else if (still && d.mode === 'fall') { while ((d.mode as Mode) === 'fall') step(d, o, w, 1 / 60, Math.random); d.squash = 0; d.mode = 'idle' }
        else step(d, o, w, dt, Math.random)
        draw(p, dt)
        // One bark each time the mouth opens.
        const was = p.barked
        p.barked = d.mode === 'bark' ? was + dt : 0
        if (p.barked && Math.floor((was - BARK_AT) / BARK_S) < Math.floor((p.barked - BARK_AT) / BARK_S)) bark(p.b.id)
      })

      const floorAt = (home: string, y: number) => w.frames.find((f) => f.id === home)?.floor ?? y
      live.current.onShade?.([
        ...dogs.map(({ d, b, solid }) => ({
          x: d.x, y: d.y, solid: d.mode === 'away' ? 0 : solid, lift: Math.max(0, floorAt(d.home, d.y) - d.y),
          half: (b.body.w / 2) * px * (d.mode === 'nap' ? 1.5 : 1), tall: (d.mode === 'nap' ? b.lying.up : b.body.h) * px,
        })),
        { ...ballAt, lift: Math.max(0, floorAt(dogs[0].d.home, ballAt.y) - ballAt.y), half: (BALL / 2) * px, tall: BALL * px },
      ])
      if (wants && !airborne(wants.d)) { const p = wants; wants = null; ask(p) }
      if (host && (host.going || !host.d.busy || c === 'out' || c === 'hide')) leave()
      if (host && bubble.mode === 'menu' && (asked += dt) > ASK_S && !bubbleEl.contains(document.activeElement)) leave()
      const by = host ?? hung
      if (by) {
        hung = by
        const head = by.d.mode === 'nap' ? by.b.lying.up : by.b.body.h
        if (bubble.draw(by.d.x, by.d.y - head * px, at, dt)) { const then = after; leave(); then?.() }
      }
      foods.forEach((food, i) => {
        if (!stepFood(food, pair, w, (DISH / 2) * px, mouths, dt)) return
        const p = dogs[i]
        const eaten = FOODS[food.kind]
        ate = { food: eaten, at: now }
        const thanks = () => thank(p.d, Math.random)
        if (host) thanks() // the visitor is with the other one, or that one is talking
        else utter(p, taste(p.b.id, eaten, lately, Math.random), false, thanks)
      })
      // Only to somebody who is there, and never over anything else going on.
      if (c === 'in' && !w.quiet && !host) remarkIn -= dt
      if (!still && remarkIn <= 0 && c === 'in' && !w.quiet && !host && !ballHand && !eating() && ball.mode === 'none') remark()
      dishes.forEach((dish, i) => dish.draw(foods[i], dt, still))
      if (still) return
      if (c === 'out' || c === 'hide' || dogs.some((p) => p.going)) { dropBall(); hide(ball, pair) }
      else if (ballHand) moveBall(ball, ballHand.x - at.left, ballHand.y - at.top + (BALL / 2) * px, dt)
      if (dogs.every((p) => p.solid >= 1)) stepGame(ball, pair, w, dt, Math.random)
      ballAt = drawBall(ball, dt, live.current.fire?.() ?? null)
      const loose = ball.mode === 'air' || (ball.mode === 'loose' && (ball.vx !== 0 || ball.vy !== 0))
      const is = loose ? { x: at.left + ball.x, y: at.top + ball.y - (BALL / 2) * px } : null
      if (is && flew) live.current.onBall?.(flew.x, flew.y, is.x, is.y)
      flew = is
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

  return (
    <>
      {DOGS.map((b) => (
        <button
          key={b.id}
          type="button"
          className="dog"
          aria-label={`${b.name} the dog. Enter to play, feed or talk, arrow keys to move`}
          aria-haspopup="true"
          aria-expanded="false"
          data-cursor-label={b.name}
        >
          <span className="dog-pose">
            {(Object.keys(SHEETS) as Sheet[]).map((s) => (
              <span key={s} data-sheet={s}><i style={{ backgroundImage: `url(/animation/${b.id}/${s}.png)` }} /></span>
            ))}
            <canvas className="dog-light" />
            <canvas className="dog-dust" />
          </span>
          <canvas className="dog-mark" />
        </button>
      ))}
      <div className="dog-ball" aria-hidden="true" data-cursor-label={BALL_NAME}><canvas /></div>
      {DOGS.map((b) => <div key={b.id} className="dog-food" aria-hidden="true"><canvas /></div>)}
      <div className="dog-bubble" role="group" data-mode="none">
        <svg width={1} height={1} aria-hidden="true"><path /></svg>
        <p aria-live="polite"><span /><span /></p>
        {ASKS.map(([id, name]) => <button key={id} type="button" data-ask={id} data-cursor-pill="fill">{name}</button>)}
      </div>
    </>
  )
}
