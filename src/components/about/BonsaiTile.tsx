/**
 * BonsaiTile.tsx — GitHub contributions as a bonsai
 *
 * The year's total decides which of six trees stands in the pot (levels in
 * data/contributions.ts). When the tile arrives, or a year is picked, the tree
 * grows from the bare pot month by month while the total counts up. Pointing at
 * a month shows that month's count and the tree as it stood then.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useMotionValueEvent, useReducedMotion, type MotionValue } from 'framer-motion'
import { createBonsaiTree, DOT, FOOTROOM, HEADROOM, TREE_PX } from './bonsaiTree'
import { inSight } from './inSight'
import { TAGLINE } from '../../data/aboutData'
import {
  LEVEL_FROM, SNAPSHOT, levelOf, openingYear, runningTotals, type ContributionYear,
} from '../../data/contributions'

const MAX_TREE = 760
const GROW_MS = 3000 // a full year; a shorter one takes its share
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December']

const isYears = (v: unknown): v is ContributionYear[] =>
  Array.isArray(v) && v.length > 0 && v.every((y) =>
    Number.isInteger(y?.year) && Array.isArray(y.months) && y.months.length === 12 && y.months.every(Number.isFinite))

/** How densely a month's cell is inked, 0..4. */
const inkOf = (n: number) => [1, 10, 50, 200].filter((from) => n >= from).length

/** `greets`: the tagline stands here (on upright phones it is under the photo). */
export default function BonsaiTile({ build, greets }: { build: MotionValue<number>; greets: boolean }) {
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
  const live = useRef({ totals, last, month, still, size })
  useEffect(() => { live.current = { totals, last, month, still, size } }, [totals, last, month, still, size])
  const grow = useRef({ on: false, from: -1 }) // from -1: sets off at the next frame

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const countRef = useRef<HTMLSpanElement | null>(null)

  useMotionValueEvent(build, 'change', (b) => {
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
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      if (!inSight(canvas)) return
      const { totals, last, month, still, size } = live.current
      const g = grow.current
      let sum = 0
      let at = -1
      if (g.on) {
        if (g.from < 0) g.from = now
        const p = still ? 12 : ((now - g.from) / GROW_MS) * 12
        at = Math.min(last, Math.floor(p))
        const before = at > 0 ? totals[at - 1] : 0
        sum = at < 0 ? 0 : Math.round(before + (totals[at] - before) * Math.min(1, p - at))
      }
      if (at !== reached) { reached = at; setGrown(at) }
      const shown = month === null ? sum : totals[month]
      tree.set(levelOf(shown), still)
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
      </div>

      {/* The ledge the tree and the dogs stand on (data-floor: Dogs.tsx) */}
      <div className="bonsai-months" data-floor role="group" aria-label={`Months of ${year}`} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setMonth(null) }}>
        {MONTHS.map((name, i) => (
          <button
            key={name}
            type="button"
            disabled={i > last}
            aria-label={`${name}: ${months[i]} contributions, ${totals[i]} so far`}
            data-on={month === i || undefined}
            data-cursor-pill={i > last ? undefined : 'outline'} // the cursor melts round it (Cursor.tsx)
            onPointerEnter={(e) => { if (e.pointerType === 'mouse') setMonth(i) }}
            onClick={(e) => { if ((e.nativeEvent as PointerEvent).pointerType !== 'mouse') setMonth((was) => (was === i ? null : i)) }}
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
