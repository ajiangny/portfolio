/**
 * useOpenOver.ts — a small tile grows over the page (upright phones)
 *
 * What opens is a popover that starts out exactly over the tile and grows to the width
 * of all of them and the height of its text (`.over-in`), which is set at that width from
 * the start and so never reflows. The page keeps its length and its place. It
 * shrinks back into the tile, wherever that has got to, at a scroll, a tap outside, Escape
 * or its Close button; the last two give the focus back to the tile's button.
 */
import { useCallback, useEffect, useRef, useState } from 'react'

const SHUT_PX = 8 // of scrolling, and it goes
const EDGE_PX = 8 // it keeps off the screen's edges
const OPEN_MS = 520
const CLOSE_MS = 380
const FADE = 0.25 // of the way, over which it takes the tile's place

interface Box { left: number; top: number; width: number; height: number }

export default function useOpenOver(on: boolean) {
  const [open, setOpen] = useState(false)
  const tileRef = useRef<HTMLDivElement | null>(null)
  const overRef = useRef<HTMLDivElement | null>(null)
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  const grown = useRef(0) // 0 the tile, 1 open
  const full = useRef<Box | null>(null)
  const raf = useRef(0)

  const close = useCallback(() => {
    setOpen(false)
    buttonRef.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  useEffect(() => {
    const tile = tileRef.current
    const over = overRef.current
    if (!on || !tile || !over?.showPopover || (!open && !grown.current)) return

    /** From wherever it is: it can be turned round half-way. */
    const go = (to: number, ms: number) => {
      cancelAnimationFrame(raf.current)
      const from = grown.current
      const start = performance.now()
      const step = (now: number) => {
        const t = ms ? Math.min(1, Math.max(0, now - start) / ms) : 1
        const k = grown.current = t === 1 ? to : from + (to - from) * (1 - (1 - t) ** 4)
        const a = tile.getBoundingClientRect()
        const b = full.current!
        for (const side of ['left', 'top', 'width', 'height'] as const) over.style[side] = `${a[side] + (b[side] - a[side]) * k}px`
        over.style.opacity = `${Math.min(1, k / FADE)}`
        if (t < 1) raf.current = requestAnimationFrame(step)
        else if (!to) over.hidePopover()
      }
      step(start)
    }
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!open) { go(0, still ? 0 : CLOSE_MS); return }

    if (!over.matches(':popover-open')) over.showPopover()
    const r = tile.getBoundingClientRect()
    const wide = (tile.closest('.about-bento') ?? tile).getBoundingClientRect()
    const text = over.querySelector<HTMLElement>('.over-in')!
    const frame = over.offsetWidth - over.clientWidth
    const foot = over.querySelector<HTMLElement>('.over-close')!.offsetHeight + frame
    text.style.width = `${wide.width - frame}px`
    text.style.height = 'auto'
    const height = Math.min(window.innerHeight - EDGE_PX * 2, text.offsetHeight + foot)
    text.style.height = `${height - foot}px`
    full.current = { left: wide.left, width: wide.width, height, top: Math.max(EDGE_PX, Math.min(r.top, window.innerHeight - EDGE_PX - height)) }
    go(1, still ? 0 : OPEN_MS)
    over.focus({ preventScroll: true }) // something to read

    const from = window.scrollY
    const shut = () => setOpen(false)
    const onScroll = () => { if (Math.abs(window.scrollY - from) > SHUT_PX) shut() }
    const onUp = (e: PointerEvent) => { if (!(e.target instanceof Node && (tile.contains(e.target) || over.contains(e.target)))) shut() } // a swipe has no pointerup
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('pointerup', onUp)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', shut)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', shut)
    }
  }, [on, open, close])

  return { open: on && open, toggle: () => setOpen((was) => !was), close, tileRef, overRef, buttonRef }
}
