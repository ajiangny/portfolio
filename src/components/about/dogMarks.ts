// dogMarks.ts — what a dog feels, as small pixel signs drifting up from its head

import { bayer } from '../style/dither'

const SIGNS = {
  nap: ['#####', '...#.', '..#..', '.#...', '#####'],
  love: ['.#.#.', '#####', '#####', '.###.', '..#..'],
  dance: ['..##.', '..#.#', '..#..', '###..', '###..'],
}
export type Mark = keyof typeof SIGNS

const W = 58 // art pixels
const H = 28
const LIFE = { nap: 3.6, love: 1.3, dance: 2 } // seconds from the head to the top

export function createMarks(canvas: HTMLCanvasElement, px: number) {
  const ctx = canvas.getContext('2d')
  canvas.width = W
  canvas.height = H
  canvas.style.width = `${W * px}px`
  canvas.style.height = `${H * px}px`
  let blank = true
  let was: Mark | null = null
  let t = 0
  return {
    /** `x` from the body's middle and `up` from the ground, in art pixels. */
    draw(mark: Mark | null, x: number, up: number, mid: number, dt: number) {
      if (!ctx || (!mark && blank)) return
      ctx.clearRect(0, 0, W, H)
      blank = !mark
      if (mark !== was) { was = mark; t = 0 }
      if (!mark) return
      t += dt
      canvas.style.left = `${(mid + x - W / 2) * px}px`
      canvas.style.bottom = `${up * px}px`
      ctx.fillStyle = mark === 'love' ? 'rgb(238 14 16)' : getComputedStyle(canvas).color
      for (let i = 0; i < 3; i++) {
        const age = t / LIFE[mark] - i / 3
        if (age < 0) continue
        const k = age % 1
        // Hearts go up beside the head: the name is over it.
        const side = mark === 'love' ? (Math.ceil(age) + i) % 2 * 42 - 21 : 0
        const x0 = Math.round(W / 2 - 2 + side + Math.sin(age * 5 + i * 2) * (side ? 3 : 5) + (mark === 'nap' ? k * 7 : 0))
        const y0 = Math.round((H - 6) * (1 - k))
        const ink = Math.min(1, k * 6, (1 - k) * 2.5)
        SIGNS[mark].forEach((row, y) => [...row].forEach((c, dx) => {
          if (c === '#' && bayer((x0 + dx) & 7, (y0 + y) & 7) < ink) ctx.fillRect(x0 + dx, y0 + y, 1, 1)
        }))
      }
    },
  }
}
