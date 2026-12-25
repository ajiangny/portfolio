/**
 * WorkRow.tsx — one project: a line, its name, kind and year, and what opens under it
 *
 * With a mouse the name is drawn on a canvas over the real text, so it can
 * dissolve into italic and back (ditherLine.ts). Without one, a small picture
 * stands at the end of the row, in dots until the row reaches the middle of the
 * screen.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { createDitherLine, type DitherLine } from '../about/ditherLine'
import { bayer, DOT, INK } from '../style/dither'
import Stage from './Stage'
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

interface Props {
  work: Work
  id: string
  open: boolean
  over: boolean
  /** The row above is hovered, so this one's line is its lower one. */
  under: boolean
  /** Filtered out: folds away (Projects.tsx). */
  gone: boolean
  onOver: (on: boolean) => void
  onToggle: (row: HTMLElement) => void
  nameRef: (el: HTMLElement | null) => void
}

export default function WorkRow({ work, id, open, over, under, gone, onOver, onToggle, nameRef }: Props) {
  const still = !!useReducedMotion()
  const row = useRef<HTMLLIElement | null>(null)
  const canvas = useRef<HTMLCanvasElement | null>(null)
  const line = useRef<DitherLine | null>(null)
  const [was, setWas] = useState(false)
  const [round, setRound] = useState(0) // times it has been opened: each starts from the first picture
  if (open !== was) { setWas(open); if (open) setRound(round + 1) }

  useEffect(() => {
    if (!canvas.current) return
    const made = createDitherLine(canvas.current, { ms: 420, color: INK })
    line.current = made
    return () => { made.destroy(); line.current = null }
  }, [])
  const lit = over || open
  useEffect(() => { line.current?.show(work.title, still, lit) }, [work.title, still, lit])

  const [first] = work.pictures
  const shots = useMemo(() => work.pictures.map((p, i) => ({ file: i === 0 ? work.motion ?? p : p, still: p.replace('.mp4', '.webp') })), [work])
  return (
    <li ref={row} className="work-row" data-over={over || undefined} data-under={under || undefined} data-open={open || undefined} inert={gone}>
      <div className="work-row-in">
      <div className="work-rule" data-rule={gone ? undefined : ''} />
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
            <canvas ref={canvas} data-glow aria-hidden="true" />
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
              <p className="work-role" data-glow>{work.role}</p>
              <p className="work-text">{work.text}</p>
              <ul className="work-tech">
                {work.tech.map((t) => <li key={t} data-cursor-pill="fill"><Mark name={t} />{t}</li>)}
              </ul>
              {(work.live || work.code) && (
                <p className="work-links">
                  {work.live && <a href={work.live.href} target="_blank" rel="noopener noreferrer" data-cursor-pill="fill">{work.live.label}</a>}
                  {work.code && <a href={work.code} target="_blank" rel="noopener noreferrer" data-cursor-pill="fill">View code</a>}
                </p>
              )}
            </div>
            <DitherReveal on={open} delay={0.15} className="work-stage">
              <Stage key={round} title={work.title} shots={shots} open={open} load={round > 0} game={work.kind === 'Game'} />
            </DitherReveal>
          </div>
        </div>
      </div>
      </div>
    </li>
  )
}
