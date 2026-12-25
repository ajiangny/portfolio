// logoGrains.ts — the monogram gathering out of dither grains (loading screen)
//
// The logo is read into 2px cells, the background's dither size. Each cell is
// a grain that starts out scattered and swirls home when its turn comes, in
// ordered-dither order, so the mark fills in the way the dither does. To leave,
// the ripple's crests pick the grains up and carry them outward in rings.
import { GRADIENT } from './gradient/gradientConfig'

const SCATTER = [0.5, 1.9] // how far out grains start, in logo sizes
const RIDERS = 4           // grains each cell breaks into when the ripple takes it
const TRAVEL = 0.5         // share of the whole a single grain spends moving

// What a wave carries off: which crest takes it (in crests behind the front),
// how far it slides round the ring, and how long it lasts.
interface Rider { lag: number; drift: number; life: number }
interface Grain { x: number; y: number; angle: number; far: number; turn: number; riders: Rider[] }

export interface LogoGrains {
  /** Draw at form 0 (scattered, unseen) to 1 (gathered). */
  draw: (form: number) => void
  /** Carry the gathered logo off on a ripple from the centre (rippleFront). */
  ripple: (t: number, front: number, wave: number) => void
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

export async function createLogoGrains(canvas: HTMLCanvasElement, src: string, size: number): Promise<LogoGrains | null> {
  const img = new Image()
  img.src = src
  try { await img.decode() } catch { return null }
  const cell = Math.max(1, GRADIENT.DITHER_CSS_PX)
  const n = Math.round(size / cell)
  const probe = document.createElement('canvas')
  probe.width = probe.height = n
  const pctx = probe.getContext('2d')
  const ctx = canvas.getContext('2d')
  if (!pctx || !ctx) return null
  pctx.drawImage(img, 0, 0, n, n)
  const { data } = pctx.getImageData(0, 0, n, n)

  const grains: Grain[] = []
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (data[(y * n + x) * 4 + 3] < 110) continue
      grains.push({
        x: (x - n / 2) * cell,
        y: (y - n / 2) * cell,
        angle: Math.random() * Math.PI * 2,
        far: size * (SCATTER[0] + Math.random() * (SCATTER[1] - SCATTER[0])),
        turn: (BAYER[(y % 4) * 4 + (x % 4)] / 16) * 0.6 + Math.random() * 0.4,
        riders: Array.from({ length: RIDERS }, () => ({
          lag: 1 + Math.floor(Math.random() * 4) + (Math.random() - 0.5) * 0.45,
          drift: (Math.random() - 0.5) * 0.9,
          life: Math.random(),
        })),
      })
    }
  }

  // One canvas pixel per cell, over the whole screen, scaled up unsmoothed.
  let W = 0
  let H = 0
  const clear = () => {
    W = Math.ceil(window.innerWidth / cell)
    H = Math.ceil(window.innerHeight / cell)
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W
      canvas.height = H
      canvas.style.width = `${W * cell}px`
      canvas.style.height = `${H * cell}px`
    }
    ctx.clearRect(0, 0, W, H)
    ctx.fillStyle = '#0e0e10'
  }
  const dot = (x: number, y: number) => {
    ctx.fillRect(Math.round((window.innerWidth / 2 + x) / cell), Math.round((window.innerHeight / 2 + y) / cell), 1, 1)
  }

  return {
    draw(form) {
      clear()
      for (const g of grains) {
        const k = (form - g.turn * (1 - TRAVEL)) / TRAVEL
        if (k <= 0) continue
        const away = k >= 1 ? 0 : (1 - k) ** 2.4
        const a = g.angle + away * 1.8
        dot(g.x + Math.cos(a) * g.far * away, g.y + Math.sin(a) * g.far * away)
      }
    },
    ripple(t, front, wave) {
      clear()
      const gone = Math.max(0, (t - 0.25) / 0.65) // grains thin out as the rings widen
      for (const g of grains) {
        const d = Math.hypot(g.x, g.y)
        const home = Math.atan2(g.y, g.x)
        for (const r of g.riders) {
          if (r.life < gone) continue
          // It stays put until its crest arrives, then travels with it.
          const carried = Math.max(0, front - r.lag * wave - d)
          const a = home + r.drift * Math.min(1, carried / (size * 2))
          dot(Math.cos(a) * (d + carried), Math.sin(a) * (d + carried))
        }
      }
    },
  }
}
