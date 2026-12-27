/**
 * TechTile.tsx — the skills on the resume, as logos
 *
 * Three large cells among twelve small ones. Every couple of seconds, unless the
 * pointer or focus is in the tile, a large one dissolves into a skill that was
 * out of sight, and its old logo takes a small cell. The line underneath names
 * the logo with the orange and blue edges: the one pointed at, or else the last
 * large one to change. Pressing a small cell moves its logo into a large one;
 * pressing a large one changes it.
 *
 * `small` (upright phones): two large among eight. A finger can't point, so the edges
 * play by themselves with each change, and a tap's choice stays for a whole turn.
 */
import { useEffect, useReducer, useRef, useState } from 'react'
import LogoIcon from './LogoIcon'
import { inSight } from './inSight'
import DitherName from './DitherName'
import { TECH_STACK } from '../../data/aboutData'
import { LOGOS, type LogoId } from '../../data/logos'

const TURN_MS = 2600
// How many large cells, and the small ones in the order they give way: scattered.
const FULL = { big: 3, order: [8, 3, 13, 6, 10, 4, 12, 7, 14, 5, 9, 11] }
const SMALL = { big: 2, order: [6, 3, 8, 5, 9, 2, 7, 4] }

interface State {
  layout: typeof FULL
  cells: LogoId[]  // the large ones first
  unseen: LogoId[] // longest out of sight first
  last: number     // the large cell that changed last
  n: number
}
/** A large cell to change, a small one to move up, or null: the next large one's turn. */
type Press = number | null

function next({ layout, cells, unseen, last, n }: State, press: Press): State {
  const { big: BIG, order } = layout
  const to = [...cells]
  if (press !== null && press >= BIG) {
    const big = (last + 1) % BIG
    ;[to[big], to[press]] = [cells[press], cells[big]]
    return { layout, cells: to, unseen, last: big, n }
  }
  const big = press ?? (last + 1) % BIG
  const small = order[n % order.length]
  to[big] = unseen[0]
  to[small] = cells[big]
  return { layout, cells: to, unseen: [...unseen.slice(1), cells[small]], last: big, n: n + 1 }
}

export default function TechTile({ shown, small }: { shown: boolean; small: boolean }) {
  const [{ layout, cells, last }, press] = useReducer(next, small ? SMALL : FULL, (layout) => {
    const count = layout.big + layout.order.length
    return { layout, cells: TECH_STACK.slice(0, count), unseen: TECH_STACK.slice(count), last: 0, n: 0 }
  })
  const [over, setOver] = useState<number | null>(null)
  const busy = useRef(false)
  const tapped = useRef(-Infinity)
  const tile = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!shown) return
    const id = setInterval(() => { if (!busy.current && performance.now() - tapped.current > TURN_MS && !document.hidden && inSight(tile.current)) press(null) }, TURN_MS)
    return () => clearInterval(id)
  }, [shown])

  const enter = (i: number) => { busy.current = true; setOver(i) }
  const leave = () => { busy.current = false; setOver(null) }
  const named = over ?? last

  return (
    <div ref={tile} className={`ab-tile ab-tile-hover tech${small ? ' tech-small' : ''}`} data-now={shown ? LOGOS[cells[named]].label : ''}>
      <div className="tech-grid" role="group" aria-label="Tech stack" onPointerLeave={leave}>
        {cells.map((id, i) => (
          <button
            key={i}
            type="button"
            aria-label={LOGOS[id].label}
            data-big={i < layout.big ? i : undefined}
            data-sfx
            data-pulse // the background ripples (FluidGradient.tsx)
            data-cursor-pill="outline"
            onPointerEnter={(e) => { if (e.pointerType === 'mouse') enter(i) }}
            onFocus={(e) => { if (e.target.matches(':focus-visible')) enter(i) }}
            onBlur={leave}
            // Then name the large one it went to, not what is now under the pointer.
            onClick={() => { press(i); setOver(null); tapped.current = performance.now() }}
          >
            <span className="tech-cell"><LogoIcon id={shown ? id : null} lit={shown && named === i} /></span>
          </button>
        ))}
      </div>
      <DitherName text={shown ? LOGOS[cells[named]].label : ''} />
    </div>
  )
}
