/**
 * FluidGradient.tsx — Site-wide Three.js ink-fluid background.
 *
 * One fixed full-viewport WebGL canvas (z-index -1) behind all content. Each
 * frame it picks the section palette by viewport centre (crossfading toward the
 * next), steps the fluid (ambient drift always; cursor/touch adds force), and
 * composites base→ink by dye density. Mobile runs a smaller grid at ~30fps;
 * reduced-motion renders a single static frame; the loop pauses when hidden.
 * If WebGL2 / float targets are unavailable, the canvas stays empty and the CSS
 * body cream shows through.
 */
import { useEffect, useRef } from 'react'
import useMediaQuery, { DRAWN_TYPE, PHONE } from '../../hooks/useMediaQuery'
import { SECTIONS } from '../../config/sections'
import { FluidScene } from './three/FluidScene'
import { PREVIEW_PALETTES, SECTION_PALETTES, GRADIENT, SIM } from './gradientConfig'
import { selectPalette } from './paletteSelect'
import { lerp3, type Vec3 } from './colors'
import { departureOf, light } from '../gallery/departure'
import { screenHeight } from '../../style/screen'
import { arrivalOf, progressAt, rise } from '../projects/arrival'
import { contactAt, dayRise } from '../contact/arrival'
import { campInk, campLook } from '../contact/campNow'
import { toneSignal } from './toneSignal'
import { hoverSignal } from './hoverSignal'
import { workSignal } from './workSignal'
import { introOpened } from './introSignal'
import { pulseSignal } from './pulseSignal'
import { artCloseup } from './artCloseup'
import { WORDS } from '../hero/wordmarkGlyphs'
import { CONTACT_ON_DARK, HERO_ART, SECTION_ART, type ArtFrame } from '../../data/sectionArt'
import { DOT } from '../style/dither'
import { ditherCell } from '../style/ditherMask'
import { useLoadingContext } from '../../context/LoadingContext'

const HEAD_DRIFT = 0.22 // a heading's grains stay by its letters
const PAST = 40 // px that a heading's letters may reach out of its box
const ORDER = SECTIONS.map((s) => s.id)

export default function FluidGradient() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const isMobile = useMediaQuery(PHONE)
  const { onReady } = useLoadingContext()

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const scene = new FluidScene(canvas)
    if (!scene.supported) { scene.dispose(); onReady(); return } // CSS cream fallback
    scene.setSimRes(isMobile ? SIM.RES_MOBILE : SIM.RES)
    scene.setDyeScale(isMobile ? GRADIENT.MOBILE_DYE_SCALE : 1)

    let w = 0
    let h = 0
    let rafId: number | null = null
    let warm = false // prewarmed, and somebody can see it
    let lastDraw = 0
    const start = performance.now()
    const frameMs = isMobile ? GRADIENT.FRAME_MS_MOBILE : 0

    // Hero nav hover preview: eased crossfade toward the hovered section's
    // palette while Hero holds the viewport centre. `hoverDestId` persists
    // through the fade-out so leaving an entry eases back to Hero, not snaps, and
    // `hoverPal` eases between destinations as the pointer slides along the nav.
    let hoverStrength = 0
    let hoverDestId: string | null = null
    let hoverPal: { base0: Vec3; base1: Vec3; ink: Vec3 } | null = null
    let hoverAt = 0
    const HOVER_EASE_S = 0.2 // time constant; about 0.6s to settle

    // pointer in uv (origin bottom-left) with per-frame delta
    const pointer = { x: -1, y: -1, dx: 0, dy: 0, down: false, lastMove: -9999 }

    const feed = (clientX: number, clientY: number) => {
      const nx = clientX / w
      const ny = (h - clientY) / h
      pointer.dx = pointer.x < 0 ? 0 : nx - pointer.x
      pointer.dy = pointer.y < 0 ? 0 : ny - pointer.y
      pointer.x = nx
      pointer.y = ny
      pointer.down = true
      pointer.lastMove = performance.now()
    }
    const onMove = (e: MouseEvent) => feed(e.clientX, e.clientY)
    const onLeave = () => { pointer.down = false }
    // Passive touch listeners that never preventDefault — the ripple reacts but
    // the touch still scrolls / navigates normally.
    const onTouch = (e: TouchEvent) => {
      const t = e.touches && e.touches[0]
      if (t) feed(t.clientX, t.clientY)
    }
    const onTouchEnd = () => { pointer.down = false }

    // ── Type in the shader ────────────────────────────────────────────
    // Elements marked [data-gl-text] (the Hero's wordmark) are traced
    // into a canvas every frame at their live on-screen position (including
    // each letter's elastic offset) and composited inside the shader, so the
    // flow bends and splits the letters like the background. The DOM copy
    // turns transparent (html[data-gl-text="on"] in index.css) but stays for
    // screen readers and pointer events. Reduced motion keeps the DOM type.
    const textCanvas = reduceMotion ? null : document.createElement('canvas')
    const tctx = textCanvas?.getContext('2d') ?? null
    const pathCache = new WeakMap<SVGPathElement, { d: string; p: Path2D }>()
    let textDrawn = '' // what the canvas holds: it is drawn, and sent to the graphics card, only when that changes
    // Headings set in a font ([data-gl-type]): with a mouse only, as their CSS in
    // index.css. On phones the field is too coarse for them and trails the scroll.
    const mouse = window.matchMedia(DRAWN_TYPE)
    const typeCache = new WeakMap<HTMLElement, { key: string; font: string; ascent: number; letters: { c: string; x: number; y: number }[] }>()
    let headForm = 1 // of the heading on screen: it dissolves as the name does (inkType in shaders.ts)
    let headWas = 1
    function setType(el: HTMLElement, box: DOMRect) {
      const key = `${box.width}|${box.height}|${document.fonts.status}`
      const had = typeCache.get(el)
      if (had?.key === key) return had
      const css = getComputedStyle(el)
      const font = `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`
      tctx!.font = font
      const letters: { c: string; x: number; y: number }[] = []
      const range = document.createRange()
      const node = el.firstChild
      if (node instanceof Text) for (let i = 0; i < node.length; i++) {
        range.setStart(node, i)
        range.setEnd(node, i + 1)
        const r = range.getBoundingClientRect()
        letters.push({ c: node.data[i], x: r.left - box.left, y: r.top - box.top })
      }
      const made = { key, font, ascent: tctx!.measureText('A').fontBoundingBoxAscent, letters }
      typeCache.set(el, made)
      return made
    }
    if (textCanvas && tctx) {
      scene.setTextCanvas(textCanvas)
      scene.setTextFlow(isMobile ? GRADIENT.MOBILE_TEXT_FLOW : 1)
      document.documentElement.dataset.glText = 'on'
    }

    // Where there is type, in css px: the shader leaves the rest of the screen alone.
    let typeBox: [number, number, number, number] | null = null
    function boxType() {
      const whole = nameForm < 1 || headForm < 1 || floodNow > 0 // it strays, or runs down the screen
      scene.setTypeBox(!typeBox ? null : whole ? [-9, -9, 9, 9] : [typeBox[0] / w, 1 - typeBox[3] / h, typeBox[2] / w, 1 - typeBox[1] / h])
    }

    function drawText() {
      if (!textCanvas || !tctx) return
      const k = textCanvas.width / (w || 1)
      headForm = 1
      typeBox = null
      const around = (r: DOMRect, by: number) => {
        const [a, b, c, d] = typeBox ?? [Infinity, Infinity, -Infinity, -Infinity]
        typeBox = [Math.min(a, r.left - by), Math.min(b, r.top - by), Math.max(c, r.right + by), Math.max(d, r.bottom + by)]
      }
      const draws: (() => void)[] = []
      const now: unknown[] = [w, h, k]
      for (const g of document.querySelectorAll<SVGGElement>('g[data-gl-text]')) {
        const r = g.getBoundingClientRect()
        if (r.bottom < 0 || r.top > h || r.width === 0) continue
        let alpha = 1
        for (let el: Element | null = g; el && el !== document.body; el = el.parentElement) {
          alpha *= parseFloat(getComputedStyle(el).opacity) || 0
          if (alpha <= 0.001) break
        }
        if (alpha <= 0.001) continue
        around(r, 4)
        const paths: { m: DOMMatrix; p: Path2D }[] = []
        for (const path of g.querySelectorAll('path')) {
          const m = path.getScreenCTM()
          if (!m) continue
          const d = path.getAttribute('d') ?? ''
          let c = pathCache.get(path)
          if (!c || c.d !== d) { c = { d, p: new Path2D(d) }; pathCache.set(path, c) }
          paths.push({ m, p: c.p })
          now.push(m.a, m.b, m.c, m.d, m.e, m.f, d)
        }
        // Coming in (HeroWordmark.tsx): only the dots lit so far.
        const form = Number(g.dataset.form ?? 1)
        now.push(alpha, form)
        draws.push(() => {
          tctx.globalAlpha = alpha
          tctx.fillStyle = '#000'
          for (const { m, p } of paths) {
            tctx.setTransform(m.a * k, m.b * k, m.c * k, m.d * k, m.e * k, m.f * k)
            tctx.fill(p)
          }
          if (form >= 1) return
          const dots = tctx.createPattern(ditherCell(form), 'repeat')
          if (dots) {
            tctx.setTransform(k * DOT, 0, 0, k * DOT, 0, 0)
            tctx.globalAlpha = 1
            tctx.imageSmoothingEnabled = false
            tctx.globalCompositeOperation = 'destination-in'
            tctx.fillStyle = dots
            tctx.fillRect(0, 0, w, h)
            tctx.globalCompositeOperation = 'source-over'
          }
        })
      }
      if (mouse.matches) for (const el of document.querySelectorAll<HTMLElement>('[data-gl-type]')) {
        const box = el.getBoundingClientRect()
        const form = Number(el.dataset.form ?? 1) // on its way in, and under the nav (Projects.tsx)
        if (box.bottom < -PAST || box.top > h + PAST || !box.width || !form) continue
        const { key, font, ascent, letters } = setType(el, box)
        around(box, PAST)
        now.push(key, box.left, box.top)
        draws.push(() => {
          tctx.save()
          tctx.setTransform(k, 0, 0, k, 0, 0)
          tctx.beginPath()
          tctx.rect(box.left - PAST, box.top - PAST, box.width + 2 * PAST, box.height + 2 * PAST)
          tctx.clip()
          tctx.globalAlpha = 1
          tctx.fillStyle = '#000'
          tctx.font = font
          for (const { c, x, y } of letters) tctx.fillText(c, box.left + x, box.top + y + ascent)
          tctx.restore()
        })
        headForm = form
      }
      const next = now.join()
      if (next === textDrawn) return
      textDrawn = next
      tctx.setTransform(1, 0, 0, 1, 0, 0)
      tctx.clearRect(0, 0, textCanvas.width, textCanvas.height)
      for (const draw of draws) draw()
      scene.markTextDirty()
    }

    let resetWords = () => {}
    let artShape = window.innerWidth / window.innerHeight
    function resize() {
      const base = Math.min(window.devicePixelRatio || 1, 2)
      const dpr = isMobile ? base * GRADIENT.MOBILE_SCALE : base
      w = window.innerWidth
      h = canvasRef.current?.clientHeight || window.innerHeight // on phones it runs on under the browser's bars
      // Close-ups are cropped to the screen's shape. Phones resize as the address
      // bar hides, so only a real change of shape brings the piece in again.
      if (Math.abs(w / h / artShape - 1) > 0.2) {
        artShape = w / h
        prepared.clear()
        artShown = null
      }
      scene.resize(w, h, dpr)
      if (textCanvas) {
        // Full device resolution even on phones (the field itself runs at
        // half res there), so the letters stay sharp.
        const ts = Math.max(1, base * GRADIENT.TEXT_SCALE)
        textCanvas.width = Math.max(2, Math.round(w * ts))
        textCanvas.height = Math.max(2, Math.round(h * ts))
        textDrawn = ''
        resetWords()
      }
    }

    function paletteNow() {
      const centerY = h / 2
      const rects = ORDER.map((id) => {
        const el = document.getElementById(id)
        if (!el) return null
        const r = el.getBoundingClientRect()
        return { top: r.top, bottom: r.bottom, height: r.height }
      })
      let pal = selectPalette(rects, centerY, ORDER, SECTION_PALETTES, GRADIENT.SEAM_FADE)
      // About doesn't fade into Projects: the light ground comes up over it (updateRise).
      const about = rects[ORDER.indexOf('about')]
      const k = about ? arrivalOf(about, isMobile) : -1
      if (k > -1 && k < 1) {
        const { base, ink, energy = 1, dye = 1 } = SECTION_PALETTES[rise(k) < 1 ? 'about' : 'projects']
        pal = { base0: base[0], base1: base[1], ink, energy, dye }
      }
      // Nor Projects into Gallery, where it drains away again.
      const away = departure()
      if (away > -1 && away < 1 && k >= 1) {
        const { base, ink, energy = 1, dye = 1 } = SECTION_PALETTES[light(away) < 1 ? 'gallery' : 'projects']
        pal = { base0: base[0], base1: base[1], ink, energy, dye }
      }

      // Hover preview only while Hero (section 0) holds the centre, so it can't
      // bleed into other sections. hoverSignal.section is the destination
      // SECTIONS index (1..4) or -1.
      const heroRect = rects[0]
      const heroActive = heroRect && heroRect.top <= centerY && centerY < heroRect.bottom
      const hovIdx = heroActive ? hoverSignal.section : -1
      const hovId = hovIdx > 0 ? ORDER[hovIdx] : null
      if (hovId) hoverDestId = hovId
      const now = performance.now()
      const ease = 1 - Math.exp(-Math.min(now - hoverAt, 50) / 1000 / HOVER_EASE_S)
      hoverAt = now
      hoverStrength += ((hovId ? 1 : 0) - hoverStrength) * ease
      if (!hoverDestId || hoverStrength < 0.002) { hoverPal = null; return pal }

      const dest = PREVIEW_PALETTES[hoverDestId]
      const from = hoverPal ?? { base0: dest.base[0], base1: dest.base[1], ink: dest.ink }
      hoverPal = {
        base0: lerp3(from.base0, dest.base[0], ease),
        base1: lerp3(from.base1, dest.base[1], ease),
        ink: lerp3(from.ink, dest.ink, ease),
      }
      return {
        base0: lerp3(pal.base0, hoverPal.base0, hoverStrength),
        base1: lerp3(pal.base1, hoverPal.base1, hoverStrength),
        ink: lerp3(pal.ink, hoverPal.ink, hoverStrength),
        dye: pal.dye,
        energy: pal.energy, // hover only fires on Hero, so keep Hero's stir
      }
    }

    // Morph: over the hero, the name dissolves and re-forms as the section under
    // the pointer in the nav (inkType in shaders.ts).
    const words = [0, 1].map(() => ({ id: '', form: 0, top: 0, canvas: document.createElement('canvas') }))
    let nameForm = 1
    let wordWanted = ''
    let wordShown = '' // '' = the name, BETWEEN = nothing, while a slot clears
    const BETWEEN = '-'
    let wordSince = 0
    let wordAt = 0
    const LET_GO = 2.6      // times faster a word goes than comes, so it never lingers under the next
    const WORD_DWELL = 40   // ms on an entry before the name lets go
    const HURRY = 4         // times faster the fainter word goes when another is waiting for its slot
    const HOME = 1.7        // times faster all of it goes once the pointer has left the nav: the name comes straight back

    function drawWord(slot: 0 | 1, id: string, name: SVGGElement, box: DOMRect) {
      const word = words[slot]
      const { w: ww, h: wh, em, letters } = WORDS[id]
      word.canvas.width = textCanvas?.width ?? 2
      word.canvas.height = textCanvas?.height ?? 2
      const ctx = word.canvas.getContext('2d')
      if (!ctx) return
      // The name's own type size, centred where it stands.
      const px = (name.getScreenCTM()?.a ?? 1) * Number(name.dataset.em)
      const s = Math.min(px / em, box.width / ww)
      const k = word.canvas.width / w
      ctx.setTransform(k * s, 0, 0, k * s, k * (box.left + (box.width - ww * s) / 2), k * (box.top + (box.height - wh * s) / 2))
      for (const d of letters) ctx.fill(new Path2D(d))
      word.id = id
      word.top = box.top
      scene.setWord(slot, word.canvas)
    }
    // Drawn for the old size: back to the name.
    resetWords = () => {
      nameForm = 1
      wordShown = ''
      for (const word of words) { word.form = 0; word.id = '' }
      scene.setMorph(1, 0, 0, 0, 0)
    }
    function updateWords(now: number) {
      if (!textCanvas) return
      const dt = Math.min(now - wordAt, 50) / 1000
      wordAt = now
      const hero = document.getElementById('hero')
      const name = hero?.querySelector<SVGGElement>('g[data-gl-text]')
      const box = name?.getBoundingClientRect()
      const top = hero?.getBoundingClientRect().top ?? -h
      if (!name || !box || top < -h / 2) {
        // Off the hero: no morph, no fade.
        if (nameForm < 1) {
          nameForm = 1
          wordShown = ''
          for (const word of words) word.form = 0
          scene.setMorph(1, 0, 0, 0, 0)
        }
        return
      }
      const want = hoverSignal.section > 0 && top > -h * 0.2 ? ORDER[hoverSignal.section] : ''
      if (want !== wordWanted) { wordWanted = want; wordSince = now }
      if (wordWanted !== wordShown && (!wordWanted || now - wordSince > WORD_DWELL)) {
        if (!wordWanted || words.some((word) => word.id === wordWanted && word.form > 0)) wordShown = wordWanted
        else {
          const free = words.findIndex((word) => word.form === 0)
          if (free >= 0) { drawWord(free as 0 | 1, wordWanted, name, box); wordShown = wordWanted }
          else wordShown = BETWEEN // both busy: what is up lets go at once
        }
      }
      if (nameForm === 1 && !wordShown) return
      const step = (dt / GRADIENT.MORPH_S) * (wordShown ? 1 : HOME)
      const move = (form: number, on: boolean) => Math.max(0, Math.min(1, form + (on ? step : -step * LET_GO)))
      nameForm = move(nameForm, !wordShown)
      const faint = words[0].form < words[1].form ? 0 : 1
      words.forEach((word, i) => {
        word.form = move(word.form, !!wordShown && word.id === wordShown) // '' is the name, never an empty slot
        if (wordShown === BETWEEN && i === faint) word.form = Math.max(0, word.form - step * HURRY)
        // Forgotten once gone: with the same word in both, neither would ever come free.
        if (!word.form) word.id = ''
      })
      const shift = (i: number) => (words[i].top - box.top) / h
      scene.setMorph(nameForm, words[0].form, words[1].form, shift(0), shift(1))
    }

    // Pulses: a ripple from a click, or the centre, that pushes and fringes the type, the
    // liquid and the picture as it passes (pulseAt in shaders.ts).
    const pulses = [0, 1, 2].map(() => ({ x: 0, y: 0, amp: 0, since: 0, s: 1 }))
    let pulseSlot = 0
    let rippling = false
    function pulse(x: number, y: number, amp: number, s: number = GRADIENT.PULSE_S) {
      pulses[pulseSlot] = { x, y, amp, since: performance.now(), s }
      pulseSlot = (pulseSlot + 1) % pulses.length
    }
    const firePulse = (x: number, y: number, amp: number, s: number) => pulse(x / w, 1 - y / h, amp, s)
    pulseSignal.fire = firePulse
    function updatePulses(now: number) {
      pulses.forEach((p, i) => {
        const k = Math.max(0, now - p.since) / 1000 / p.s
        if (k >= 1) p.amp = 0
        scene.setPulse(i, p.x, p.y, Math.min(k, 1), p.amp)
        pulseSignal.now.set([p.x, p.y, Math.min(k, 1), p.amp], i * 4)
      })
      const on = pulses.some((p) => p.amp > 0)
      if (on || rippling) pulseSignal.heard.forEach((f) => f(on))
      rippling = on
    }

    // Artwork close-ups (data/sectionArt.ts): the dither gathers into the piece
    // of the section in view, or of the nav entry under the pointer. The hero
    // opens clean, then drifts through HERO_ART at random, on a timer or on a
    // click, spreading from the click.
    const artOn = !reduceMotion && GRADIENT.ART_STRENGTH > 0
    const slots = [{ form: 0, on: false, s: GRADIENT.ART_FORM_S }, { form: 0, on: false, s: GRADIENT.ART_FORM_S }]
    const prepared = new Map<ArtFrame, HTMLCanvasElement | null>() // null = on its way, or failed
    let artShown: ArtFrame | null = null
    let artWanted: ArtFrame | null = null
    let workLast: ArtFrame | null = null
    let workBefore = false // the piece before this one was a project's: its own comes back as fast
    let artSince = 0 // when the wanted piece last changed
    let artAt = 0
    let heroPiece: ArtFrame | null = null
    let heroNext: ArtFrame | null = null
    let heroBag: ArtFrame[] = [] // pieces not shown yet this round
    let heroHeld = 0 // seconds the hero has been clean, or its piece fully formed
    let loading = true
    let artFrom: { x: number; y: number } | null = null
    const ON_DARK = ['about', 'gallery', 'contact']
    const ART_DWELL = 120 // ms before a piece starts, so sweeping the nav or scrolling past stays calm

    function prepareArt(frame: ArtFrame) {
      if (prepared.has(frame)) return
      prepared.set(frame, null)
      const shape = artShape
      void artCloseup(frame, shape).then((c) => { if (shape === artShape) prepared.set(frame, c) })
    }
    function drawPiece() {
      if (heroBag.length === 0) heroBag = HERO_ART.filter((f) => f !== heroPiece)
      return heroBag.splice(Math.floor(Math.random() * heroBag.length), 1)[0]
    }
    function stepHero() {
      if (heroPiece) prepared.delete(heroPiece) // keep only this piece and the next in memory
      heroPiece = heroNext ?? drawPiece()
      heroNext = drawPiece()
      heroHeld = 0
    }
    function sectionInView() {
      for (const id of ORDER) {
        const r = document.getElementById(id)?.getBoundingClientRect()
        if (r && r.top <= h / 2 && h / 2 < r.bottom) return id
      }
      return null
    }
    function updateArt(now: number) {
      if (!artOn) return
      const dt = Math.min(now - artAt, 50) / 1000
      artAt = now
      const id = hoverSignal.section > 0 ? ORDER[hoverSignal.section] : sectionInView()
      const k = arrival()
      const away = departure()
      // None behind the art wall either: only the liquid, until its pictures have come apart.
      const p = aboutAt()
      const wallUp = p > -0.1 && p < 0.3
      // No picture while About turns into Projects, nor from there on: the Gallery is all pictures, and Contact is one.
      const between = hoverSignal.section <= 0 && ((k > 0.02 && k < 0.98) || away > 0.02)
      const want = between || wallUp ? null : id === 'hero' ? heroPiece : id === 'projects' && workSignal.art && hoverSignal.section <= 0 ? workSignal.art : id === 'contact' && ON_DARK.includes(sectionInView() ?? '') ? CONTACT_ON_DARK : (id && SECTION_ART[id]) || null
      if (loading) loading = document.querySelector('[data-loading]') !== null
      else if (!heroPiece) {
        heroNext ??= drawPiece()
        prepareArt(heroNext)
        heroHeld += dt
        if (heroHeld > GRADIENT.ART_FIRST_S) stepHero()
      }
      if (want !== artWanted) {
        if (artWanted && artWanted === workLast) prepared.delete(artWanted) // only the open project's is kept
        workLast = want && want === workSignal.art ? want : null
        artWanted = want
        artSince = now
      }
      // Wanted again while it was on its way out for one that never came: it starts over.
      if (want && want === artShown && !slots.some((s) => s.on)) artShown = null
      if (want !== artShown) {
        for (const s of slots) s.on = false
        if (want) prepareArt(want)
        const canvas = want && prepared.get(want)
        const free = slots.findIndex((s) => s.form === 0)
        if (want && canvas && free >= 0 && now - artSince > ART_DWELL) {
          // A click has already sent its full pulse. Over the hero, a change on
          // the timer or from the nav only gets a faint one, from the centre.
          if (!artFrom && sectionInView() === 'hero') {
            pulse(0.5, 0.5, GRADIENT.PULSE_SOFT)
          }
          scene.setArt(free as 0 | 1, canvas, GRADIENT.ART_STRENGTH * (want.strength ?? 1), id === 'hero' ? artFrom : want === workSignal.art && workSignal.from ? { x: workSignal.from.x / w, y: 1 - workSignal.from.y / h } : null)
          slots[free].s = want === workSignal.art || workBefore ? GRADIENT.ART_WORK_S : GRADIENT.ART_FORM_S
          workBefore = want === workSignal.art
          slots[free].on = true
          artShown = want
          artFrom = null
          if (id === 'hero') heroHeld = 0
        } else if (!want) artShown = null
      } else if (id === 'hero' && heroPiece && heroNext && !rippling && slots.some((s) => s.form === 1)) {
        prepareArt(heroNext)
        heroHeld += dt
        if (heroHeld > GRADIENT.ART_HOLD_S) stepHero()
      }
      for (const s of slots) {
        s.form = s.on ? Math.min(1, s.form + dt / s.s) : Math.max(0, s.form - dt / GRADIENT.ART_FADE_S)
      }
      scene.setArtForm(slots[0].form, slots[1].form)
    }
    function onClick(e: MouseEvent) {
      if (reduceMotion || !(e.target instanceof Element)) return
      // Controls keep still, but for those that ask for it.
      const own = e.target.closest('[data-pulse]')
      if (!own && e.target.closest('a, button, input, label, [role="button"], [role="dialog"], [data-loading]')) return
      const box = own && e.detail === 0 ? own.getBoundingClientRect() : null // pressed with a key: from its middle
      const at = box
        ? { x: (box.left + box.width / 2) / w, y: 1 - (box.top + box.height / 2) / h }
        : { x: e.clientX / w, y: 1 - e.clientY / h }
      pulse(at.x, at.y, 1)
      if (!artOn || sectionInView() !== 'hero' || artWanted !== artShown) return // one change at a time
      artFrom = at
      stepHero()
    }

    // Hero → About ink flood. In: the Hero scrolling away (full just before
    // About pins). Out: About progress 0.27→0.39, after the art wall has
    // developed on the ink. Origin: the name's centre. Once full, the ink turns to
    // About's own liquid, white over dark, for the wall to hang on.
    const smooth = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x) }
    const WET = [-0.03, 0.04]
    let floodNow = 0
    /** About progress, below 0 while the Hero is still leaving. */
    function aboutAt() {
      const about = document.getElementById('about')
      return about ? progressAt(-about.getBoundingClientRect().top / (isMobile ? screenHeight() : h), isMobile) : -1
    }
    function updateFlood() {
      const hero = document.getElementById('hero')
      if (!hero) return
      const r = hero.getBoundingClientRect()
      let k = Math.max(0, Math.min(1, (-r.top / r.height - 0.03) / 0.85))
      const p = aboutAt()
      if (k > 0) {
        k *= 1 - smooth((p - 0.27) / 0.12)
      }
      let ox = 0.3
      let oy = 0.3
      const name = hero.querySelector('g[data-gl-text]')
      if (name) {
        const b = name.getBoundingClientRect()
        if (b.width > 0) { ox = (b.left + b.width / 2) / w; oy = 1 - (b.top + b.height / 2) / h }
      }
      floodNow = k
      scene.setFlood(k, ox, oy, smooth((p - WET[0]) / (WET[1] - WET[0])))
    }

    const arrival = () => {
      const r = document.getElementById('about')?.getBoundingClientRect()
      return r ? arrivalOf(r, isMobile) : -1
    }
    const departure = () => {
      const r = document.getElementById('gallery')?.getBoundingClientRect()
      return r ? departureOf(r, isMobile) : -1
    }
    function updateRise() {
      const up = Math.min(rise(arrival()), light(departure()))
      const there = document.getElementById('contact')?.getBoundingClientRect()
      const day = there ? dayRise(contactAt(there)) : 0 // Contact, until it is night in New York
      const look = campLook()
      const ink = campInk()
      if (day > 0) { scene.setRise(look.day > 0 ? day : 0, look.paper, w, h, look.day, ink); return }
      scene.setRise(up < 1 ? up : 0, SECTION_PALETTES.projects.base[0], w, h)
    }

    function draw(now: number) {
      rafId = requestAnimationFrame(draw)
      if (frameMs && now - lastDraw < frameMs) return
      lastDraw = now
      // Lift the pointer shortly after motion stops (no new force injected).
      if (now - pointer.lastMove > 90) { pointer.dx = 0; pointer.dy = 0; pointer.down = false }
      drawText()
      updateFlood()
      updateRise()
      updateArt(now)
      updatePulses(now)
      updateWords(now)
      // Never on screen with the name, which has the same dissolve to itself.
      if (headForm < 1 || headWas < 1) scene.setMorph(headForm, 0, 0, 0, 0, headForm < 1 ? HEAD_DRIFT : 1)
      headWas = headForm
      boxType()
      scene.update({
        pointer,
        ambient: true,
        time: (now - start) / 1000,
        iters: isMobile ? SIM.JACOBI_MOBILE : SIM.JACOBI,
        palette: paletteNow(),
      })
      answerProbe(now)
    }

    // Tell the nav how light the canvas is behind its entries (toneSignal.ts).
    let lastProbe = 0
    let probeScroll = -1
    let undecided = false
    let disposed = false
    function answerProbe(now: number) {
      const { probe } = toneSignal
      const busy = undecided || window.scrollY !== probeScroll || hoverStrength > 0.01 || now - pointer.lastMove < 600
      const tones = scene.readTones()
      if (tones && probe?.points().length === tones.length) undecided = probe.answer(tones)
      if (!probe || now - lastProbe < (busy ? 90 : 900)) return
      if (!scene.askTones(probe.points())) return
      lastProbe = now
      probeScroll = window.scrollY
    }

    resize()
    window.addEventListener('resize', resize)
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseleave', onLeave)
    window.addEventListener('click', onClick)
    window.addEventListener('touchstart', onTouch, { passive: true })
    window.addEventListener('touchmove', onTouch, { passive: true })
    window.addEventListener('touchend', onTouchEnd, { passive: true })

    if (reduceMotion) {
      scene.renderStatic(paletteNow()) // single static frame
      onReady()
    } else {
      // Warm the field up front so the first frame is already a developed
      // liquid (Hero holds the centre on load → its high-energy stir).
      // prewarm is batched-async so the loading screen can animate between chunks.
      scene.prewarm({
        steps: isMobile ? 90 : 150,
        iters: isMobile ? SIM.JACOBI_MOBILE : SIM.JACOBI,
        palette: paletteNow(),
      }).then(() => {
        if (disposed) return // unmounted mid-warm-up (StrictMode does this in dev)
        onReady()
        void introOpened.then(() => {
          warm = true
          if (!disposed && !rafId && !document.hidden) rafId = requestAnimationFrame(draw)
        })
      })
    }

    const onVisibility = () => {
      if (document.hidden) {
        if (rafId) { cancelAnimationFrame(rafId); rafId = null }
      } else if (!rafId && !reduceMotion && warm) {
        rafId = requestAnimationFrame(draw)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      disposed = true
      if (rafId) cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseleave', onLeave)
      window.removeEventListener('click', onClick)
      pulseSignal.now.fill(0)
      pulseSignal.heard.forEach((f) => f(false))
      if (pulseSignal.fire === firePulse) pulseSignal.fire = null
      window.removeEventListener('touchstart', onTouch)
      window.removeEventListener('touchmove', onTouch)
      window.removeEventListener('touchend', onTouchEnd)
      document.removeEventListener('visibilitychange', onVisibility)
      delete document.documentElement.dataset.glText
      scene.dispose()
    }
  }, [reduceMotion, isMobile, onReady])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      style={{
        position: 'fixed', inset: 0,
        width: '100%', height: isMobile ? '100lvh' : '100%',
        zIndex: -1, pointerEvents: 'none',
      }}
    />
  )
}
