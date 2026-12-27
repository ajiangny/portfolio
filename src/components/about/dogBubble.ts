// dogBubble.ts — what a dog can be asked, and what it says
//
// The name bubble (Cursor.tsx) pulled apart into three small ones, one for each
// thing to ask; asked to talk, they run together again into one that holds the
// words. The same ink as the cursor (style/goo.ts), but in the dogs' own layer,
// so it follows the dog and its buttons are real ones.

import { slotsOf } from './dogBabble'
import { gooPath, type Pill } from '../style/goo'

const HALF_H = typeof window !== 'undefined' && window.matchMedia?.('(hover: none)').matches ? 22 : 15 // room for a finger
const GAP = 7
const UP = 21 + HALF_H   // the middle of the small ones, over the head
const ARCH = 7           // the one in the middle sits higher
const EDGE = 8           // px kept to the screen's sides
const HOLD_S = 2.6       // words stay this long once they are all there
const TAIL = [{ x: 0, y: -7, r: 3.5 }, { x: 0, y: -14, r: 4.5 }, { x: 0, y: -23, r: 5 }]

type Spring = { v: number; d: number }
const KEYS = ['x', 'y', 'hw', 'hh'] as const
type Blob = Record<(typeof KEYS)[number], Spring>

export function createBubble(el: HTMLElement, still: boolean) {
  const path = el.querySelector('path')!
  const words = el.querySelector('p')!
  const said = words.children[0] as HTMLElement
  const unsaid = words.children[1] as HTMLElement
  const buttons = [...el.querySelectorAll('button')]
  const blobs: Blob[] = [0, 1, 2].map(() => ({ x: { v: 0, d: 0 }, y: { v: -UP, d: 0 }, hw: { v: 0, d: 0 }, hh: { v: 0, d: 0 } }))
  let mode: 'none' | 'menu' | 'words' = 'none'
  let grown = 0          // 0 = nothing there
  let t = 0
  let size = { w: 0, h: 0 }
  let slots: number[] = []
  let rate = 20
  let count = -1
  let eager = false
  let drawn = ''
  let asks: HTMLButtonElement[] = []

  const set = (to: typeof mode) => {
    if (mode === 'none' && grown < 0.05) for (const b of blobs) { b.x.v = 0; b.y.v = -UP; b.hw.v = b.hh.v = 0; for (const k of KEYS) b[k].d = 0 }
    mode = to
    t = 0
    eager = false
    el.dataset.mode = to
  }

  return {
    get mode() { return mode },
    /** `names`: which of its buttons there are this time. */
    ask(names: string[], label: string) {
      asks = buttons.filter((b) => { const on = names.includes(b.dataset.ask!); b.hidden = !on; return on })
      el.setAttribute('aria-label', label)
      set('menu')
    },
    /** The first of them, as soon as it can be seen. */
    focus() { eager = true },
    /** Writes it out at `perS` letters a second; returns how long that takes. */
    say(text: string, perS: number) {
      slots = slotsOf(text)
      rate = perS
      count = -1
      said.textContent = ''
      unsaid.textContent = text
      size = { w: words.offsetWidth, h: words.offsetHeight }
      set('words')
      return (slots[slots.length - 1] + 1) / rate
    },
    close() { if (mode !== 'none') set('none') },

    /** `x`, `y`: over the dog's head, in the layer; `at`: the layer on screen. True when the words are over. */
    draw(x: number, y: number, at: DOMRect, dt: number) {
      if (mode === 'none' && grown <= 0) return false
      t += dt
      grown = still ? (mode === 'none' ? 0 : 1) : Math.max(0, Math.min(1, grown + (mode === 'none' ? -dt / 0.16 : dt / 0.2)))
      el.style.visibility = grown > 0 ? 'visible' : 'hidden'
      if (eager && mode === 'menu' && t > 0.05) { eager = false; asks[0]?.focus({ preventScroll: true }) }
      if (grown <= 0) { drawn = ''; path.setAttribute('d', ''); return false }

      // Where the three belong.
      const wide = asks.map((b) => b.offsetWidth)
      const all = mode === 'words' ? size.w + 26 : wide.reduce((s, w) => s + w, 0) + GAP * (asks.length - 1)
      const tall = mode === 'words' ? size.h + 16 : HALF_H * 2 + ARCH
      const sx = at.left + x
      const shift = Math.max(EDGE + all / 2 - sx, 0) + Math.min(window.innerWidth - EDGE - all / 2 - sx, 0)
      // No room above: it slides down over the dog.
      const drop = Math.max(0, EDGE + tall + UP - HALF_H - (at.top + y))
      let left = shift - all / 2
      const goal = blobs.map((_, i) => {
        if (mode === 'words') {
          const k = i === 1 ? 1 : 0.5 // the outer two hide inside the one that holds the words
          return { x: shift, y: -21 - tall / 2 + drop, hw: (all / 2) * k, hh: (tall / 2) * k }
        }
        if (mode === 'none') return { x: shift * 0.5, y: -UP / 2 + drop, hw: 0, hh: 0 }
        if (i >= asks.length) return { x: shift, y: -UP + drop, hw: 0, hh: 0 }
        const w = wide[i]
        const c = { x: left + w / 2, y: -UP + drop - (asks.length === 3 && i === 1 ? ARCH : 0), hw: w / 2, hh: HALF_H }
        left += w + GAP
        return c
      })
      let off = 0
      blobs.forEach((b, i) => {
        for (const k of KEYS) {
          const s = b[k]
          if (still) { s.v = goal[i][k]; continue }
          for (let n = 0; n < 2; n++) { s.d += ((goal[i][k] - s.v) * 380 - s.d * (mode === 'none' ? 40 : 27)) * (dt / 2); s.v += s.d * (dt / 2) }
        }
        off = Math.max(off, Math.abs(goal[i].x - b.x.v), Math.abs(goal[i].hw - b.hw.v))
      })

      el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`
      const pills: Pill[] = blobs.filter((b) => b.hw.v > 1 && b.hh.v > 1)
        .map((b) => ({ x: b.x.v, y: b.y.v, hw: b.hw.v, hh: b.hh.v, r: HALF_H }))
      const now = pills.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.hw.toFixed(1)} ${p.hh.toFixed(1)}`).join() + grown.toFixed(2)
      if (now !== drawn) {
        drawn = now
        // Stringy while they part, clean once they have.
        const tail = drop > 0 ? TAIL.map((d) => ({ ...d, r: 0.01 })) : TAIL.map((d) => ({ ...d, r: d.r * grown }))
        path.setAttribute('d', gooPath(tail, pills, 0, 0, 9 + Math.min(1, off / 24) * 13))
      }
      asks.forEach((b, i) => {
        b.style.transform = `translate(${blobs[i].x.v.toFixed(1)}px, ${blobs[i].y.v.toFixed(1)}px) translate(-50%, -50%)`
        b.style.opacity = String(mode === 'menu' ? Math.max(0, Math.min(1, blobs[i].hw.v / Math.max(1, goal[i].hw) * 3 - 1.9)) : 0)
      })
      words.style.opacity = mode === 'words' ? String(Math.min(1, t / 0.18)) : '0'
      if (mode !== 'words') return false
      words.style.transform = `translate(${blobs[1].x.v.toFixed(1)}px, ${blobs[1].y.v.toFixed(1)}px) translate(-50%, -50%)`
      let n = count < 0 ? 0 : count
      while (n < slots.length && slots[n] <= t * rate) n++
      if (n !== count) {
        count = n
        const text = said.textContent! + unsaid.textContent!
        said.textContent = text.slice(0, n)
        unsaid.textContent = text.slice(n)
      }
      return t > (slots[slots.length - 1] + 1) / rate + HOLD_S
    },
  }
}
