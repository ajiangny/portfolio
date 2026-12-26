// wallTone.ts — the tones the art wall's pictures are printed in, as black and white dots
//
// Dots have few tones to give, so each picture gets the whole range: its own darkest and
// lightest parts are the ends, and its middle is brought near the middle.

/** Black point, white point and gamma. */
export type Tone = [number, number, number]
export const PLAIN: Tone = [0, 1, 0.8]
const CUT = 0.03     // of the pixels, at either end, that may go solid
const MIDDLE = 0.42  // how light the picture is on the whole
const GAMMA = [0.55, 1.35]

/** From a picture's lights (0..1), in any order. */
export function toneOf(lights: number[]): Tone {
  if (!lights.length) return PLAIN
  const sorted = [...lights].sort((a, b) => a - b)
  const low = sorted[Math.floor((sorted.length - 1) * CUT)]
  const high = Math.max(low + 0.25, sorted[Math.ceil((sorted.length - 1) * (1 - CUT))])
  const mean = lights.reduce((s, v) => s + Math.max(0, Math.min(1, (v - low) / (high - low))), 0) / lights.length
  const gamma = Math.log(MIDDLE) / Math.log(Math.max(0.02, Math.min(0.98, mean)))
  return [low, high, Math.max(GAMMA[0], Math.min(GAMMA[1], gamma))]
}

export const light = (r: number, g: number, b: number) => (r * 0.299 + g * 0.587 + b * 0.114) / 255
export const toned = (v: number, [low, high, gamma]: Tone) => Math.max(0, Math.min(1, (v - low) / (high - low))) ** gamma

const [W, H] = [40, 60]
/** The tone for a loaded picture, read off a small copy of it. */
export const readTone = (img: CanvasImageSource): Tone => readLights(img).tone

/** The same, with how light it is at a point (0..1 across and down). */
export function readLights(img: CanvasImageSource): { tone: Tone; at: (u: number, v: number) => number } {
  const pen = Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d', { willReadFrequently: true })
  if (!pen) return { tone: PLAIN, at: () => 0.5 }
  pen.drawImage(img, 0, 0, W, H)
  const { data } = pen.getImageData(0, 0, W, H)
  const lights = Array.from({ length: data.length / 4 }, (_, i) => light(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]))
  const cell = (v: number, n: number) => Math.max(0, Math.min(n - 1, Math.floor(v * n)))
  return { tone: toneOf(lights), at: (u, v) => lights[cell(v, H) * W + cell(u, W)] }
}
