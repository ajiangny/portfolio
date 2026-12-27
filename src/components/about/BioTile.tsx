/**
 * BioTile.tsx — the bio, which writes itself (bioWriter.ts)
 *
 * `waits` (phones): until its tile is on the screen.
 * `brief` (upright phones): as much of it as the tile holds. Pressed, the tile grows
 * over the page (useOpenOver.ts) and the writing goes on from there.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { piecesOf, readMarks, type Marked } from './bioMarks'
import { FULL, GHOST, ink, writeBio } from './bioWriter'
import OpenButton from './OpenButton'
import useOpenOver from './useOpenOver'

const OPEN_SPEED = 1300 // px of line a second, for who has asked for the rest

const pieces = (m: Marked) => piecesOf(m).map((x) => (x.marked ? <mark key={x.from} data-cursor-pill="word">{x.text}</mark> : x.text))

export default function BioTile({ paragraphs: source, active, brief, waits }: { paragraphs: string[]; active: boolean; brief: boolean; waits: boolean }) {
  const marked = useMemo(() => source.map(readMarks), [source])
  const still = !!useReducedMotion()
  const boxRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const allRef = useRef<HTMLDivElement | null>(null)
  const allCanvas = useRef<HTMLCanvasElement | null>(null)
  const writer = useRef<ReturnType<typeof writeBio>>(null)
  const read = useRef(false) // it has been opened, and is all there
  const [seen, setSeen] = useState(false)
  const { open, toggle, close, tileRef, overRef, buttonRef } = useOpenOver(brief)

  useEffect(() => {
    if (!waits || !active) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect() } }, { rootMargin: '0px 0px -12% 0px' })
    io.observe(boxRef.current!)
    return () => io.disconnect()
  }, [waits, active])

  // Soften the top or bottom edge when there is more text past it.
  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const edges = () => {
      box.style.setProperty('--above', String(Math.min(1, box.scrollTop / 24)))
      box.style.setProperty('--below', String(Math.min(1, Math.max(0, box.scrollHeight - box.clientHeight - box.scrollTop) / 24)))
    }
    edges()
    box.addEventListener('scroll', edges, { passive: true })
    const ro = new ResizeObserver(edges)
    ro.observe(box)
    return () => { box.removeEventListener('scroll', edges); ro.disconnect() }
  }, [])

  const writes = active && (seen || !waits) && !still
  useEffect(() => {
    if (!writes) return
    const made = writer.current = writeBio(boxRef.current!, canvasRef.current!, marked, { brief })
    return () => {
      made?.finish()
      made?.stop()
    }
  }, [writes, marked, brief])

  useEffect(() => {
    if (!open || still || read.current) return
    const made = writeBio(allRef.current!, allCanvas.current!, marked, { from: writer.current?.place(), speed: OPEN_SPEED, brief: true })
    return () => {
      read.current = true
      made?.finish()
      made?.stop()
    }
  }, [open, still, marked])

  const text = marked.map((m) => <p key={`${still}${m.text}`} style={{ color: ink(still ? FULL : GHOST) }}>{still ? pieces(m) : m.text}</p>)
  return (
    <div ref={tileRef} className="ab-tile ab-tile-hover bio">
      <div ref={boxRef} data-lenis-prevent={brief ? undefined : true} className="bio-text" tabIndex={brief ? undefined : 0} role="region" aria-label="About Andrew">
        {text}
        <canvas ref={canvasRef} aria-hidden="true" />
      </div>
      {brief && (
        <>
          <OpenButton ref={buttonRef} open={open} label="Read more about Andrew" text="Read more" onClick={toggle} />
          <div ref={overRef} className="over" popover="manual" role="dialog" aria-label="About Andrew" tabIndex={-1} data-lenis-prevent>
            <div className="over-in">
              <div ref={allRef} className="bio-text">
                {text}
                <canvas ref={allCanvas} aria-hidden="true" />
              </div>
            </div>
            <button type="button" className="over-close" data-sfx onClick={close}>
              Close
              <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 8 6 3.5 10.5 8" /></svg>
            </button>
          </div>
        </>
      )}
    </div>
  )
}
