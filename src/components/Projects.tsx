/**
 * Projects.tsx — the work as a list of names on thin lines, which can be filtered
 *
 * Hovering a row dims the others, soaks its lines with ink from the cursor out and shows its picture beside the cursor
 * (WorkPreview.tsx). It forms on the way in from About (arrival.ts); pressing it opens it in place (WorkRow.tsx), one at a time.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import WorkRow from './projects/WorkRow'
import ProximityGlow from './about/ProximityGlow'
import WorkPreview from './projects/WorkPreview'
import { rippleWork } from './projects/rippleWork'
import { arrivalOf, lineSolid, linesFor, typeFormed } from './projects/arrival'
import { departureOf, galleryScreens, lineLeft, typeLeft } from './gallery/departure'
import { workSignal } from './gradient/workSignal'
import { ditherTo } from './style/ditherMask'
import { works, GROUPS, MORE_WORK, type Group } from '../data/projectsData'
import useMediaQuery, { PHONE } from '../hooks/useMediaQuery'
import { useLenisContext } from '../context/LenisContext'

const FOLD_S = 0.6     // as .work-fold's transition
const NAV_PX = 84
// Type dissolves before it would run into the nav: gone and whole again, px from
// the top of the screen to its middle.
const UNDER_NAV = [64, 108]
const HEAD_GONE = 70    // the heading's own: it starts to go as soon as the list leaves its place
const HEAD_LAG = 0.1   // s it trails the scroll by, twice over, so a notch of the wheel never makes it jump
const SIFT_S = 0.55    // for rows to go, or come, as the filter changes
const FILTERS = [null, ...GROUPS].map((group) => ({ group, count: works.filter((w) => !group || w.groups.includes(group)).length }))
const ramp = (v: number, from: number, to: number) => Math.max(0, Math.min(1, (v - from) / (to - from)))
const PREVIEWS = works.map((w) => `/thumbnail/${w.pictures[0]}`)
const CLIPS = works.map((w) => (w.motion?.endsWith('.mp4') ? `/thumbnail/${w.motion}` : null))

const formed = () => true // what is still forming says so itself (data-dither)

export default function Projects() {
  const [open, setOpen] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const [group, setGroup] = useState<Group | null>(null)
  const shows = (i: number) => !group || works[i].groups.includes(group)
  const next = over === null ? -1 : works.findIndex((_, i) => i > over && shows(i))
  const sift = useRef<(group: Group | null) => void>(() => {})
  const names = useRef<(HTMLElement | null)[]>([])
  const lenisRef = useLenisContext()
  const still = !!useReducedMotion()
  const phone = useMediaQuery(PHONE)
  const stopHold = useRef(() => {})

  // The names' italic is only drawn on canvas, which doesn't fetch it by itself.
  useEffect(() => { void document.fonts.load('italic 300 48px Grenze') }, [])
  useEffect(() => () => stopHold.current(), [])

  const section = useRef<HTMLElement | null>(null)

  // Folding makes the page shorter. At the end of the list that would pull the Gallery up
  // under it, and the page would glide on there (useRestSnap): the end stays where it was.
  const end = useRef({ k: -1, height: 0 }) // how far in the Gallery was when the list last had this height
  /** px the page can go down without letting more of the Gallery in. */
  const roomLeft = useCallback(() => {
    const box = document.getElementById('gallery')?.getBoundingClientRect()
    if (!box || end.current.k > 0.1) return Infinity
    return ((Math.max(0, end.current.k) - departureOf(box, phone)) * box.height) / galleryScreens(phone)
  }, [phone])
  const goTo = useCallback((y: number) => {
    if (lenisRef?.current) lenisRef.current.scrollTo(y, { immediate: true, force: true })
    else window.scrollTo(0, y)
  }, [lenisRef])
  useEffect(() => {
    const note = () => {
      const box = document.getElementById('gallery')?.getBoundingClientRect()
      if (box && section.current!.offsetHeight === end.current.height) end.current.k = departureOf(box, phone)
    }
    window.addEventListener('scroll', note, { passive: true })
    return () => window.removeEventListener('scroll', note)
  }, [phone])

  useEffect(() => {
    const about = document.getElementById('about')
    const rules = [...section.current!.querySelectorAll<HTMLElement>('[data-rule]')]
    let was = -1
    const lines = [...section.current!.querySelectorAll<HTMLElement>('h2, header p, .work-filter, .work-head, .work-role, .work-text, .work-tech, .work-links')]
    // The heading, its text, then row by row
    const rows = [...section.current!.querySelectorAll<HTMLElement>('.work-row')]
    const rowOf = lines.map((el) => rows.indexOf(el.closest<HTMLElement>('.work-row')!))
    const order = lines.map((_, i) => (i < 2 ? i : 2 + Math.max(0, rowOf[i])))
    // The heading's form, eased. With a mouse the background shader draws it (data-form).
    const head = { at: -1, mid: 0, to: 0, raf: 0, last: 0 }
    const setHead = () => {
      ditherTo(lines[0], head.at, still)
      lines[0].dataset.form = head.at.toFixed(3)
    }
    const easeHead = (now: number) => {
      const step = 1 - Math.exp(-Math.min(0.05, (now - head.last) / 1000) / HEAD_LAG)
      head.mid += (head.to - head.mid) * step
      head.at += (head.mid - head.at) * step
      head.last = now
      if (Math.abs(head.to - head.at) + Math.abs(head.to - head.mid) < 0.006) head.at = head.mid = head.to
      setHead()
      head.raf = head.at === head.to ? 0 : requestAnimationFrame(easeHead)
    }
    const formHead = (to: number) => {
      head.to = to
      if (still || head.at < 0) { head.at = head.mid = to; setHead() }
      else if (!head.raf && head.at !== to) { head.last = performance.now(); head.raf = requestAnimationFrame(easeHead) }
    }
    // Each row's part in the filter: 0 folded away .. 1 there. Its type goes first and
    // comes last, so the list never closes over anything still to be read.
    const there = rows.map(() => 1)
    let forming = false
    // On the way to the Gallery the end of the list holds still, and goes line by line.
    const stages = [...section.current!.querySelectorAll<HTMLElement>('.work-stage')]
    let going = 0
    const update = (all = false) => {
      const s = section.current!.getBoundingClientRect()
      const k = about ? Math.max(0, Math.min(1, arrivalOf(about.getBoundingClientRect(), phone))) : 1
      const next = document.getElementById('gallery')
      const leave = next ? Math.max(0, Math.min(1, departureOf(next.getBoundingClientRect(), phone))) : 0
      if ((!all && k === was && s.top > UNDER_NAV[1]) || (s.bottom < 0 && leave === going)) return
      was = k
      const left = leave > 0 || going > 0
      going = leave
      section.current!.inert = leave > 0.1
      if (k < 1 || leave > 0 || forming) {
        forming = k < 1 || leave > 0
        const live = rules.filter((el) => el.dataset.rule !== undefined)
        const at = live.map((el) => el.getBoundingClientRect())
        const first = Math.max(0, at.indexOf(at.find((r) => linesFor([r], k, window.innerHeight).length)!))
        live.forEach((el, i) => { el.style.opacity = leave > 0 ? String(lineLeft(leave, Math.max(0, i - first))) : k < 1 ? String(lineSolid(k, i - first)) : '' })
      }
      const boxes = lines.map((el) => el.getBoundingClientRect())
      // Its turn on the way out, by how far down the screen it is.
      const goes = (y: number) => (leave > 0 ? typeLeft(leave, (y / window.innerHeight) * 7) : 1)
      if (left) stages.forEach((el) => ditherTo(el, goes(el.getBoundingClientRect().top), still))
      lines.forEach((el, i) => {
        if (i === 0) {
          const y = boxes[0].top + boxes[0].height / 2
          const rest = y - s.top - 12 // its middle once Projects has arrived, and a little scroll to spare
          formHead(Math.min(Math.max(0, Math.min(1, (y - HEAD_GONE) / (rest - HEAD_GONE))), typeFormed(k, 0), goes(y)))
          return
        }
        // The middle of its last line, so a paragraph goes only once all of it is there.
        const y = boxes[i].bottom - Math.min(boxes[i].height, 80) / 2
        const clear = Math.max(0, Math.min(1, (y - UNDER_NAV[0]) / (UNDER_NAV[1] - UNDER_NAV[0])))
        ditherTo(el, Math.min(clear, goes(y), typeFormed(k, order[i]), rowOf[i] < 0 ? 1 : ramp(there[rowOf[i]], 0.4, 1)), still)
      })
    }
    let want = rows.map(() => 1)
    let siftRaf = 0
    let siftAt = 0
    const siftStep = (now: number) => {
      const step = still ? 1 : Math.min(0.05, (now - siftAt) / 1000) / SIFT_S
      siftAt = now
      rows.forEach((row, i) => {
        if (there[i] === want[i]) return
        there[i] = want[i] ? Math.min(1, there[i] + step) : Math.max(0, there[i] - step)
        const t = ramp(there[i], 0, 0.6)
        const box = row.firstElementChild as HTMLElement
        row.style.gridTemplateRows = t < 1 ? `minmax(0, ${t * t * (3 - 2 * t)}fr)` : ''
        box.style.overflow = t < 1 ? 'hidden' : ''
        box.style.visibility = t ? '' : 'hidden'
      })
      update(true)
      siftRaf = there.some((v, i) => v !== want[i]) ? requestAnimationFrame(siftStep) : 0
    }
    sift.current = (to) => {
      want = works.map((w) => (!to || w.groups.includes(to) ? 1 : 0))
      siftAt = performance.now()
      if (!siftRaf) siftRaf = requestAnimationFrame(siftStep)
    }
    const onMove = () => update()
    update()
    window.addEventListener('scroll', onMove, { passive: true })
    window.addEventListener('resize', onMove)
    return () => { cancelAnimationFrame(head.raf); cancelAnimationFrame(siftRaf); window.removeEventListener('scroll', onMove); window.removeEventListener('resize', onMove) }
  }, [still, phone])

  // Where it holds still while the Gallery comes up over it: by its lower edge.
  useEffect(() => {
    const el = section.current!
    const ro = new ResizeObserver(() => {
      el.style.top = `calc(100vh - ${el.offsetHeight}px)`
      const room = roomLeft()
      if (end.current.height && room < -0.5) goTo(window.scrollY + room)
      end.current.height = el.offsetHeight
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [roomLeft, goTo])

  // The page's ripple runs through the type and the lines too.
  const bent = useRef<HTMLCanvasElement | null>(null)
  useEffect(() => rippleWork(section.current!, bent.current!), [])

  useEffect(() => { sift.current(group) }, [group, still, phone])

  // The background follows the open project.
  useEffect(() => {
    workSignal.art = open === null ? null : works[open].art
    return () => { workSignal.art = null }
  }, [open])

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
      const off = Math.min(roomLeft(), row.getBoundingClientRect().top - (from + (to - from) * (1 - (1 - t) ** 3)))
      if (Math.abs(off) > 0.5) goTo(window.scrollY + off)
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
  }, [goTo, roomLeft, still])

  return (
    <div id="projects" className="projects-box">
    <div className="projects-hold">
    <section
      ref={section}
      className="projects"
      data-cursor-lines
      // Where the lines take up ink from, and drain back to (.work-rule)
      onPointerOver={(e) => {
        const el = e.currentTarget
        el.style.setProperty('--ink-x', `${e.clientX - el.querySelector('.work-rule')!.getBoundingClientRect().left}px`)
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || open === null) return
        const row = names.current[open]?.closest<HTMLElement>('.work-row')
        row?.querySelector<HTMLElement>('.work-head')?.focus({ preventScroll: true })
        if (row) hold(row, false)
        setOpen(null)
      }}
    >
      <header>
        <h2 data-gl-type className="font-display text-ink leading-[0.95] tracking-[-0.03em]" style={{ fontSize: 'var(--text-section)' }}>
          Selected Work
        </h2>
        <p data-glow>Websites, games and tools I&rsquo;ve designed and built, alone and with teams.</p>
      </header>

      <div className="work-filter" role="group" aria-label="Filter the work">
        {FILTERS.map(({ group: g, count }) => (
          <button
            key={g ?? 'all'}
            type="button"
            data-sfx
            data-cursor-pill="fill"
            aria-pressed={group === g}
            onClick={() => {
              stopHold.current()
              if (open !== null && g && !works[open].groups.includes(g)) setOpen(null)
              setGroup(g)
            }}
          >
            <span>{g ?? 'All'}</span> <sup>{count}</sup>
          </button>
        ))}
      </div>

      <ul className="work-list" data-over={over !== null || undefined}>
        {works.map((work, i) => (
          <WorkRow
            key={work.title}
            id={`work-${i}`}
            work={work}
            open={open === i}
            over={over === i}
            under={next === i}
            gone={!shows(i)}
            onOver={(on) => setOver((was) => (on ? i : was === i ? null : was))}
            onToggle={(row) => {
              const name = names.current[i]!.getBoundingClientRect()
              workSignal.from = { x: name.left + name.width / 2, y: name.top + name.height / 2 }
              hold(row, open !== i)
              setOpen(open === i ? null : i)
            }}
            nameRef={(el) => { names.current[i] = el }}
          />
        ))}
      </ul>
      <div className="work-rule" data-rule data-under={(over !== null && next < 0) || undefined} />
      <p className="work-links work-end">
        <a href={MORE_WORK} target="_blank" rel="noopener noreferrer" data-cursor-pill="fill">More on GitHub</a>
      </p>
      <canvas ref={bent} className="work-bent" aria-hidden="true" />
      <ProximityGlow within={section} ready={formed} ink />
      <WorkPreview pictures={PREVIEWS} clips={CLIPS} over={over === open ? null : over} names={names} />
    </section>
    <div className="projects-rest" />
    </div>
    </div>
  )
}
