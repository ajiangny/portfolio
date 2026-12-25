/**
 * Cursor.tsx — custom ink cursor (fine-pointer devices only)
 *
 * A small white drop with mix-blend-difference tracks the pointer 1:1, so it
 * self-inverts over light surfaces. It swells over interactive elements and
 * drags a short ink trail whose length follows the pointer's speed. Over
 * [data-cursor-pill] targets (the nav entries) it melts into a pill behind the
 * text, or with the value "round" (monogram, gear) into a seal behind the icon;
 * that shape is painted into the nav's own [data-cursor-goo] path, solid and
 * under the type. With the value "outline" (the bonsai's months) the drop opens
 * into a liquid line round the target's first child, leaving what is inside as it is;
 * with "blend" (its years) it is a solid pill that inverts the type itself, and with
 * "fill" (what a dog can be asked) the same, exactly the target's size, or with
 * "word" (the bio's keywords) just round a word in a line of text. On the
 * Spotify player, "disc" (buttons) is the same but round, "ring" (the record) a
 * liquid rim round the target that the drop runs into at the edge, and "bead"
 * (the bars) a strand from [data-cursor-thumb] to the drop, which keeps to the bar. 
 *
 * Round a picture ("frame") a thin frame opens out of the drop, which stays free
 * inside. That frame, and the [data-rule] lines within [data-cursor-lines], are
 * liquid too: a drop that comes near one reaches over and runs into it.
 *
 * Over [data-cursor-label] targets the drop runs to the target's top edge and a
 * bubble with the name in it wells up out of it, joined by a neck that points at
 * the target and follows it if it moves; on leaving it all drains back. That one is solid, so the name reads on anything.
 *
 * Mounted once in App. Adds `has-custom-cursor` to <html>, which hides the
 * native cursor via index.css. The drop is redrawn outside React, once a frame
 * and only while something moves (outline: style/goo.ts).
 */
import { useEffect, useRef, useState } from 'react'
import { useMotionValue, useReducedMotion } from 'framer-motion'
import { cursorCover } from './style/cursorCover'
import { gooPath, MELT, type Drop, type Pill } from './style/goo'

const R_REST = 5         // px, drop radius
const R_CLICKABLE = 11   // over links and buttons
const R_PILL = 8         // inside a nav pill, where it shows as a bulge at the rim
const TRAIL = 7          // drops following the pointer
const TRAIL_LAG = 0.012  // s each drop lags the one before it
const TRAIL_MAX = 130    // px
const PILL_HALF_H = 17   // px
const WORD = { PAD_X: 4, PAD_Y: 1.5, R: 3 } // a pill in running text: px it stands out from its word, and the drop inside
const PILL_INSET = 2     // px between the entry's box and its pill
const OUTLINE = { PAD: 2, CORNER: 3, LINE: 1.5, R: 6 } // px; R: the drop inside it
const DISC_PAD = 3       // px round a round button
const RING = { PAD: 5, BAND: 2.25, NEAR: 16 } // px off the record; thickness, inwards (both as in vinyl.ts); how near the drop runs into one that is already there
const BEAD = { R: 6, LINE: 2.5 }    // px; LINE: half the strand's thickness
const FRAME = { PAD: 4, LINE: 1 }     // px off the picture; half its thickness
const STRAND = { REACH: 22, HALF: 62, LINE: 1 } // px between drop and line at which they join; how much of the line gives, each way; half its thickness
const BUBBLE = { PAD: 13, HALF_H: 14, UP: 27, R: 5.5, GAP: 5, EDGE: 8 } // px; UP: off the drop; R: the drop, GAP above the target
const SEAL_PAD = 8       // px round an icon ([data-cursor-pill="round"])
const INTERACTIVE =
  'a, button, input, textarea, select, [role="button"], [role="slider"], [data-cursor-label]'

export default function Cursor() {
  const [enabled, setEnabled] = useState(false)
  const [visible, setVisible] = useState(false)
  const [clickable, setClickable] = useState(false)
  const x = useMotionValue(-100)
  const y = useMotionValue(-100)
  const reduce = useReducedMotion()
  const svgRef = useRef<SVGSVGElement | null>(null)
  const bubbleRef = useRef<SVGSVGElement | null>(null)
  const nameRef = useRef<HTMLSpanElement | null>(null)
  // What the drop is doing, for the drawing loop.
  const mode = useRef({ radius: 0, pill: null as HTMLElement | null, label: null as Element | null, lines: null as Element | null })
  const wake = useRef(() => {})

  // Mouse/trackpad present? (re-checked live — hybrid tablets can dock/undock)
  useEffect(() => {
    const mq = window.matchMedia('(pointer: fine)')
    const sync = () => setEnabled(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    if (!enabled) return
    document.documentElement.classList.add('has-custom-cursor')

    let labelEl: Element | null = null
    const readLabel = () => {
      mode.current.label = labelEl?.hasAttribute('data-cursor-label') ? labelEl : null
      wake.current()
    }
    const onMove = (e: MouseEvent) => {
      x.set(e.clientX)
      y.set(e.clientY)
      setVisible(true)

      const t = e.target instanceof Element ? e.target : null
      labelEl = t?.closest('[data-cursor-label]') ?? null
      readLabel()
      setClickable(!!t?.closest(INTERACTIVE) && !t.closest('[data-cursor-hold]')) // holding a dog
      mode.current.pill = t?.closest<HTMLElement>('[data-cursor-pill]') ?? null
      mode.current.lines = t?.closest('[data-cursor-lines]') ?? null
      if (!mode.current.pill) {
        const near = t?.closest('.player')?.querySelector<HTMLElement>('[data-ringed]')
        const b = near?.getBoundingClientRect()
        if (b && Math.hypot(e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2) < b.width / 2 + RING.PAD + RING.NEAR) mode.current.pill = near!
      }
      wake.current()
    }
    // A target can change its label while hovered (e.g. a toggle that flips
    // "Sound on" / "Sound off" on click), so follow the attribute live.
    const labelWatch = new MutationObserver((records) => {
      if (records.some((r) => r.target === labelEl)) readLabel()
    })
    labelWatch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-cursor-label'] })
    const onLeave = () => { mode.current.pill = null; mode.current.label = null; mode.current.lines = null; setVisible(false) }

    window.addEventListener('mousemove', onMove, { passive: true })
    // Things also slide under a pointer that is not moving (the nav's list as it opens).
    window.addEventListener('mouseover', onMove, { passive: true })
    document.documentElement.addEventListener('mouseleave', onLeave)
    return () => {
      document.documentElement.classList.remove('has-custom-cursor')
      labelWatch.disconnect()
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseover', onMove)
      document.documentElement.removeEventListener('mouseleave', onLeave)
    }
  }, [enabled, x, y])

  useEffect(() => {
    mode.current.radius = !visible ? 0 : clickable ? R_CLICKABLE : R_REST
    wake.current()
  }, [visible, clickable])

  // ── The drop ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (!enabled) return
    const svg = svgRef.current
    const own = svg?.querySelector('path')
    const rim = svg?.querySelector('rect')
    const bubble = bubbleRef.current
    const bubbleInk = bubble?.querySelector('path')
    const name = nameRef.current
    if (!svg || !own || !rim || !bubble || !bubbleInk || !name) return
    let said = ''
    let nameHalf = 0
    let raf = 0
    let last = 0
    let shown = false
    let boxed = false
    let navPath: Element | null = null
    let inked: Element | null = null // the nav entry it is under, whose type turns over with it
    let isDrop = false // the pill is the drop itself, not ink under the nav's type
    let kind: string | undefined
    let held: HTMLElement | null = null // the playing record whose ring is drawn here for now
    let outline = false // …and hollow
    const drops: Drop[] = Array.from({ length: TRAIL + 1 }, () => ({ x: x.get(), y: y.get(), r: 0 }))
    const radius = { v: 0, d: 0 }
    const melt = { v: 0, d: 0 } // 0 = just the drop, 1 = a full pill
    const box = { x: { v: 0, d: 0 }, y: { v: 0, d: 0 }, hw: { v: 0, d: 0 }, hh: { v: 0, d: 0 } }

    // The stretch of a line that the drop has run into, or is near: along it (x or y), and how far it gives.
    const strand = { el: null as HTMLElement | null, flat: true, line: 0, lo: 0, hi: 0, at: { v: 0, d: 0 }, w: { v: 0, d: 0 } }
    const heal = () => { for (const k of ['--gap-from', '--gap-to']) strand.el?.style.removeProperty(k); strand.el = null }

    const spring = (s: { v: number; d: number }, to: number, dt: number, k: number, c: number) => {
      if (reduce) { s.v = to; s.d = 0; return }
      s.d += ((to - s.v) * k - s.d * c) * dt
      s.v += s.d * dt
    }

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30)
      last = now
      const px = x.get()
      const py = y.get()
      // It may also go from under a pointer that is not moving (a dog's bubbles, once one is chosen).
      const pointed = mode.current.pill
      const seen = pointed?.isConnected && pointed.checkVisibility?.({ visibilityProperty: true }) !== false ? pointed : null
      // …and text may scroll away under it.
      const word = seen?.dataset.cursorPill === 'word' ? seen.getBoundingClientRect() : undefined
      const target = word && (px < word.left - 3 || px > word.right + 3 || py < word.top - 3 || py > word.bottom + 3) ? null : seen

      // A dog may walk or leap out from under a pointer that is not moving.
      const named = target ? undefined : mode.current.label?.isConnected ? mode.current.label.getBoundingClientRect() : undefined
      const over = named && px > named.left - 6 && px < named.right + 6 && py > named.top - 6 && py < named.bottom + 6
      const label = over ? mode.current.label!.getAttribute('data-cursor-label') : null
      const under = !!named && named.top < 2 * BUBBLE.UP + BUBBLE.EDGE // no room above

      // Coming on screen: start from here, not from the last exit.
      if (!shown && radius.v < 0.2) for (const d of drops) { d.x = px; d.y = py }
      shown = mode.current.radius > 0
      const hug = target?.dataset.cursorPill === 'outline' ? target.firstElementChild?.getBoundingClientRect() : undefined
      const on = target?.dataset.cursorPill
      // A playing record has its ring already: it is taken over whole, for the drop to
      // run into, and handed back the same way.
      const ringed = on === 'ring' && target!.hasAttribute('data-ringed') ? target : null
      if (ringed) { melt.v = 1; melt.d = 0 } else if (held && target !== held) { melt.v = melt.d = 0; boxed = false; kind = undefined }
      if (ringed !== held) {
        held?.removeAttribute('data-held')
        ringed?.setAttribute('data-held', '')
        held = ringed
      }
      const wantR = target && shown ? (hug ? OUTLINE.R : on === 'bead' ? BEAD.R : on === 'ring' || on === 'frame' ? R_REST : on === 'word' ? WORD.R : R_PILL) : label ? BUBBLE.R : mode.current.radius
      // Two half steps keep the springs steady at 30fps.
      for (let n = 0; n < 2; n++) {
        spring(radius, wantR, dt / 2, 550, 38)
        spring(melt, target || label ? 1 : 0, dt / 2, 300, target ? 25 : label ? 22 : 32)
      }

      // The trail: each drop chases the one ahead, so its length is the speed.
      drops[0].x = px
      drops[0].y = py
      if (hug) {
        // Keep the drop inside the outline, so it leads sideways but never dents a settled line.
        const inX = Math.max(0, hug.width / 2 + OUTLINE.PAD - OUTLINE.R)
        const cx = hug.left + hug.width / 2
        const into = Math.min(Math.max(melt.v, 0), 1)
        drops[0].x += (Math.max(cx - inX, Math.min(cx + inX, px)) - px) * into
        drops[0].y += (hug.top + hug.height / 2 - py) * into
      }
      const bar = on === 'bead' ? target!.getBoundingClientRect() : undefined
      if (bar) {
        const into = Math.min(Math.max(melt.v, 0), 1)
        drops[0].x += (Math.max(bar.left, Math.min(bar.right, px)) - px) * into
        drops[0].y += (bar.top + bar.height / 2 - py) * into
      }
      if (label && named) {
        const into = Math.min(Math.max(melt.v, 0), 1)
        drops[0].x += (named.left + named.width / 2 - px) * into
        drops[0].y += ((under ? named.bottom + BUBBLE.GAP : named.top - BUBBLE.GAP) - py) * into
      }
      let room = TRAIL_MAX
      const chase = reduce ? 1 : 1 - Math.exp(-dt / TRAIL_LAG)
      let moving = 0
      for (let i = 1; i <= TRAIL; i++) {
        const a = drops[i - 1]
        const b = drops[i]
        b.x += (a.x - b.x) * chase
        b.y += (a.y - b.y) * chase
        const len = Math.hypot(b.x - a.x, b.y - a.y)
        if (len > room) { b.x = a.x + ((b.x - a.x) * room) / len; b.y = a.y + ((b.y - a.y) * room) / len }
        room = Math.max(0, room - len)
        moving += len
      }
      // Fast strokes pull ink out of the head; the tail thins, then beads.
      const stretch = Math.min(moving / TRAIL_MAX, 1)
      const r = Math.max(radius.v, 0)
      drops.forEach((d, i) => {
        const t = i / TRAIL
        d.r = i === 0 ? r * (1 - 0.18 * stretch) : Math.min(r, R_REST + 1) * (0.92 - 0.74 * t + (i === TRAIL ? 0.16 : 0))
      })

      let pill: Pill | null = null
      if (target) {
        const b = hug ?? target.getBoundingClientRect()
        const swap = kind !== on
        const seal = on === 'round' ? (target.firstElementChild?.clientWidth ?? 0) / 2 + SEAL_PAD : 0
        const fresh = !boxed || (swap && (on === 'ring' || on === 'bead' || on === 'frame' || kind === 'frame')) // a new pill grows in place; a live one slides over
        kind = on
        boxed = true
        outline = on === 'outline'
        isDrop = !!on && on !== 'round'
        const round = on === 'disc' ? b.width / 2 + DISC_PAD : on === 'ring' ? b.width / 2 + RING.PAD : 0
        const thumb = bar && target.querySelector('[data-cursor-thumb]')?.getBoundingClientRect()
        const tx = thumb ? thumb.left + thumb.width / 2 : 0
        const to = thumb ? {
          x: (tx + drops[0].x) / 2,
          y: b.top + b.height / 2,
          hw: Math.abs(tx - drops[0].x) / 2 + BEAD.LINE,
          hh: BEAD.LINE,
        } : on === 'frame' ? { x: b.left + b.width / 2, y: b.top + b.height / 2, hw: b.width / 2 + FRAME.PAD, hh: b.height / 2 + FRAME.PAD } : on === 'word' ? { x: b.left + b.width / 2, y: b.top + b.height / 2, hw: b.width / 2 + WORD.PAD_X, hh: b.height / 2 + WORD.PAD_Y } : on === 'fill' ? { x: b.left + b.width / 2, y: b.top + b.height / 2, hw: b.width / 2, hh: b.height / 2 } : round ? { x: b.left + b.width / 2, y: b.top + b.height / 2, hw: round, hh: round } : {
          x: b.left + b.width / 2,
          y: b.top + b.height / 2,
          hw: outline ? b.width / 2 + OUTLINE.PAD : seal || b.width / 2 - PILL_INSET,
          hh: outline ? b.height / 2 + OUTLINE.PAD : seal || PILL_HALF_H,
        }
        for (const k of ['x', 'y', 'hw', 'hh'] as const) {
          if (fresh) { box[k].v = to[k]; box[k].d = 0 }
          else for (let n = 0; n < 2; n++) spring(box[k], to[k], dt / 2, 420, 32)
        }
      }
      if (label && named) {
        const tail = { x: named.left + named.width / 2, y: under ? named.bottom + BUBBLE.GAP : named.top - BUBBLE.GAP }
        if (label !== said) {
          said = name.textContent = label
          nameHalf = name.offsetWidth / 2
        }
        const hw = nameHalf + BUBBLE.PAD
        const to = {
          // Mostly to the right, like a word bubble, and never off the screen.
          x: Math.max(hw + BUBBLE.EDGE, Math.min(window.innerWidth - hw - BUBBLE.EDGE, tail.x + hw * 0.4)),
          y: tail.y + (under ? BUBBLE.UP : -BUBBLE.UP),
          hw,
          hh: BUBBLE.HALF_H,
        }
        const fresh = !boxed || kind !== 'label'
        kind = 'label'
        boxed = true
        outline = false
        isDrop = true
        for (const k of ['x', 'y', 'hw', 'hh'] as const) {
          if (fresh) { box[k].v = to[k]; box[k].d = 0 }
          else for (let n = 0; n < 2; n++) spring(box[k], to[k], dt / 2, 620, 32)
        }
      }
      // Growing out of (and draining back into) the drop.
      const m = Math.max(melt.v, 0)
      if (!target && !label && m < 0.02) { boxed = false; kind = undefined }
      if (m > 0.02) {
        pill = {
          x: px + (box.x.v - px) * Math.min(m, 1),
          y: py + (box.y.v - py) * Math.min(m, 1),
          hw: box.hw.v * m,
          hh: box.hh.v * Math.min(m, 1.08),
          // Round while it is mostly drop, squarer as it closes on the target.
          r: outline ? OUTLINE.CORNER + (1 - Math.min(m, 1)) * 20 : undefined,
          band: kind === 'ring' ? RING.BAND + Math.max(0, 1 - m) * box.hh.v : undefined,
        }
      }

      // The frame is drawn apart from the drop: it is far too large to trace.
      const sheet = kind === 'frame' ? pill : null
      if (sheet) {
        pill = null
        for (const [k, v] of [['x', sheet.x - sheet.hw - px], ['y', sheet.y - sheet.hh - py], ['width', sheet.hw * 2], ['height', sheet.hh * 2], ['rx', 2 + Math.max(0, 1 - m) * 40]] as const) rim.setAttribute(k, v.toFixed(2))
      }
      rim.style.display = sheet ? '' : 'none'

      // Liquid lines: the nearest one within reach of the drop gives way to it.
      const offers: { el: HTMLElement | null; flat: boolean; line: number; lo: number; hi: number; off: number }[] = []
      const offer = (el: HTMLElement | null, flat: boolean, line: number, lo: number, hi: number) => {
        const [along, across] = flat ? [px, py] : [py, px]
        const off = Math.abs(across - line) - r
        if (off < STRAND.REACH && along > lo && along < hi ) offers.push({ el, flat, line, lo, hi, off })
      }
      if (!shown || label) { /* nothing to reach for */ }
      else if (sheet && target && m > 0.9) {
        const [l, t, w, h] = [sheet.x - sheet.hw, sheet.y - sheet.hh, sheet.x + sheet.hw, sheet.y + sheet.hh]
        offer(null, true, t, l, w); offer(null, true, h, l, w); offer(null, false, l, t, h); offer(null, false, w, t, h)
      } else if (!target && mode.current.lines?.isConnected) {
        for (const el of mode.current.lines.querySelectorAll<HTMLElement>('[data-rule]')) {
          if (Number(el.style.opacity || 1) < 1) continue // still forming
          const b = el.getBoundingClientRect()
          offer(el, true, b.top + b.height / 2, b.left, b.right)
        }
      }
      const got = offers.sort((a, b) => a.off - b.off).at(0)
      if (got && (strand.w.v < 1 || got.el !== strand.el || got.flat !== strand.flat || (!got.el && Math.abs(got.line - strand.line) > 40))) {
        heal()
        strand.at.v = got.flat ? px : py
        strand.at.d = strand.w.v = strand.w.d = 0
      }
      if (got) Object.assign(strand, { el: got.el, flat: got.flat, line: got.line, lo: got.lo, hi: got.hi })
      else if (strand.el) { const b = strand.el.getBoundingClientRect(); strand.line = b.top + b.height / 2 } // it may be scrolling
      const give = got ? Math.min(1, 1 - Math.max(0, got.off) / STRAND.REACH) : 0
      for (let n = 0; n < 2; n++) {
        spring(strand.w, STRAND.HALF * give * (2 - give), dt / 2, 380, 30)
        spring(strand.at, strand.flat ? px : py, dt / 2, 700, 44)
      }
      if (!pill && strand.w.v > 1 && (strand.el || sheet)) {
        const c = strand.el && cursorCover.box
        const cut = c && strand.line > c.top && strand.line < c.bottom ? c : null
        const a = Math.max(strand.lo, strand.at.v - strand.w.v, cut && px > cut.right ? cut.right : -Infinity)
        const b = Math.min(strand.hi, strand.at.v + strand.w.v, cut && px < cut.left ? cut.left : Infinity)
        if (b > a) {
          const [mid, half] = [(a + b) / 2, (b - a) / 2]
          pill = strand.flat ? { x: mid, y: strand.line, hw: half, hh: STRAND.LINE } : { x: strand.line, y: mid, hw: STRAND.LINE, hh: half }
          isDrop = true
          outline = false
          // The real line steps aside there, as the drop inverts what is under it.
          strand.el?.style.setProperty('--gap-from', `${(a - strand.lo + 0.4).toFixed(1)}px`)
          strand.el?.style.setProperty('--gap-to', `${(b - strand.lo - 0.4).toFixed(1)}px`)
        }
      } else heal()

      const inNav = pill && !isDrop
      // An outline is only liquid while it moves: at rest its corners stay true.
      const away = Math.max(0, Math.abs(drops[0].x - box.x.v) - (box.hw.v - OUTLINE.R)) / 10
      const goo = pill && outline ? Math.max(1, MELT * Math.min(1, Math.max(away, 1 - m))) : MELT
      const d = r > 0.2 || pill ? gooPath(drops, pill, inNav ? 0 : px, inNav ? 0 : py, goo) : ''
      const entry = inNav ? target : null
      if (entry !== inked) {
        inked?.removeAttribute('data-inked')
        entry?.setAttribute('data-inked', '')
        inked = entry
      }
      if (inNav) {
        navPath ??= document.querySelector('[data-cursor-goo]')
        if (target) navPath?.setAttribute('data-ink', target.dataset.tone ?? 'light')
        navPath?.setAttribute('d', d)
        own.setAttribute('d', '')
        bubbleInk.setAttribute('d', '')
        name.style.opacity = '0'
      } else {
        navPath?.setAttribute('d', '')
        navPath = null
        svg.style.transform = `translate(${px}px, ${py}px)`
        const speaks = kind === 'label' && pill
        own.setAttribute('d', speaks ? '' : d)
        bubbleInk.setAttribute('d', speaks ? d : '')
        name.style.opacity = speaks ? String(Math.max(0, Math.min(1, (m - 0.55) / 0.35))) : '0'
        if (speaks) {
          bubble.style.transform = svg.style.transform
          name.style.transform = `translate(${pill!.x}px, ${pill!.y}px) translate(-50%, -50%) scale(${Math.min(m, 1)})`
        }
        // Solid as a drop, hollow once it has opened.
        const hollow = pill && outline ? Math.min(m, 1) : 0
        own.setAttribute('fill-opacity', String(Math.max(0, 1 - hollow * 1.15)))
        own.setAttribute('stroke-width', String(OUTLINE.LINE * hollow))
      }

      const settled = !strand.el && !target && !label && moving < 0.3 && m < 0.02 && Math.abs(radius.v - wantR) < 0.05 && Math.abs(radius.d) < 0.5
      raf = settled ? 0 : requestAnimationFrame(frame)
    }
    wake.current = () => {
      if (raf) return
      last = performance.now()
      raf = requestAnimationFrame(frame)
    }
    wake.current()
    return () => {
      cancelAnimationFrame(raf)
      wake.current = () => {}
      heal()
      navPath?.setAttribute('d', '')
      inked?.removeAttribute('data-inked')
      held?.removeAttribute('data-held')
    }
  }, [enabled, reduce, x, y])

  if (!enabled) return null

  // The blend must live on the transformed element itself: a transformed
  // ANCESTOR creates a stacking context that isolates mix-blend-mode from the
  // page, killing the inversion.
  return (
    <>
      {/* The drop: difference against the page inverts it over light surfaces.
          A zero-size svg that overflows, so only the ink itself is blended. */}
      <svg
        ref={svgRef}
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 z-10050"
        width={1}
        height={1}
        style={{ overflow: 'visible', mixBlendMode: 'difference' }}
      >
        <path fill="#fff" stroke="#fff" strokeWidth={0} />
        <rect fill="none" stroke="#fff" strokeWidth={FRAME.LINE * 2} style={{ display: 'none' }} />
      </svg>

      {/* The name bubble: solid ink with a dark edge, apart from the white dogs. */}
      <svg
        ref={bubbleRef}
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 z-10050"
        width={1}
        height={1}
        style={{ overflow: 'visible' }}
      >
        <path fill="var(--color-cream)" stroke="var(--color-ink)" strokeWidth={4} strokeLinejoin="round" paintOrder="stroke" />
      </svg>
      <span
        ref={nameRef}
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 z-10050 whitespace-nowrap font-sans text-ink"
        style={{ fontSize: 13, lineHeight: '18px', fontWeight: 500, opacity: 0 }}
      />
    </>
  )
}
