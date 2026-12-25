// dogDish.ts — draws the food (dogFood.ts moves it): dots gather into it, and every bite takes some away

import { DOT_INKS, flight, hash } from './dogBall'
import { FOODS, type Food } from './dogFood'

export const DISH = 20   // across, in art pixels
const FIELD = 60
const FORM_S = 0.6
const GONE_S = 0.8
const CRUMB_S = 0.7
const SHEET = '/animation/dog-food.png' // FOODS, side by side
const BITTEN = [0, 6, 10, 14, DISH + 9] // how far in from the dog's side, after each bite

interface Bit { x: number; y: number; ink: string; n: number }
interface Crumb { x: number; y: number; vx: number; vy: number; left: number; ink: string }

export function createDish(el: HTMLElement, px: number) {
  const canvas = el.querySelector('canvas')!
  const ctx = canvas.getContext('2d')
  canvas.width = canvas.height = FIELD
  canvas.style.width = canvas.style.height = `${FIELD * px}px`
  const dpr = window.devicePixelRatio || 1
  const snap = (v: number) => Math.round(v * dpr) / dpr
  let foods: Bit[][] | null = null
  let asked = false
  const crumbs: Crumb[] = []
  let k = 0
  let had = 0
  let shown = false

  /** The art is only fetched once somebody is fed. */
  const warm = () => {
    if (asked) return
    asked = true
    const img = new Image()
    img.onload = () => {
      const c = document.createElement('canvas')
      c.width = img.width
      c.height = img.height
      const g = c.getContext('2d', { willReadFrequently: true })
      if (!g) return
      g.drawImage(img, 0, 0)
      foods = FOODS.map((_, i) => {
        const { data } = g.getImageData(i * DISH, 0, DISH, DISH)
        const bits: Bit[] = []
        for (let y = 0; y < DISH; y++) for (let x = 0; x < DISH; x++) {
          const p = (y * DISH + x) * 4
          if (data[p + 3] > 127) bits.push({ x, y, n: y * DISH + x, ink: `rgb(${data[p]} ${data[p + 1]} ${data[p + 2]})` })
        }
        return bits
      })
    }
    img.onerror = () => { asked = false }
    img.src = SHEET
  }

  const missing = (b: Bit, bites: number, from: number) =>
    bites > 0 && (from < 0 ? b.x : DISH - 1 - b.x) < BITTEN[bites] + Math.cos(b.y * 1.15 + bites * 2) * 1.6 // toothmarks

  return {
    warm,
    draw(f: Food, dt: number, still: boolean) {
      const on = f.mode !== 'none'
      if (on && !shown) { k = still ? 1 : 0; had = 0; crumbs.length = 0 }
      shown = on
      k = Math.max(0, Math.min(1, k + (on ? dt / FORM_S : -dt / GONE_S)))
      if (k <= 0 && !crumbs.length) { el.style.visibility = 'hidden'; return }
      el.style.visibility = 'visible'
      if (on) el.style.transform = `translate(${snap(f.x)}px, ${snap(f.y)}px)`
      if (!ctx || !foods) return
      ctx.clearRect(0, 0, FIELD, FIELD)
      const o = (FIELD - DISH) / 2
      const bits = foods[f.kind]
      if (f.bites > had) {
        // The bite just taken, as crumbs.
        if (!still) for (const b of bits) {
          if (missing(b, had, f.from) || !missing(b, f.bites, f.from) || Math.random() > 0.22) continue
          crumbs.push({ x: b.x, y: b.y, vx: (Math.random() - 0.5) * 34, vy: -18 - Math.random() * 22, left: CRUMB_S * (0.5 + Math.random() / 2), ink: b.ink })
        }
        had = f.bites
      }
      for (const b of bits) {
        if (k <= 0 || missing(b, had, f.from)) continue
        const { away, far, late, beat } = flight(b.x - DISH / 2, b.y - DISH / 2, b.n)
        const come = Math.max(0, Math.min(1, (k - late) / 0.55))
        if (come <= 0) continue
        // In from all round; left alone, it falls apart downwards.
        const out = (1 - come) ** 2 * far * 0.8
        ctx.fillStyle = out > 1 ? DOT_INKS(beat) : b.ink
        ctx.fillRect(o + Math.round(b.x + Math.cos(away) * out), o + Math.round(b.y + (on ? Math.sin(away) * out : out)), 1, 1)
      }
      for (let i = crumbs.length - 1; i >= 0; i--) {
        const c = crumbs[i]
        c.vy += 150 * dt
        c.x += c.vx * dt
        c.y += c.vy * dt
        if ((c.left -= dt) <= 0) { crumbs.splice(i, 1); continue }
        if (c.left < 0.2 && hash(i) > c.left * 5) continue
        ctx.fillStyle = c.ink
        ctx.fillRect(o + Math.round(c.x), o + Math.round(c.y), 1, 1)
      }
    },
  }
}
