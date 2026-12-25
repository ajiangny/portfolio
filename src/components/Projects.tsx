/**
 * Projects.tsx — the work as a list of names on thin lines
 *
 * Hovering a row dims the others and shows its picture beside the cursor
 * (WorkPreview.tsx). It forms on the way in from About (arrival.ts); pressing it opens it in place (WorkRow.tsx), one at a time.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import WorkRow from './projects/WorkRow'
import WorkPreview from './projects/WorkPreview'
import { arrivalOf, lineSolid, linesFor, typeFormed } from './projects/arrival'
import { ditherTo } from './style/ditherMask'
import { works, MORE_WORK } from '../data/projectsData'
import useMediaQuery from '../hooks/useMediaQuery'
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
  const phone = useMediaQuery('(max-width: 767px)')
  const stopHold = useRef(() => {})

  // The names' italic is only drawn on canvas, which doesn't fetch it by itself.
  useEffect(() => { void document.fonts.load('italic 300 48px Grenze') }, [])
  useEffect(() => () => stopHold.current(), [])

  const section = useRef<HTMLElement | null>(null)
  useEffect(() => {
    const about = document.getElementById('about')
    const rules = [...section.current!.querySelectorAll<HTMLElement>('[data-rule]')]
    let was = -1
    const lines = [...section.current!.querySelectorAll<HTMLElement>('h2, header p, .work-head, .work-role, .work-text, .work-tech, .work-links')]
    // The heading, its text, then row by row
    const rows = [...section.current!.querySelectorAll('.work-row')]
    const order = lines.map((el, i) => (i < 2 ? i : 2 + Math.max(0, rows.indexOf(el.closest('.work-row')!))))
    const update = () => {
      const s = section.current!.getBoundingClientRect()
      const k = about ? Math.max(0, Math.min(1, arrivalOf(about.getBoundingClientRect(), phone))) : 1
      if ((k === was && s.top > UNDER_NAV[1]) || s.bottom < 0) return
      was = k
      if (k < 1 || rules[0].style.opacity) {
        const at = rules.map((el) => el.getBoundingClientRect())
        const first = at.indexOf(at.find((r) => linesFor([r], k, window.innerHeight).length)!)
        rules.forEach((el, i) => { el.style.opacity = k < 1 ? String(lineSolid(k, i - Math.max(0, first))) : '' })
      }
      const boxes = lines.map((el) => el.getBoundingClientRect())
      lines.forEach((el, i) => {
        // The middle of its last line, so a paragraph goes only once all of it is there.
        const y = boxes[i].bottom - Math.min(boxes[i].height, 80) / 2
        const clear = Math.max(0, Math.min(1, (y - UNDER_NAV[0]) / (UNDER_NAV[1] - UNDER_NAV[0])))
        ditherTo(el, Math.min(clear, typeFormed(k, order[i])), still)
      })
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => { window.removeEventListener('scroll', update); window.removeEventListener('resize', update) }
  }, [still, phone])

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
      <header>
        <h2 className="font-display text-ink leading-[0.95] tracking-[-0.03em]" style={{ fontSize: 'var(--text-section)' }}>
          Selected Projects
        </h2>
        <p>Websites, games and tools I&rsquo;ve designed and built, alone and with teams.</p>
      </header>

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
