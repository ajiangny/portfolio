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
import useMediaQuery from '../../hooks/useMediaQuery'
import { SECTIONS } from '../../config/sections'
import { FluidScene } from './three/FluidScene'
import { SECTION_PALETTES, GRADIENT, SIM } from './gradientConfig'
import { selectPalette } from './paletteSelect'
import { lerp3, type Vec3 } from './colors'
import { toneSignal } from './toneSignal'
import { hoverSignal } from './hoverSignal'
import { accentSignal } from '../../style/accent'
import { useLoadingContext } from '../../context/LoadingContext'

const ORDER = SECTIONS.map((s) => s.id)

export default function FluidGradient() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const isMobile = useMediaQuery('(max-width: 767px)')
  const { onReady } = useLoadingContext()

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const scene = new FluidScene(canvas)
    if (!scene.supported) { scene.dispose(); return } // CSS cream fallback
    scene.setSimRes(isMobile ? SIM.RES_MOBILE : SIM.RES)
    scene.setDyeScale(isMobile ? GRADIENT.MOBILE_DYE_SCALE : 1)

    let w = 0
    let h = 0
    let rafId: number | null = null
    let lastDraw = 0
    const start = performance.now()
    const frameMs = isMobile ? GRADIENT.FRAME_MS_MOBILE : 0

    // Hero nav hover preview: eased crossfade toward the hovered section's
    // palette while Hero holds the viewport centre. `hoverDestId` persists
    // through the fade-out so leaving a blob eases back to Hero, not snaps, and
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
    // Elements marked [data-gl-text] (the Hero/Contact wordmark) are traced
    // into a canvas every frame at their live on-screen position (including
    // each letter's elastic offset) and composited inside the shader, so the
    // flow bends and splits the letters like the background. The DOM copy
    // turns transparent (html[data-gl-text="on"] in index.css) but stays for
    // screen readers and pointer events. Reduced motion keeps the DOM type.
    const textCanvas = reduceMotion ? null : document.createElement('canvas')
    const tctx = textCanvas?.getContext('2d') ?? null
    const pathCache = new WeakMap<SVGPathElement, { d: string; p: Path2D }>()
    let textWasDrawn = false
    if (textCanvas && tctx) {
      scene.setTextCanvas(textCanvas)
      scene.setTextFlow(isMobile ? GRADIENT.MOBILE_TEXT_FLOW : 1)
      document.documentElement.dataset.glText = 'on'
    }

    function drawText() {
      if (!textCanvas || !tctx) return
      const k = textCanvas.width / (w || 1)
      tctx.setTransform(1, 0, 0, 1, 0, 0)
      tctx.clearRect(0, 0, textCanvas.width, textCanvas.height)
      let drew = false
      for (const g of document.querySelectorAll<SVGGElement>('g[data-gl-text]')) {
        const r = g.getBoundingClientRect()
        if (r.bottom < 0 || r.top > h || r.width === 0) continue
        let alpha = 1
        for (let el: Element | null = g; el && el !== document.body; el = el.parentElement) {
          alpha *= parseFloat(getComputedStyle(el).opacity) || 0
          if (alpha <= 0.001) break
        }
        if (alpha <= 0.001) continue
        tctx.globalAlpha = alpha
        tctx.fillStyle = '#000'
        for (const path of g.querySelectorAll('path')) {
          const m = path.getScreenCTM()
          if (!m) continue
          const d = path.getAttribute('d') ?? ''
          let c = pathCache.get(path)
          if (!c || c.d !== d) { c = { d, p: new Path2D(d) }; pathCache.set(path, c) }
          tctx.setTransform(m.a * k, m.b * k, m.c * k, m.d * k, m.e * k, m.f * k)
          tctx.fill(c.p)
        }
        drew = true
      }
      if (drew || textWasDrawn) scene.markTextDirty()
      textWasDrawn = drew
    }

    function resize() {
      const base = Math.min(window.devicePixelRatio || 1, 2)
      const dpr = isMobile ? base * GRADIENT.MOBILE_SCALE : base
      w = window.innerWidth
      h = window.innerHeight
      scene.resize(w, h, dpr)
      if (textCanvas) {
        // Full device resolution even on phones (the field itself runs at
        // half res there), so the letters stay sharp.
        const ts = Math.max(1, base * GRADIENT.TEXT_SCALE)
        textCanvas.width = Math.max(2, Math.round(w * ts))
        textCanvas.height = Math.max(2, Math.round(h * ts))
      }
    }

    // Projects colour coding: the Projects ink eases toward the accent of the
    // card in view (style/accent.ts), and back to graphite when there is none.
    const PROJECTS = SECTION_PALETTES.projects
    let projInk = PROJECTS.ink

    function paletteNow() {
      projInk = lerp3(projInk, accentSignal.rgb ?? PROJECTS.ink, 0.08)
      const palettes = { ...SECTION_PALETTES, projects: { ...PROJECTS, ink: projInk } }
      const centerY = h / 2
      const rects = ORDER.map((id) => {
        const el = document.getElementById(id)
        if (!el) return null
        const r = el.getBoundingClientRect()
        return { top: r.top, bottom: r.bottom, height: r.height }
      })
      const pal = selectPalette(rects, centerY, ORDER, palettes, GRADIENT.SEAM_FADE)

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

      const dest = SECTION_PALETTES[hoverDestId]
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
        energy: pal.energy, // hover only fires on Hero, so keep Hero's stir
      }
    }

    // Hero → About ink flood. In: the Hero scrolling away (full just before
    // About pins). Out: About progress 0.27→0.39, after the art wall has
    // developed on the ink. Origin: the name's centre.
    const smooth = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x) }
    function updateFlood() {
      const hero = document.getElementById('hero')
      if (!hero) return
      const r = hero.getBoundingClientRect()
      let k = Math.max(0, Math.min(1, (-r.top / r.height - 0.03) / 0.85))
      const about = document.getElementById('about')
      if (about && k > 0) {
        const p = -about.getBoundingClientRect().top / (h * 6)
        k *= 1 - smooth((p - 0.27) / 0.12)
      }
      let ox = 0.3
      let oy = 0.3
      const name = hero.querySelector('g[data-gl-text]')
      if (name) {
        const b = name.getBoundingClientRect()
        if (b.width > 0) { ox = (b.left + b.width / 2) / w; oy = 1 - (b.top + b.height / 2) / h }
      }
      scene.setFlood(k, ox, oy)
    }

    function draw(now: number) {
      rafId = requestAnimationFrame(draw)
      if (frameMs && now - lastDraw < frameMs) return
      lastDraw = now
      // Lift the pointer shortly after motion stops (no new force injected).
      if (now - pointer.lastMove > 90) { pointer.dx = 0; pointer.dy = 0; pointer.down = false }
      drawText()
      updateFlood()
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
      if (!probe || now - lastProbe < (busy ? 90 : 900)) return
      lastProbe = now
      probeScroll = window.scrollY
      undecided = probe.answer(probe.points().map((p) => scene.sampleTone(p.x, p.y)))
    }

    resize()
    window.addEventListener('resize', resize)
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseleave', onLeave)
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
        rafId = requestAnimationFrame(draw)
      })
    }

    const onVisibility = () => {
      if (document.hidden) {
        if (rafId) { cancelAnimationFrame(rafId); rafId = null }
      } else if (!rafId && !reduceMotion) {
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
        width: '100%', height: '100%',
        zIndex: -1, pointerEvents: 'none',
      }}
    />
  )
}
