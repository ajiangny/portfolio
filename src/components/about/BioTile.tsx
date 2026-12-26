/**
 * BioTile.tsx — the bio, written in dither
 *
 * The whole text stands there faintly from the start, so nothing reflows. A
 * writing edge runs along each line in turn: ahead of it the faint text, behind
 * it the finished text, and at it the letters form out of the site's dots with
 * its colours parting. Only that line is on a canvas; the rest is real text.
 * Once a line is written, its marked words (bioMarks.ts) light up.
 *
 * As the edge nears the bottom the text glides up under it, and once all is
 * written it glides back to the first line. Any scrolling, touch or key in the
 * tile ends the gliding for good.
 *
 * `open` (upright phones): the tile is as tall as its text, which has no scroll of
 * its own, and is written once it comes into view, faster, as nobody waits for it.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { bayer, BONE, DOT } from '../style/dither'
import { piecesOf, readMarks } from './bioMarks'

const SPEED = { BOX: 460, OPEN: 1000 } // px of line a second
const EDGE = 90          // px over which letters form
const SPLIT = 3          // px red and blue part by, at the start of the edge
const FULL = 0.72        // opacity of written text
const GHOST = 0.15       // …and of the text still to come
const REST_MS = 1500     // at the end, before gliding back

const [R, G, B] = [1, 3, 5].map((i) => parseInt(BONE.slice(i, i + 2), 16))
const ink = (a: number) => `rgb(var(--bone-rgb) / ${a})`

interface Line { p: number; from: number; to: number; x: number; y: number; w: number; h: number; base: number }

/** Where each printed line of the paragraphs starts and ends. */
function readLines(box: HTMLElement, paras: HTMLElement[]): Line[] {
  const origin = box.getBoundingClientRect()
  const range = document.createRange()
  const lines: Line[] = []
  paras.forEach((para, p) => {
    const text = para.firstChild as Text
    let cur: Line | null = null
    for (let i = 0; i < text.length; i++) {
      range.setStart(text, i)
      range.setEnd(text, i + 1)
      const r = range.getBoundingClientRect()
      if (!r.width) { if (cur) cur.to = i + 1; continue }
      const y = r.top - origin.top + box.scrollTop
      if (!cur || Math.abs(y - cur.y) > r.height / 2) {
        cur = { p, from: i, to: i + 1, x: r.left - origin.left, y, w: 0, h: r.height, base: 0 }
        lines.push(cur)
      }
      cur.to = i + 1
      cur.w = r.right - origin.left - cur.x
    }
  })
  return lines
}

export default function BioTile({ paragraphs: source, active, open }: { paragraphs: string[]; active: boolean; open: boolean }) {
  const marked = useMemo(() => source.map(readMarks), [source])
  const paragraphs = useMemo(() => marked.map((m) => m.text), [marked])
  const still = !!useReducedMotion()
  const boxRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [seen, setSeen] = useState(false)
  const writes = active && (seen || !open)

  useEffect(() => {
    if (!open || !active) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect() } }, { rootMargin: '0px 0px -15% 0px' })
    io.observe(boxRef.current!)
    return () => io.disconnect()
  }, [open, active])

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

  useEffect(() => {
    const box = boxRef.current
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d', { willReadFrequently: true })
    if (!box || !canvas || !ctx || still || !writes) return
    const paras = [...box.querySelectorAll<HTMLElement>('p')]

    let raf = 0
    let last = 0
    let lines: Line[] = []
    let at = 0       // line being written
    let along = 0    // px written of it
    let doneAt = 0
    let hands = false // the visitor has taken over the scrolling
    let sheet: { alpha: Uint8ClampedArray; image: ImageData; w: number; h: number; dpr: number } | null = null

    const inked = paras.map(() => 0) // how much of each has lit up
    /** The written part, in pieces. Only what is new is added, so none lights up twice and the cursor keeps its word. */
    const write = (into: HTMLElement, p: number, end: number) => {
      let have = into.textContent!.length
      if (have > end) { into.textContent = ''; have = 0 }
      const breaks = lines.filter((l) => l.p === p).map((l) => l.from)
      into.append(...piecesOf(marked[p], end, breaks).filter((piece) => piece.from >= have).map((piece) => {
        if (!piece.marked) return document.createTextNode(piece.text)
        const mark = document.createElement('mark')
        mark.textContent = piece.text
        mark.dataset.cursorPill = 'word'
        if (piece.from >= inked[p]) mark.className = 'fresh'
        return mark
      }))
      inked[p] = Math.max(inked[p], end)
    }

    /** Give each paragraph's three stretches (written, being written, to come) their ink. */
    const paint = () => {
      paras.forEach((para, p) => {
        const line = lines[at]
        const parts = para.querySelectorAll('span')
        const text = paragraphs[p]
        const [a, b] = !line || p < line.p ? [text.length, text.length] : p > line.p ? [0, 0] : [line.from, line.to]
        ;[text.slice(0, a), text.slice(a, b), text.slice(b)].forEach((t, i) => {
          if (parts[i].textContent === t) return
          if (i) parts[i].textContent = t
          else write(parts[i], p, a)
        })
      })
    }

    const setLine = () => {
      const line = lines[at]
      paint()
      sheet = null
      if (!line) { canvas.style.visibility = 'hidden'; return }
      const dpr = window.devicePixelRatio || 1
      const w = Math.ceil((line.w + SPLIT * 2) * dpr)
      const h = Math.ceil(line.h * dpr)
      canvas.width = w
      canvas.height = h
      Object.assign(canvas.style, {
        visibility: 'visible', width: `${w / dpr}px`, height: `${h / dpr}px`,
        left: `${line.x}px`, top: `${line.y}px`,
      })
      const css = getComputedStyle(paras[line.p])
      // Set on the page's own canvas, so it takes the page's font smoothing and weighs the same.
      ctx.font = `${css.fontWeight} ${parseFloat(css.fontSize) * dpr}px ${css.fontFamily}`
      ctx.fillStyle = BONE
      const m = ctx.measureText('x')
      // The browser centres the font's ascent and descent in the line's own box.
      const base = (h + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent)) / 2
      ctx.fillText(paragraphs[line.p].slice(line.from, line.to).trimEnd(), 0, Math.round(base))
      const { data } = ctx.getImageData(0, 0, w, h)
      const alpha = new Uint8ClampedArray(w * h)
      for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3]
      sheet = { alpha, image: ctx.createImageData(w, h), w, h, dpr }
      draw() // at once, or the line just read flashes at full strength
    }

    const draw = () => {
      if (!sheet) return
      const { alpha, image, w, h, dpr } = sheet
      const { data } = image
      const dot = DOT * dpr
      data.fill(0)
      for (let cx = 0; cx * dot < w; cx++) {
        const k = Math.min(1, Math.max(0, (along - cx * DOT) / EDGE)) // 0 to come, 1 written
        const part = k > 0 && k < 1 ? Math.round(SPLIT * dpr * (1 - k)) : 0
        const x1 = Math.min(w, Math.round((cx + 1) * dot))
        for (let y = 0; y < h; y++) {
          const on = bayer(cx & 7, Math.floor(y / dot) & 7) < k
          const s = part && on ? part : 0
          for (let x = Math.round(cx * dot); x < x1; x++) {
            const red = x + s < w ? alpha[y * w + x + s] : 0
            const blue = x >= s ? alpha[y * w + x - s] : 0
            const mid = alpha[y * w + x]
            const a = Math.max(red, mid, blue)
            if (!a) continue
            const o = (y * w + x) * 4
            data[o] = (R * red) / a
            data[o + 1] = (G * mid) / a
            data[o + 2] = (B * blue) / a
            data[o + 3] = a * (on ? FULL : GHOST)
          }
        }
      }
      ctx.putImageData(image, 0, 0)
    }

    /** Ease the text towards where it should stand. */
    const glide = (to: number, dt: number, rate: number) => {
      const max = box.scrollHeight - box.clientHeight
      const goal = Math.max(0, Math.min(max, to))
      pos += (goal - pos) * (1 - Math.exp(-dt * rate))
      if (Math.abs(goal - pos) < 0.4) pos = goal
      box.scrollTop = pos
      return pos === goal
    }
    let pos = box.scrollTop

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const line = lines[at]
      if (line) {
        along += (open ? SPEED.OPEN : SPEED.BOX) * dt
        draw()
        // A line of room is kept under the one being written.
        if (!hands && !open) glide(line.y + line.h * 2.6 - box.clientHeight, dt, 5)
        if (along >= line.w + EDGE) { at++; along = 0; setLine() }
        return
      }
      if (!doneAt) doneAt = now
      if (hands || open || (now - doneAt > REST_MS && glide(0, dt, 2.6))) cancelAnimationFrame(raf)
    }

    const start = () => {
      paras.forEach((para, p) => { para.textContent = paragraphs[p] })
      lines = readLines(box, paras)
      paras.forEach((para) => {
        para.textContent = ''
        for (const a of [FULL, 0, GHOST]) {
          const span = document.createElement('span')
          span.style.color = ink(a)
          para.append(span)
        }
      })
      setLine()
    }

    // A new width moves the line breaks: carry on from the same place in the text.
    let width = 0
    const ro = new ResizeObserver(() => {
      if (!width || box.clientWidth === width) { width = box.clientWidth; return }
      width = box.clientWidth
      const was = lines[at]
      start()
      if (!was) { at = lines.length; setLine(); return }
      at = Math.max(0, lines.findIndex((l) => l.p === was.p && l.to > was.from))
      along = 0
      setLine()
    })

    const takeOver = () => { hands = true }
    let stop = false
    document.fonts.ready.then(() => {
      if (stop) return
      start()
      ro.observe(box)
      last = performance.now()
      raf = requestAnimationFrame(frame)
    })
    const events = ['wheel', 'pointerdown', 'touchstart', 'keydown', 'focus'] as const
    events.forEach((e) => box.addEventListener(e, takeOver, { passive: true }))
    return () => {
      stop = true
      cancelAnimationFrame(raf)
      ro.disconnect()
      events.forEach((e) => box.removeEventListener(e, takeOver))
      canvas.style.visibility = 'hidden'
      paras.forEach((para, p) => { para.textContent = paragraphs[p] })
    }
  }, [writes, open, still, paragraphs, marked])

  return (
    <div className="ab-tile ab-tile-hover bio" data-open={open || undefined}>
      <div ref={boxRef} data-lenis-prevent={open ? undefined : true} className="bio-text" tabIndex={open ? undefined : 0} role="region" aria-label="About Andrew">
        {marked.map((m) => (
          <p key={`${still}${m.text}`} style={{ color: ink(still ? FULL : GHOST) }}>
            {still ? piecesOf(m).map((x) => (x.marked ? <mark key={x.from} data-cursor-pill="word">{x.text}</mark> : x.text)) : m.text}
          </p>
        ))}
        <canvas ref={canvasRef} aria-hidden="true" />
      </div>
    </div>
  )
}
