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
 * with "blend" (its years) it is a solid pill that inverts the type itself. On the
 * Spotify player, "disc" (buttons) is the same but round, "ring" (the record) a
 * liquid rim round the target that the drop runs into at the edge, and "bead"
 * (the bars) a strand from [data-cursor-thumb] to the drop, which keeps to the bar. Over [data-cursor-label] targets the drop swaps to a
 * solid cream pill revealing the label text; with data-cursor-side="left" the
 * pill opens to the left of the pointer.
 *
 * Mounted once in App. Adds `has-custom-cursor` to <html>, which hides the
 * native cursor via index.css. The drop is redrawn outside React, once a frame
 * and only while something moves (outline: style/goo.ts).
 */
import { useEffect, useRef, useState } from 'react'
import { motion, useMotionValue, useReducedMotion, AnimatePresence } from 'framer-motion'
import { gooPath, MELT, type Drop, type Pill } from './style/goo'

const R_REST = 5         // px, drop radius
const R_CLICKABLE = 11   // over links and buttons
const R_PILL = 8         // inside a nav pill, where it shows as a bulge at the rim
const TRAIL = 7          // drops following the pointer
const TRAIL_LAG = 0.012  // s each drop lags the one before it
const TRAIL_MAX = 130    // px
const PILL_HALF_H = 17   // px
const PILL_INSET = 2     // px between the entry's box and its pill
const OUTLINE = { PAD: 2, CORNER: 3, LINE: 1.5, R: 6 } // px; R: the drop inside it
const DISC_PAD = 3       // px round a round button
const RING = { PAD: 5, BAND: 2.25 } // px off the record; thickness
const BEAD = { R: 6, LINE: 2.5 }    // px; LINE: half the strand's thickness
const SEAL_PAD = 8       // px round an icon ([data-cursor-pill="round"])
const INTERACTIVE =
  'a, button, input, textarea, select, [role="button"], [role="slider"], [data-cursor-label]'

export default function Cursor() {
  const [enabled, setEnabled] = useState(false)
  const [visible, setVisible] = useState(false)
  const [clickable, setClickable] = useState(false)
  const [label, setLabel] = useState<string | null>(null)
  const [left, setLeft] = useState(false)
  const x = useMotionValue(-100)
  const y = useMotionValue(-100)
  const reduce = useReducedMotion()
  const svgRef = useRef<SVGSVGElement | null>(null)
  // What the drop is doing, for the drawing loop.
  const mode = useRef({ radius: 0, pill: null as HTMLElement | null })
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
      setLabel(labelEl?.getAttribute('data-cursor-label') ?? null)
      setLeft(labelEl?.getAttribute('data-cursor-side') === 'left')
    }
    const onMove = (e: MouseEvent) => {
      x.set(e.clientX)
      y.set(e.clientY)
      setVisible(true)

      const t = e.target instanceof Element ? e.target : null
      labelEl = t?.closest('[data-cursor-label]') ?? null
      readLabel()
      setClickable(!!t?.closest(INTERACTIVE))
      mode.current.pill = t?.closest<HTMLElement>('[data-cursor-pill]') ?? null
      wake.current()
    }
    // A target can change its label while hovered (e.g. a toggle that flips
    // "Sound on" / "Sound off" on click), so follow the attribute live.
    const labelWatch = new MutationObserver((records) => {
      if (records.some((r) => r.target === labelEl)) readLabel()
    })
    labelWatch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-cursor-label'] })
    const onLeave = () => { mode.current.pill = null; setVisible(false) }

    window.addEventListener('mousemove', onMove, { passive: true })
    document.documentElement.addEventListener('mouseleave', onLeave)
    return () => {
      document.documentElement.classList.remove('has-custom-cursor')
      labelWatch.disconnect()
      window.removeEventListener('mousemove', onMove)
      document.documentElement.removeEventListener('mouseleave', onLeave)
    }
  }, [enabled, x, y])

  useEffect(() => {
    mode.current.radius = !visible || label ? 0 : clickable ? R_CLICKABLE : R_REST
    wake.current()
  }, [visible, label, clickable])

  // ── The drop ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (!enabled) return
    const svg = svgRef.current
    const own = svg?.querySelector('path')
    if (!svg || !own) return
    let raf = 0
    let last = 0
    let shown = false
    let boxed = false
    let navPath: Element | null = null
    let isDrop = false // the pill is the drop itself, not ink under the nav's type
    let kind: string | undefined
    let outline = false // …and hollow
    const drops: Drop[] = Array.from({ length: TRAIL + 1 }, () => ({ x: x.get(), y: y.get(), r: 0 }))
    const radius = { v: 0, d: 0 }
    const melt = { v: 0, d: 0 } // 0 = just the drop, 1 = a full pill
    const box = { x: { v: 0, d: 0 }, y: { v: 0, d: 0 }, hw: { v: 0, d: 0 }, hh: { v: 0, d: 0 } }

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
      const target = mode.current.pill?.isConnected ? mode.current.pill : null

      // Coming on screen: start from here, not from the last exit.
      if (!shown && radius.v < 0.2) for (const d of drops) { d.x = px; d.y = py }
      shown = mode.current.radius > 0
      const hug = target?.dataset.cursorPill === 'outline' ? target.firstElementChild?.getBoundingClientRect() : undefined
      const on = target?.dataset.cursorPill
      const wantR = target && shown ? (hug ? OUTLINE.R : on === 'bead' ? BEAD.R : on === 'ring' ? R_REST : R_PILL) : mode.current.radius
      // Two half steps keep the springs steady at 30fps.
      for (let n = 0; n < 2; n++) {
        spring(radius, wantR, dt / 2, 550, 38)
        spring(melt, target ? 1 : 0, dt / 2, 300, target ? 25 : 32)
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
        kind = on
        const seal = on === 'round' ? (target.firstElementChild?.clientWidth ?? 0) / 2 + SEAL_PAD : 0
        const fresh = !boxed || (swap && (on === 'ring' || on === 'bead')) // a new pill grows in place; a live one slides over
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
        } : round ? { x: b.left + b.width / 2, y: b.top + b.height / 2, hw: round, hh: round } : {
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
      // Growing out of (and draining back into) the drop.
      const m = Math.max(melt.v, 0)
      if (!target && m < 0.02) { boxed = false; kind = undefined }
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

      const inNav = pill && !isDrop
      // An outline is only liquid while it moves: at rest its corners stay true.
      const away = Math.max(0, Math.abs(drops[0].x - box.x.v) - (box.hw.v - OUTLINE.R)) / 10
      const goo = pill && outline ? Math.max(1, MELT * Math.min(1, Math.max(away, 1 - m))) : MELT
      const d = r > 0.2 || pill ? gooPath(drops, pill, inNav ? 0 : px, inNav ? 0 : py, goo) : ''
      if (inNav) {
        navPath ??= document.querySelector('[data-cursor-goo]')
        if (target) navPath?.setAttribute('data-ink', target.dataset.tone ?? 'light')
        navPath?.setAttribute('d', d)
        own.setAttribute('d', '')
      } else {
        navPath?.setAttribute('d', '')
        navPath = null
        svg.style.transform = `translate(${px}px, ${py}px)`
        own.setAttribute('d', d)
        // Solid as a drop, hollow once it has opened.
        const hollow = pill && outline ? Math.min(m, 1) : 0
        own.setAttribute('fill-opacity', String(Math.max(0, 1 - hollow * 1.15)))
        own.setAttribute('stroke-width', String(OUTLINE.LINE * hollow))
      }

      const settled = !target && moving < 0.3 && m < 0.02 && Math.abs(radius.v - wantR) < 0.05 && Math.abs(radius.d) < 0.5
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
      navPath?.setAttribute('d', '')
    }
  }, [enabled, reduce, x, y])

  if (!enabled) return null

  // The drop and label are SIBLING fixed elements sharing the x/y motion values.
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
      </svg>

      {/* Label pill — solid (no blend) so the text stays readable anywhere.
          Its top-left corner sits exactly on the pointer, and the dot hides
          while it's up — the pill IS the cursor. */}
      <AnimatePresence>
        {label && visible && (
          <motion.div
            key={`${label}-${left}`}
            aria-hidden="true"
            className="pointer-events-none fixed left-0 top-0 z-10050"
            style={{ x, y, width: 0, height: 0 }}
          >
          <motion.div
            className="absolute top-0 whitespace-nowrap font-sans"
            style={{
              [left ? 'right' : 'left']: 0,
              transformOrigin: left ? 'top right' : 'top left',
              background: 'var(--chrome)',
              color: 'var(--color-ink)',
              border: '1px solid var(--color-ink)',
              padding: '7px 12px',
              fontSize: 12,
            }}
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.6, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 450, damping: 30 }}
          >
            {label}
          </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
