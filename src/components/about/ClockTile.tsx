/**
 * ClockTile.tsx — a wall clock and calendar set to New York, wherever the visitor is
 *
 * The time (clockFace.ts) ticks by itself; React only renders each minute. The
 * temperature comes from /api/weather and is left out if
 * that fails. Pointing at a day names it on the date line, with its holiday if
 * it has one (holidays.ts), which the dogs may remark on; pointing at the weather
 * puts it in words there. The weather is that day's while one is pointed at
 * (/api/weather-month), with its average temperature.
 *
 * `folds` (upright phones): a slim strip, and pressing it unfolds the calendar.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useReducedMotion } from 'framer-motion'
import { createClockFace, FACE_RATIO } from './clockFace'
import DitherName from './DitherName'
import { daysAway, holidayOn, pointAt } from './holidays'
import { newYorkAt, weeksOf } from './newYork'
import { readMonth, readWeather, type MonthWeather, type Weather } from './weather'
import WeatherIcon from './WeatherIcon'

const WEATHER_MS = 30 * 60_000
const GLOW = 2.4     // cells round the pointer that brighten
const WAVE_MS = 55   // a click's ripple, per cell
const DWELL_MS = 350 // on a holiday, before the dogs notice
const TOUCH_MS = 3000

export default function ClockTile({ folds }: { folds: boolean }) {
  const [unfolded, setUnfolded] = useState(false)
  const still = !!useReducedMotion()
  const [now, setNow] = useState(() => new Date())
  const [weather, setWeather] = useState<Weather | null>(null)
  const [month, setMonth] = useState<MonthWeather | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    let gone = false
    const read = () => {
      void readWeather().then((w) => { if (!gone && w) setWeather(w) })
      void readMonth().then((m) => { if (!gone && m) setMonth(m) })
    }
    read()
    const id = window.setInterval(() => { if (!document.hidden) read() }, WEATHER_MS)
    return () => { gone = true; window.clearInterval(id) }
  }, [])

  // On the second, while it can be seen.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const face = createClockFace(canvas)
    let timer = 0
    let seen = false
    let minute = -1
    const tick = (jump: boolean) => {
      window.clearTimeout(timer)
      const at = new Date()
      const m = Math.floor(at.getTime() / 60_000)
      if (m !== minute) { minute = m; setNow(at) }
      face.show({ ...newYorkAt(at), colon: still || at.getUTCSeconds() % 2 === 0 }, still || jump)
      if (seen && !document.hidden) timer = window.setTimeout(() => tick(false), 1000 - (at.getTime() % 1000) + 5)
    }
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; tick(true) })
    const onShow = () => tick(true)
    io.observe(canvas)
    document.addEventListener('visibilitychange', onShow)
    return () => {
      window.clearTimeout(timer)
      io.disconnect()
      document.removeEventListener('visibilitychange', onShow)
      face.destroy()
    }
  }, [still])

  // ── The calendar ──
  const [over, setOver] = useState(-1)                    // the cell pointed at
  const [sky, setSky] = useState(false)                   // the weather pointed at
  const [wave, setWave] = useState({ from: -1, turn: 0 }) // the last click, rippling out
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const ny = newYorkAt(now)
  const cells = weeksOf(ny.year, ny.month).flat()
  const dateOf = (day: number) => new Date(Date.UTC(ny.year, ny.month, day))
    .toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' })
  const occasion = (day: number) => {
    const h = day ? holidayOn(ny.year, ny.month, day) : null
    return h && { ...h, days: day - ny.day }
  }
  const date = dateOf(ny.day)
  const today = occasion(ny.day)
  const shown = occasion(cells[over] ?? 0)
  const line = sky && weather?.look ? weather.look.name : shown ? `${shown.name}, ${daysAway(shown.days)}` : dateOf(cells[over] || ny.day)
  const then = month?.month === `${ny.year}-${String(ny.month + 1).padStart(2, '0')}` ? month.days[(cells[over] ?? 0) - 1] ?? null : null
  const outside = then ?? weather
  const far = (a: number, b: number) => Math.hypot((a % 7) - (b % 7), Math.floor(a / 7) - Math.floor(b / 7))

  const point = (i: number) => {
    window.clearTimeout(timer.current)
    setSky(false)
    setOver(i)
    const o = occasion(cells[i] ?? 0)
    if (o) timer.current = window.setTimeout(() => pointAt(o), DWELL_MS) // not in passing
  }
  const tapSky = () => {
    point(-1)
    setSky(true)
    timer.current = window.setTimeout(() => setSky(false), TOUCH_MS)
  }
  const press = (i: number, touch: boolean) => {
    point(i)
    setWave((w) => ({ from: i, turn: w.turn + 1 }))
    if (!touch) return
    const o = occasion(cells[i])
    if (o) pointAt(o)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setOver(-1), TOUCH_MS) // nothing leaves
  }

  return (
    <div className="ab-tile ab-tile-hover clock" data-now={date.split(',')[0]} data-folds={folds || undefined} data-unfolded={(folds && unfolded) || undefined}>
      <p className="sr-only">
        {`${ny.hour}:${ny.minute} ${ny.half}, ${date}${today ? `, ${today.name}` : ''}`}
      </p>
      <canvas ref={canvasRef} className="clock-face" data-glow style={{ aspectRatio: FACE_RATIO }} aria-hidden="true" />
      <div className="clock-day">
        <DitherName text={line} align="left" />
        <p
          className="clock-weather"
          data-day={then ? '' : undefined}
          onPointerEnter={(e) => { if (e.pointerType === 'mouse') { point(-1); setSky(true) } }}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') setSky(false) }}
          onClick={(e) => { if ((e.nativeEvent as PointerEvent).pointerType === 'touch') tapSky() }}
        >
          {then?.usual ? 'Usually' : 'New York'}{' '}
          {outside?.look && <><WeatherIcon key={then ? over : 'now'} glyph={outside.look.glyph} /><span className="sr-only">{outside.look.name}</span>{' '}</>}
          {outside && <span>{outside.f}°F</span>}
        </p>
      </div>
      {folds && (
        <button type="button" className="clock-open" data-sfx aria-expanded={unfolded} aria-label="Calendar" onClick={() => { setUnfolded(!unfolded); point(-1) }}>
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 4 6 8.5 10.5 4" /></svg>
        </button>
      )}
      <div className="clock-fold" inert={(folds && !unfolded) || undefined}>
        <div className="clock-month" aria-hidden="true" onPointerLeave={(e) => { if (e.pointerType === 'mouse') point(-1) }}>
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <span key={i} className="clock-weekday" data-on={(over >= 0 && over % 7 === i) || undefined}>{d}</span>)}
          {cells.map((d, i) => (
            <span
              key={`d${i}`}
              data-when={!d ? undefined : d < ny.day ? 'past' : d === ny.day ? 'today' : 'ahead'}
              data-holiday={occasion(d) ? '' : undefined}
              data-wave={wave.turn && !still ? wave.turn % 2 : undefined}
              data-cursor-pill={d ? 'outline' : undefined}
              style={{ '--near': over < 0 ? 0 : Math.max(0, 1 - far(i, over) / GLOW), '--wave': `${Math.round(far(i, wave.from) * WAVE_MS)}ms` } as CSSProperties}
              onPointerEnter={(e) => { if (e.pointerType === 'mouse') point(d ? i : -1) }}
              onClick={(e) => { if (d) press(i, (e.nativeEvent as PointerEvent).pointerType === 'touch') }}
            >
              <i>{d || ''}</i>
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
