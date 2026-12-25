/**
 * GalleryLightbox.tsx — one print, large
 *
 * On desktop the wall has flown the print to the middle (PrintWall.tsx) before this
 * opens over it. From one to the next goes through the site's dots. Arrow keys,
 * the thumbnails or a swipe move on; Escape, the cross or a press beside the print
 * close it. The Gallery holds the page still meanwhile.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import DitherReveal from '../style/DitherReveal'
import { swiped, wrap } from '../projects/stagePlay'
import { artworks } from '../../data/galleryData'
import { openedAt } from './wallGrid'

const FORM_S = 0.55
const count = artworks.length

interface Props {
  start: number
  /** The wall has already put the first print where it goes. */
  flown: boolean
  /** The first print is on screen. */
  onShown: () => void
  /** With the one that is up. */
  onClose: (index: number) => void
}

export default function GalleryLightbox({ start, flown, onShown, onClose }: Props) {
  // The last one is up; those before it are going.
  const [layers, setLayers] = useState([{ id: 0, i: start, ready: false }])
  const [view, setView] = useState({ w: window.innerWidth, h: window.innerHeight })
  const top = layers[layers.length - 1]
  const at = top.i
  const root = useRef<HTMLDivElement | null>(null)
  const strip = useRef<HTMLDivElement | null>(null)
  const down = useRef<{ x: number; y: number } | null>(null)
  const swipedAt = useRef(0)

  const go = useCallback((to: number) => {
    setLayers((was) => {
      const last = was[was.length - 1]
      const i = wrap(to, count)
      return i === last.i ? was : [...was.slice(-2), { id: last.id + 1, i, ready: false }]
    })
  }, [])

  useEffect(() => {
    root.current?.focus({ preventScroll: true })
    const onResize = () => setView({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // The one that went is dropped, and the neighbours are fetched.
  useEffect(() => {
    if (!top.ready) return
    if (top.id === 0) onShown()
    for (const way of [1, -1]) new Image().src = artworks[wrap(at + way, count)].src
    const id = setTimeout(() => setLayers((was) => (was[was.length - 1].id === top.id ? was.slice(-1) : was)), FORM_S * 1000 + 80)
    return () => clearTimeout(id)
  }, [top.ready, top.id, at, onShown])

  useEffect(() => {
    const row = strip.current!
    const el = row.children[at] as HTMLElement
    row.scrollTo({ left: el.offsetLeft - (row.clientWidth - el.offsetWidth) / 2, behavior: 'smooth' })
  }, [at])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); onClose(at) }
    else if (e.key === 'ArrowLeft') go(at - 1)
    else if (e.key === 'ArrowRight') go(at + 1)
    else if (e.key === 'Tab') { // stays in here
      const all = [...root.current!.querySelectorAll<HTMLElement>('button')]
      const on = all.indexOf(document.activeElement as HTMLElement)
      if (e.shiftKey ? on <= 0 : on === all.length - 1) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus() }
    } else if ([' ', 'PageDown', 'PageUp', 'Home', 'End', 'ArrowUp', 'ArrowDown'].includes(e.key) && !(e.target instanceof HTMLButtonElement && e.key === ' ')) e.preventDefault()
  }

  return (
    <div
      ref={root}
      className="viewer"
      data-flown={flown || undefined}
      role="dialog"
      aria-modal="true"
      aria-label={artworks[at].title}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onPointerDown={(e) => { down.current = (e.target as Element).closest('button') ? null : { x: e.clientX, y: e.clientY } }}
      onPointerUp={(e) => {
        const from = down.current
        down.current = null
        const way = from ? swiped(e.clientX - from.x, e.clientY - from.y, view.w) : 0
        if (way) { swipedAt.current = e.timeStamp; go(at + way) }
      }}
      onPointerCancel={() => { down.current = null }}
      onClick={(e) => { if (!(e.target as Element).closest('button, img, p') && e.timeStamp - swipedAt.current > 80) onClose(at) }}
    >
      {layers.map((layer) => {
        const art = artworks[layer.i]
        const box = openedAt(art.w / art.h, art.h, view)
        const up = layer.id === top.id
        return (
          <DitherReveal
            key={layer.id}
            on={up ? layer.ready : !top.ready}
            duration={layer.id === 0 && flown ? 0.01 : FORM_S}
            className="viewer-print"
            style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
          >
            <img
              src={art.src}
              alt={up ? art.title : ''}
              draggable={false}
              onLoad={() => setLayers((was) => was.map((l) => (l.id === layer.id ? { ...l, ready: true } : l)))}
              onError={() => setLayers((was) => was.map((l) => (l.id === layer.id ? { ...l, ready: true } : l)))}
            />
          </DitherReveal>
        )
      })}

      <button type="button" className="viewer-close" data-cursor-pill="disc" onClick={() => onClose(at)} aria-label="Close">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
      </button>
      <button type="button" className="viewer-step" data-cursor-pill="disc" onClick={() => go(at - 1)} aria-label="Previous artwork">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
      </button>
      <button type="button" className="viewer-step" data-cursor-pill="disc" onClick={() => go(at + 1)} aria-label="Next artwork">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
      </button>

      <div className="viewer-foot">
        <p aria-live="polite">
          <span>{artworks[at].title}</span>
          <span className="font-mono">{at + 1} / {count}</span>
        </p>
        <div ref={strip} className="viewer-strip" role="group" aria-label="All the artwork">
          {artworks.map((art, i) => (
            <button
              key={art.id}
              type="button"
              data-cursor-pill="outline"
              aria-current={i === at || undefined}
              aria-label={art.title}
              style={{ aspectRatio: art.w / art.h }}
              onClick={() => go(i)}
            >
              <span><img src={art.src.replace('/art/', '/art/thumb/')} alt="" draggable={false} /></span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
