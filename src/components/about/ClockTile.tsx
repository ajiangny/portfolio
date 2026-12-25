/**
 * ClockTile.tsx — a wall clock and calendar set to New York, wherever the visitor is
 *
 * The time (clockFace.ts) ticks by itself; React only renders each minute. The
 * temperature comes from /api/weather and is left out if
 * that fails.
 */
import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { createClockFace, FACE_RATIO } from './clockFace'
import { newYorkAt, weeksOf } from './newYork'

const WEATHER_MS = 30 * 60_000

export default function ClockTile() {
  const still = !!useReducedMotion()
  const [now, setNow] = useState(() => new Date())
  const [temp, setTemp] = useState<number | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    let gone = false
    const read = () => {
      fetch('/api/weather')
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then(({ f }: { f?: unknown }) => {
          if (!gone && typeof f === 'number') setTemp(f)
        })
        .catch(() => {})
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

  const ny = newYorkAt(now)
  const date = new Date(Date.UTC(ny.year, ny.month, ny.day))
    .toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' })
  return (
    <div className="ab-tile ab-tile-hover clock">
      <p className="sr-only">
        {`${ny.hour}:${ny.minute} ${ny.half}`}
      </p>
      <canvas ref={canvasRef} className="clock-face" data-warp="type" style={{ aspectRatio: FACE_RATIO }} aria-hidden="true" />
      <div className="clock-day">
        <p>{date}</p>
        <p>New York{temp !== null && <>{' '}<span>{temp}°F</span></>}</p>
      </div>
      <div className="clock-month" aria-hidden="true">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <span key={i} className="clock-weekday">{d}</span>)}
        {weeksOf(ny.year, ny.month).flat().map((d, i) => (
          <span key={`d${i}`} data-when={!d ? undefined : d < ny.day ? 'past' : d === ny.day ? 'today' : 'ahead'}>{d || ''}</span>
        ))}
      </div>
    </div>
  )
}
