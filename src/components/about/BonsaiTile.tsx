/**
 * BonsaiTile.tsx — GitHub contributions as a bonsai
 *
 * The year's total decides which of six trees stands in the pot (levels in
 * data/contributions.ts). When the tile arrives, or a year is picked, the tree
 * grows from the bare pot month by month while the total counts up. Pointing at
 * a month shows that month's count and the tree as it stood then.
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useMotionValueEvent, useReducedMotion, type MotionValue } from 'framer-motion'
import { createBonsaiTree, DOT, FOOTROOM, HEADROOM, TREE_PX } from './bonsaiTree'
import { inSight } from './inSight'
import SittingDogs from './SittingDogs'
import { TAGLINE } from '../../data/aboutData'
import {
  LEVEL_FROM, SNAPSHOT, levelOf, openingYear, runningTotals, type ContributionYear,
} from '../../data/contributions'

const MAX_TREE = 760
const SLIDE_PX = 6      // sideways, before a touch is a slide
const LINGER_MS = 1800
const GROW_MS = 3000 // a full year; a shorter one takes its share
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December']

const isYears = (v: unknown): v is ContributionYear[] =>
  Array.isArray(v) && v.length > 0 && v.every((y) =>
    Number.isInteger(y?.year) && Array.isArray(y.months) && y.months.length === 12 && y.months.every(Number.isFinite))

/** How densely a month's cell is inked, 0..4. */
const inkOf = (n: number) => [1, 10, 50, 200].filter((from) => n >= from).length

/** `greets`: the tagline stands here (on upright phones it is under the photo). `grows`: when the tile arrives; on phones it stands there already, and only picking a year grows it. `dogs`: they sit beside it. */
export default function BonsaiTile({ build, greets, grows, dogs }: { build: MotionValue<number>; greets: boolean; grows: boolean; dogs: boolean }) {
  const still = !!useReducedMotion()
  const [years, setYears] = useState(SNAPSHOT)
  const [picked, setPicked] = useState<number | null>(null)
  const [month, setMonth] = useState<number | null>(null) // pointed at
  const [grown, setGrown] = useState(-1)                   // last month the growth has reached

  useEffect(() => {
    const ac = new AbortController()
    fetch('/api/contributions', { signal: ac.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => { if (isYears(d?.years)) setYears(d.years) })
      .catch(() => {}) // SNAPSHOT stays
    return () => ac.abort()
  }, [])

  const year = picked ?? openingYear(years)
  const months = (years.find((y) => y.year === year) ?? years[years.length - 1]).months
  const totals = useMemo(() => runningTotals(months), [months])
  const total = totals[11]
  // A year in progress stops at its last month with anything in it.
  const last = year === years[years.length - 1].year ? months.reduce((at, n, i) => (n > 0 ? i : at), 0) : 11

  const [size, setSize] = useState(256)

  // Everything the draw loop reads, so it never has to restart.
  const live = useRef({ totals, last, month, still, size, grows })
  useEffect(() => { live.current = { totals, last, month, still, size, grows } }, [totals, last, month, still, size, grows])
  const grow = useRef({ on: !grows, from: grows ? -1 : -Infinity }) // from -1: sets off at the next frame

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const countRef = useRef<HTMLSpanElement | null>(null)

  useMotionValueEvent(build, 'change', (b) => {
    if (!grows) return
    if (b > 0.6 && !grow.current.on) grow.current = { on: true, from: -1 }
    else if (b < 0.05 && grow.current.on) { grow.current.on = false; setGrown(-1) }
  })

  const pick = (y: number) => {
    setPicked(y)
    setMonth(null)
    setGrown(-1)
    grow.current.from = -1
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const tree = createBonsaiTree(canvas)
    let raf = 0
    let text = ''
    let reached = -1
    let first = !live.current.grows // no growing into view
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      if (!inSight(canvas)) return
      const { totals, last, month, still, size } = live.current
      const g = grow.current
      let sum = 0
      let at = -1
      if (g.on) {
        if (g.from === -1) g.from = now
        const p = still ? 12 : ((now - g.from) / GROW_MS) * 12
        at = Math.min(last, Math.floor(p))
        const before = at > 0 ? totals[at - 1] : 0
        sum = at < 0 ? 0 : Math.round(before + (totals[at] - before) * Math.min(1, p - at))
      }
      if (at !== reached) { reached = at; setGrown(at) }
      const shown = month === null ? sum : totals[month]
      tree.set(levelOf(shown), still || first)
      first = false
      tree.draw(now, size / DOT, still)
      const n = month === null ? sum : totals[month] - (month ? totals[month - 1] : 0)
      const t = n.toLocaleString('en-US')
      if (t !== text && countRef.current) countRef.current.textContent = text = t
    }
    const io = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(raf)
      if (e.isIntersecting) raf = requestAnimationFrame(loop)
    })
    io.observe(canvas)
    return () => { io.disconnect(); cancelAnimationFrame(raf) }
  }, [])

  // A finger slides along the months; the last one stays a moment after it has gone.
  const slide = useRef<{ x: number; on: boolean } | null>(null)
  const letGo = useRef(0)
  useEffect(() => () => clearTimeout(letGo.current), [])
  const monthAt = (e: ReactPointerEvent<HTMLElement>) => {
    const i = [...e.currentTarget.children].findIndex((el) => { const r = el.getBoundingClientRect(); return e.clientX < r.right && (e.clientY < r.bottom || el === e.currentTarget.lastElementChild) })
    return Math.min(last, i < 0 ? 11 : i)
  }
  const touchMonths = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse') return
    if (e.type === 'pointerdown') { clearTimeout(letGo.current); slide.current = { x: e.clientX, on: false }; e.currentTarget.setPointerCapture(e.pointerId); return }
    const s = slide.current
    if (!s) return
    if (e.type === 'pointermove') {
      if (!s.on && Math.abs(e.clientX - s.x) < SLIDE_PX) return
      s.on = true
      setMonth(monthAt(e))
      return
    }
    slide.current = null
    if (e.type === 'pointerup') setMonth(monthAt(e))
    letGo.current = window.setTimeout(() => setMonth(null), LINGER_MS)
  }

  const stageRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const fit = () => {
      const h = (stage.clientHeight * TREE_PX) / (TREE_PX - HEADROOM - FOOTROOM)
      setSize(Math.max(64, Math.floor(Math.min(stage.clientWidth, h, MAX_TREE) / DOT) * DOT)) // whole dots
    }
    const ro = new ResizeObserver(fit)
    ro.observe(stage)
    return () => ro.disconnect()
  }, [])

  const level = levelOf(month === null ? total : totals[month])

  return (
    <div className="ab-tile ab-tile-hover bonsai" data-now={`${year} ${total}`}>
      <div className="bonsai-head">
        <div>
          {greets && <p className="ab-tagline-text bonsai-tagline" data-glow>{TAGLINE}</p>}
          <p className="sr-only">
            {total.toLocaleString('en-US')} GitHub contributions in {year}: bonsai level {levelOf(total)} of {LEVEL_FROM.length}.
          </p>
          <div aria-hidden="true">
            <span className="bonsai-count" data-glow ref={countRef} />
            <span className="bonsai-caption">
              {month === null ? <>contributions<br />in {year}</> : <>in {MONTHS[month]}<br />level {level} tree</>}
            </span>
          </div>
        </div>
        <div className="bonsai-years" role="group" aria-label="Year">
          {years.slice(-5).reverse().map((y) => (
            <button key={y.year} type="button" data-sfx data-cursor-pill="blend" aria-pressed={y.year === year} onClick={() => pick(y.year)}>
              {y.year}
            </button>
          ))}
        </div>
      </div>

      <div className="bonsai-stage" ref={stageRef}>
        <canvas ref={canvasRef} data-warp="dots" style={{ width: size, height: size, marginBottom: (-size * FOOTROOM) / TREE_PX }} aria-hidden="true" />
        {dogs && <SittingDogs />}
      </div>

      {/* The ledge the tree and the dogs stand on (data-floor: Dogs.tsx) */}
      <div className="bonsai-months" data-floor role="group" aria-label={`Months of ${year}`} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setMonth(null) }}
        onPointerDown={touchMonths} onPointerMove={touchMonths} onPointerUp={touchMonths} onPointerCancel={touchMonths}>
        {MONTHS.map((name, i) => (
          <button
            key={name}
            type="button"
            disabled={i > last}
            aria-label={`${name}: ${months[i]} contributions, ${totals[i]} so far`}
            data-on={month === i || undefined}
            data-cursor-pill={i > last ? undefined : 'outline'} // the cursor melts round it (Cursor.tsx)
            onPointerEnter={(e) => { if (e.pointerType === 'mouse') setMonth(i) }}
            onClick={(e) => { if (e.detail === 0) setMonth(i) }} // a screen reader's
            onFocus={(e) => { if (e.target.matches(':focus-visible')) setMonth(i) }}
            onBlur={() => setMonth(null)}
          >
            <span className="bonsai-ink" data-ink={i <= grown ? inkOf(months[i]) : 0} />
            {name[0]}
          </button>
        ))}
      </div>
    </div>
  )
}
