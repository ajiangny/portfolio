/**
 * Projects.tsx — the work as a list of names on thin lines
 *
 * Hovering a row dims the others and shows its picture beside the cursor
 * (WorkPreview.tsx); pressing it opens it in place (WorkRow.tsx), one at a time.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import WorkRow from './projects/WorkRow'
import WorkPreview from './projects/WorkPreview'
import DitherReveal from './style/DitherReveal'
import { ditherTo } from './style/ditherMask'
import { works, MORE_WORK } from '../data/projectsData'
import { useLenisContext } from '../context/LenisContext'

const FOLD_S = 0.6     // as .work-fold's transition
const NAV_PX = 84
// Type dissolves before it would run into the nav: gone and whole again, px from
// the top of the screen to its middle.
const UNDER_NAV = [64, 108]
const PREVIEWS = works.map((w) => `/thumbnail/${w.pictures[0]}`)
const CLIPS = works.map((w) => (w.motion?.endsWith('.mp4') ? `/thumbnail/${w.motion}` : null))

export default function Projects() {
  const [open, setOpen] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const names = useRef<(HTMLElement | null)[]>([])
  const lenisRef = useLenisContext()
  const still = !!useReducedMotion()
  const stopHold = useRef(() => {})

  // The names' italic is only drawn on canvas, which doesn't fetch it by itself.
  useEffect(() => { void document.fonts.load('italic 300 48px Grenze') }, [])
  useEffect(() => () => stopHold.current(), [])

  const section = useRef<HTMLElement | null>(null)
  useEffect(() => {
    const lines = [...section.current!.querySelectorAll<HTMLElement>('h2, header p, .work-head, .work-role, .work-text, .work-tech, .work-links')]
    const update = () => {
      const s = section.current!.getBoundingClientRect()
      if (s.top > UNDER_NAV[1] || s.bottom < 0) return
      const boxes = lines.map((el) => el.getBoundingClientRect())
      lines.forEach((el, i) => {
        // The middle of its last line, so a paragraph goes only once all of it is there.
        const y = boxes[i].bottom - Math.min(boxes[i].height, 80) / 2
        ditherTo(el, Math.max(0, Math.min(1, (y - UNDER_NAV[0]) / (UNDER_NAV[1] - UNDER_NAV[0]))), still)
      })
    }
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [still])

  // While rows fold and unfold, keep the pressed one where it is on screen. If
  // what opened would end up out of sight, bring it up as far as it needs.
  const hold = useCallback((row: HTMLElement, opening: boolean) => {
    stopHold.current()
    const from = row.getBoundingClientRect().top
    const head = row.querySelector('.work-head')!.getBoundingClientRect().height
    const more = opening ? row.querySelector('.work-more')!.getBoundingClientRect().height : 0
    const to = Math.min(from, Math.max(NAV_PX, window.innerHeight - 24 - head - more))
    const t0 = performance.now()
    let raf = 0
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / (still ? 1 : FOLD_S * 1000 + 60))
      const off = row.getBoundingClientRect().top - (from + (to - from) * (1 - (1 - t) ** 3))
      if (Math.abs(off) > 0.5) {
        const y = window.scrollY + off
        if (lenisRef?.current) lenisRef.current.scrollTo(y, { immediate: true, force: true })
        else window.scrollTo(0, y)
      }
      if (t < 1) raf = requestAnimationFrame(step)
      else stopHold.current()
    }
    raf = requestAnimationFrame(step)
    const stop = () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('wheel', stop)
      window.removeEventListener('touchmove', stop)
      stopHold.current = () => {}
    }
    window.addEventListener('wheel', stop, { passive: true })
    window.addEventListener('touchmove', stop, { passive: true })
    stopHold.current = stop
  }, [lenisRef, still])

  return (
    <section
      ref={section}
      id="projects"
      style={{ marginTop: '-2px' }}
      className="projects"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || open === null) return
        const row = names.current[open]?.closest<HTMLElement>('.work-row')
        row?.querySelector<HTMLElement>('.work-head')?.focus({ preventScroll: true })
        if (row) hold(row, false)
        setOpen(null)
      }}
    >
      <DitherReveal>
        <header>
          <h2 className="font-display text-ink leading-[0.95] tracking-[-0.03em]" style={{ fontSize: 'var(--text-section)' }}>
            Selected Projects
          </h2>
          <p>Websites, games and tools I&rsquo;ve designed and built, alone and with teams.</p>
        </header>
      </DitherReveal>

      <ul className="work-list" data-over={over !== null || undefined}>
        {works.map((work, i) => (
          <WorkRow
            key={work.title}
            id={`work-${i}`}
            work={work}
            open={open === i}
            over={over === i}
            onOver={(on) => setOver((was) => (on ? i : was === i ? null : was))}
            onToggle={(row) => { hold(row, open !== i); setOpen(open === i ? null : i) }}
            nameRef={(el) => { names.current[i] = el }}
          />
        ))}
      </ul>
      <div className="work-rule" data-rule />
      <p className="work-links work-end">
        <a href={MORE_WORK} target="_blank" rel="noopener noreferrer" data-cursor-pill="fill">More on GitHub</a>
      </p>
      <WorkPreview pictures={PREVIEWS} clips={CLIPS} over={over === open ? null : over} names={names} />
    </section>
  )
}
