/**
 * Slider.tsx — the Gallery on phones: one print at a time, swiped sideways
 *
 * The browser's own scrolling and snapping. It forms out of the dots from Work and
 * goes back into them on the way to Contact (departure.ts).
 */
import { useEffect, useRef, useState, type RefObject } from 'react'
import { useReducedMotion } from 'framer-motion'
import { artworks } from '../../data/galleryData'
import { ditherTo } from '../style/ditherMask'
import { hintLeft, printLeft } from '../contact/arrival'
import { departureOf, exitOf, sliderAt } from './departure'

const NEAR = 2 // prints fetched to either side

interface Props {
  section: RefObject<HTMLElement | null>
  /** The print to stand at, when the viewer has moved on to another. */
  at: number
  busy: boolean
  onOpen: (index: number) => void
}

export default function Slider({ section, at, busy, onOpen }: Props) {
  const root = useRef<HTMLDivElement | null>(null)
  const row = useRef<HTMLUListElement | null>(null)
  const [now, setNow] = useState(0)
  const still = !!useReducedMotion()

  useEffect(() => {
    const el = root.current!
    const parts = [row.current!, el.querySelector<HTMLElement>('.slider-name')!]
    const update = () => {
      const box = section.current!.getBoundingClientRect()
      const k = departureOf(box, true)
      const exit = exitOf(box, true)
      el.style.visibility = k > 0 && exit < 1 ? 'visible' : 'hidden'
      el.style.pointerEvents = k > 0.9 && exit < 0.4 ? 'auto' : 'none'
      parts.forEach((part, i) => ditherTo(part, Math.min(sliderAt(k), i ? hintLeft(exit) : printLeft(exit, 0.4).form), still))
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => { window.removeEventListener('scroll', update); window.removeEventListener('resize', update) }
  }, [section, still])

  const nameOf = (i: number) => row.current!.children[i] as HTMLElement
  useEffect(() => {
    const el = nameOf(at)
    row.current!.scrollTo({ left: el.offsetLeft + el.offsetWidth / 2 - row.current!.clientWidth / 2, behavior: 'instant' })
  }, [at])

  const onScroll = () => {
    const el = row.current!
    const mid = el.scrollLeft + el.clientWidth / 2
    const off = artworks.map((_, i) => Math.abs(nameOf(i).offsetLeft + nameOf(i).offsetWidth / 2 - mid))
    setNow(off.indexOf(Math.min(...off)))
  }

  return (
    <div ref={root} className="slider" inert={busy} style={{ visibility: 'hidden' }}>
      <ul ref={row} onScroll={onScroll} aria-label="Artwork">
        {artworks.map((art, i) => (
          <li key={art.id} style={{ '--ratio': art.w / art.h } as React.CSSProperties}>
            <button type="button" data-print data-id={art.id} data-sfx aria-label={art.title} onClick={() => onOpen(i)}>
              {Math.abs(i - now) <= NEAR && <img src={art.src} alt="" decoding="async" draggable={false} />}
            </button>
          </li>
        ))}
      </ul>
      <p className="slider-name" aria-live="polite">
        <span>{artworks[now].title}</span>
        <span className="font-mono">{now + 1} / {artworks.length}</span>
      </p>
    </div>
  )
}
