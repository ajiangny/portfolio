/**
 * WorkRow.tsx — one project: a line, its name, kind and year, and what opens under it
 *
 * With a mouse the name is drawn on a canvas over the real text, so it can
 * dissolve into italic and back (ditherLine.ts). Without one, a small picture
 * stands at the end of the row, in dots until the row reaches the middle of the
 * screen.
 */
import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { createDitherLine, type DitherLine } from '../about/ditherLine'
import { bayer, DOT, INK } from '../style/dither'
import DitherReveal from '../style/DitherReveal'
import { LOGOS, type Logo } from '../../data/logos'
import { TECH_LOGOS, type Work } from '../../data/projectsData'

const src = (file: string) => `/thumbnail/${file}`

function Mark({ name }: { name: string }) {
  const id = TECH_LOGOS[name]
  const logo: Logo | null = id ? LOGOS[id] : null
  if (!logo) return null
  const mask = `work-cut-${id}`
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <g transform={`translate(12 12) scale(${logo.s}) translate(${-logo.x} ${-logo.y})`}>
        {logo.cut && (
          <mask id={mask} maskUnits="userSpaceOnUse" x={logo.x - 100} y={logo.y - 100} width="200" height="200">
            <rect x={logo.x - 100} y={logo.y - 100} width="200" height="200" fill="#fff" />
            {logo.cut.map((d) => <path key={d} d={d} fill="#000" fillRule="evenodd" />)}
          </mask>
        )}
        <path d={logo.d} fill="currentColor" fillRule="evenodd" stroke={logo.bold ? 'currentColor' : 'none'} strokeWidth={logo.bold} strokeLinejoin="round" mask={logo.cut && `url(#${mask})`} />
      </g>
    </svg>
  )
}

/** The row's picture on a touch screen: two-tone dots, then the real thing. */
function Thumb({ file }: { file: string }) {
  const box = useRef<HTMLSpanElement | null>(null)
  const dots = useRef<HTMLCanvasElement | null>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const el = box.current
    const canvas = dots.current
    if (!el || !canvas) return
    const io = new IntersectionObserver(([en]) => setNear(en.isIntersecting), { rootMargin: '-32% 0px -38% 0px' })
    io.observe(el)
    const img = new Image()
    img.src = src(file)
    let gone = false
    void img.decode().then(() => {
      const w = Math.round(el.clientWidth / DOT)
      const h = Math.round(el.clientHeight / DOT)
      const pen = canvas.getContext('2d')
      if (gone || !pen || !w || !h) return
      canvas.width = w
      canvas.height = h
      const k = Math.max(w / img.naturalWidth, h / img.naturalHeight)
      pen.imageSmoothingQuality = 'high'
      pen.drawImage(img, (w - img.naturalWidth * k) / 2, (h - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k)
      const px = pen.getImageData(0, 0, w, h)
      for (let i = 0; i < w * h; i++) {
        const o = i * 4
        const lum = ((px.data[o] * 0.299 + px.data[o + 1] * 0.587 + px.data[o + 2] * 0.114) / 255) ** 0.8
        const lit = lum > bayer((i % w) & 7, Math.floor(i / w) & 7)
        px.data.set(lit ? [238, 236, 231, 255] : [14, 14, 16, 255], o)
      }
      pen.putImageData(px, 0, 0)
    }).catch(() => {})
    return () => { gone = true; io.disconnect() }
  }, [file])
  return (
    <span ref={box} className="work-thumb" aria-hidden="true">
      <canvas ref={dots} />
      <DitherReveal on={near} duration={0.5}><img src={src(file)} alt="" loading="lazy" decoding="async" /></DitherReveal>
    </span>
  )
}

/** A picture, or a silent looping clip that only plays while its row is open. */
function Shot({ file, still, alt, playing }: { file: string; still: string; alt: string; playing: boolean }) {
  const reduce = !!useReducedMotion()
  const ref = useRef<HTMLVideoElement | null>(null)
  useEffect(() => {
    const video = ref.current
    if (!video || !playing || reduce) return
    // A row can hold several: only those on screen run.
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) void video.play().catch(() => {})
      else video.pause()
    })
    io.observe(video)
    return () => { io.disconnect(); video.pause() }
  }, [playing, reduce])
  if (!file.endsWith('.mp4')) return <img src={src(reduce ? still : file)} alt={alt} decoding="async" />
  return <video ref={ref} src={src(file)} poster={src(still)} aria-label={alt} muted loop playsInline preload="metadata" />
}

interface Props {
  work: Work
  id: string
  open: boolean
  over: boolean
  onOver: (on: boolean) => void
  onToggle: (row: HTMLElement) => void
  nameRef: (el: HTMLElement | null) => void
}

export default function WorkRow({ work, id, open, over, onOver, onToggle, nameRef }: Props) {
  const still = !!useReducedMotion()
  const row = useRef<HTMLLIElement | null>(null)
  const canvas = useRef<HTMLCanvasElement | null>(null)
  const line = useRef<DitherLine | null>(null)
  const [opened, setOpened] = useState(false) // its pictures load the first time
  if (open && !opened) setOpened(true)

  useEffect(() => {
    if (!canvas.current) return
    const made = createDitherLine(canvas.current, { ms: 420, color: INK })
    line.current = made
    return () => { made.destroy(); line.current = null }
  }, [])
  const lit = over || open
  useEffect(() => { line.current?.show(work.title, still, lit) }, [work.title, still, lit])

  const [first, ...rest] = work.pictures
  return (
    <li ref={row} className="work-row" data-over={over || undefined} data-open={open || undefined}>
      <div className="work-rule" data-rule />
      <h3>
        <button
          type="button"
          className="work-head"
          data-sfx
          aria-expanded={open}
          aria-controls={id}
          onPointerEnter={(e) => { if (e.pointerType === 'mouse') onOver(true) }}
          onPointerLeave={() => onOver(false)}
          onClick={() => { if (row.current) onToggle(row.current) }}
        >
          <span className="work-name" ref={nameRef}>
            <span>{work.title}</span>
            <canvas ref={canvas} aria-hidden="true" />
          </span>
          <span className="work-facts">
            <span>{work.kind}</span>
            <span>{work.year}</span>
          </span>
          <Thumb file={first} />
        </button>
      </h3>
      <div id={id} className="work-fold" inert={!open}>
        <div>
          <div className="work-more">
            <div className="work-about">
              <p className="work-role">{work.role}</p>
              <p className="work-text">{work.text}</p>
              <ul className="work-tech">
                {work.tech.map((t) => <li key={t}><Mark name={t} />{t}</li>)}
              </ul>
              {(work.live || work.code) && (
                <p className="work-links">
                  {work.live && <a href={work.live.href} target="_blank" rel="noopener noreferrer" data-cursor-pill="fill">{work.live.label}</a>}
                  {work.code && <a href={work.code} target="_blank" rel="noopener noreferrer" data-cursor-pill="fill">View code</a>}
                </p>
              )}
            </div>
            <DitherReveal on={open} delay={0.15} className={work.kind === 'Game' ? 'work-pictures work-pictures-game' : 'work-pictures'}>
              <div data-nav-tone="dark">{opened && <Shot file={work.motion ?? first} still={first} alt={`${work.title}, screenshot`} playing={open} />}</div>
              {rest.map((p, i) => (
                <div key={p} data-nav-tone="dark">{opened && <Shot file={p} still={p.replace('.mp4', '.webp')} alt={`${work.title}, screenshot ${i + 2}`} playing={open} />}</div>
              ))}
            </DitherReveal>
          </div>
        </div>
      </div>
    </li>
  )
}
