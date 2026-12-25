/**
 * Stage.tsx — an opened project's pictures: one large, the rest in a row under it
 *
 * It goes through them by itself (stagePlay.ts), the next forming over the last
 * through the site's dots. It waits while it is hovered, focused or off screen,
 * and stays with a picture once somebody picks one. Only the picture that is up
 * and the next are fetched, and only one clip plays.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import DitherReveal from '../style/DitherReveal'
import { pressed, runs, SHOW_S, swiped, tick, wrap, type Mode } from './stagePlay'

const FORM_S = 0.6

export interface Shot { file: string; still: string }
const src = (file: string) => `/thumbnail/${file}`
const isClip = (file: string) => file.endsWith('.mp4')

interface PictureProps {
  shot: Shot
  alt: string
  calm: boolean
  clipRef: (el: HTMLVideoElement | null) => void
  onReady: () => void
  onEnd: () => void
}
function Picture({ shot, alt, calm, clipRef, onReady, onEnd }: PictureProps) {
  if (calm || !isClip(shot.file)) {
    return <img src={src(calm ? shot.still : shot.file)} alt={alt} decoding="async" draggable={false} onLoad={onReady} onError={onReady} />
  }
  return <video ref={clipRef} src={src(shot.file)} aria-label={alt} muted playsInline preload="auto" onLoadedData={onReady} onError={onReady} onEnded={onEnd} />
}

interface Props {
  title: string
  shots: Shot[]
  /** Its row is open. */
  open: boolean
  /** Its row has been opened: pictures may be fetched. */
  load: boolean
  game: boolean
}

export default function Stage({ title, shots, open, load, game }: Props) {
  const calm = !!useReducedMotion()
  const count = shots.length
  const root = useRef<HTMLDivElement | null>(null)
  const strip = useRef<HTMLDivElement | null>(null)
  const clip = useRef<HTMLVideoElement | null>(null)
  // The last one is up; those before it are being covered.
  const [layers, setLayers] = useState([{ id: 0, i: 0, ready: false }])
  const [mode, setMode] = useState<Mode>('auto')
  const top = layers[layers.length - 1]
  const at = top.i
  const waits = useRef({ mouse: false, keys: false, away: true })
  const shown = useRef(0)
  const live = useRef({ mode, at })
  useEffect(() => { live.current = { mode, at } }, [mode, at])

  const go = useCallback((i: number) => {
    shown.current = 0
    setLayers((was) => [...was.slice(-2), { id: was[was.length - 1].id + 1, i: wrap(i, count), ready: false }])
  }, [count])
  const pick = (i: number) => {
    setMode(pressed(mode, i === at))
    if (i !== at) go(i)
  }
  const waiting = () => waits.current.mouse || waits.current.keys || waits.current.away || document.hidden

  // Once the new one has formed, what it covers can go; and the next is fetched.
  useEffect(() => {
    if (!top.ready) return
    const done = window.setTimeout(() => setLayers((was) => (was[was.length - 1].id === top.id ? was.slice(-1) : was)), FORM_S * 1000 + 80)
    const next = shots[wrap(at + 1, count)]
    let ahead: HTMLVideoElement | null = null
    if (count > 1) {
      if (isClip(next.file) && !calm) {
        ahead = document.createElement('video')
        ahead.muted = true
        ahead.preload = 'auto'
        ahead.src = src(next.file)
      } else new Image().src = src(calm ? next.still : next.file)
    }
    return () => { clearTimeout(done); if (ahead) { ahead.removeAttribute('src'); ahead.load() } }
  }, [top.ready, top.id, at, count, shots, calm])

  // The clock, the clip, and the line that shows how long is left.
  useEffect(() => {
    if (!open || !load || calm) { clip.current?.pause(); return }
    const el = root.current!
    const w = waits.current
    let raf = 0
    let last = performance.now()
    const step = (now: number) => {
      raf = requestAnimationFrame(step)
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const { mode: m, at: i } = live.current
      const video = clip.current
      if (video) {
        const play = m !== 'paused' && !w.away
        if (play && video.paused && !video.ended) void video.play().catch(() => {})
        else if (!play && !video.paused) video.pause()
      }
      if (count < 2) return
      const running = runs(m, waiting(), count) && el.dataset.ready !== undefined
      let part: number
      if (isClip(shots[i].file)) part = video?.duration ? video.currentTime / video.duration : 0
      else {
        const t = tick(shown.current, dt, running)
        shown.current = t.shown
        part = Math.min(1, t.shown / SHOW_S)
        if (t.done) go(i + 1)
      }
      strip.current?.style.setProperty('--part', m === 'held' ? '1' : part.toFixed(3))
    }
    const io = new IntersectionObserver(([e]) => {
      w.away = e.intersectionRatio < 0.4
      if (w.away) clip.current?.pause()
    }, { threshold: [0, 0.4, 0.6] })
    io.observe(el.firstElementChild!)
    raf = requestAnimationFrame(step)
    return () => { cancelAnimationFrame(raf); io.disconnect(); w.away = true; clip.current?.pause() }
  }, [open, load, calm, count, shots, go])

  // Keep the current thumbnail in view where the row scrolls.
  useEffect(() => {
    const row = strip.current
    const el = row?.children[at] as HTMLElement | undefined
    if (row && el && row.scrollWidth > row.clientWidth) row.scrollTo({ left: el.offsetLeft - (row.clientWidth - el.offsetWidth) / 2, behavior: calm ? 'auto' : 'smooth' })
  }, [at, calm])

  const ended = () => {
    if (runs(live.current.mode, waiting(), count)) go(live.current.at + 1)
    else if (clip.current) { clip.current.currentTime = 0; void clip.current.play().catch(() => {}) }
  }
  const down = useRef<{ x: number; y: number } | null>(null)
  const alt = (i: number) => `${title}, ${isClip(shots[i].file) ? 'clip' : 'picture'} ${i + 1} of ${count}`

  return (
    <div
      ref={root}
      className="stage"
      data-ready={top.ready || undefined}
      onPointerEnter={(e) => { waits.current.mouse = e.pointerType === 'mouse' }}
      onPointerLeave={() => { waits.current.mouse = false }}
    >
      <div
        className={game ? 'stage-main stage-game' : 'stage-main'}
        data-nav-tone="dark"
        data-cursor-pill="frame"
        onPointerDown={(e) => { if (count > 1 && e.button === 0) { down.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId) } }}
        onPointerUp={(e) => {
          const from = down.current
          down.current = null
          const way = from ? swiped(e.clientX - from.x, e.clientY - from.y, e.currentTarget.clientWidth) : 0
          if (way) { setMode('held'); go(at + way) }
        }}
        onPointerCancel={() => { down.current = null }}
      >
        {load && layers.map((layer) => {
          const up = layer.id === top.id
          const picture = (
            <Picture
              shot={shots[layer.i]}
              alt={up ? alt(layer.i) : ''}
              calm={calm}
              clipRef={(el) => { if (up) clip.current = el; else el?.pause() }}
              onReady={() => setLayers((was) => was.map((l) => (l.id === layer.id ? { ...l, ready: true } : l)))}
              onEnd={() => { if (up) ended() }}
            />
          )
          return <DitherReveal key={layer.id} on={layer.ready} duration={FORM_S} className="stage-layer">{picture}</DitherReveal>
        })}
      </div>
      {count > 1 && (
        <div
          ref={strip}
          className="stage-strip"
          role="group"
          aria-label={`Pictures of ${title}`}
          data-mode={mode}
          onFocus={(e) => { waits.current.keys = e.target.matches(':focus-visible') }}
          onBlur={() => { waits.current.keys = false }}
          onKeyDown={(e) => {
            const way = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
            if (!way) return
            e.preventDefault()
            const to = wrap(at + way, count)
            pick(to)
            ;(e.currentTarget.children[to] as HTMLElement).focus({ preventScroll: true })
          }}
        >
          {shots.map((shot, i) => (
            <button
              key={shot.file}
              type="button"
              data-sfx
              data-cursor-pill="outline"
              aria-label={i === at && !calm ? `${alt(i)}, ${mode === 'paused' ? 'play' : 'pause'}` : alt(i)}
              aria-current={i === at || undefined}
              onClick={() => pick(i)}
            >
              <span>{load && <img src={src(shot.still)} alt="" decoding="async" draggable={false} />}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
