// artCloseup.ts — close-ups of Andrew's artwork for the background
//
// FluidGradient hands these to the shader, which lets the dither gather into
// them (uArtA / uArtB in shaders.ts). Each is a screen-shaped crop of a piece
// from data/sectionArt.ts in greyscale, contrast-stretched so that dark
// paintings and pale sketches read equally at low strength.
import { TALL, type ArtFrame } from '../../data/sectionArt'

const WIDTH = 960 // px; the dither hides anything finer

/** Lets a frame through: all of it at once would hold up the page. */
const breath = () => new Promise<void>((go) => { setTimeout(go) })

function toGrey(data: Uint8ClampedArray) {
  const grey = new Float32Array(data.length / 4)
  for (let i = 0; i < grey.length; i++) {
    grey[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]
  }
  return grey
}

export async function artCloseup(frame: ArtFrame, aspect: number): Promise<HTMLCanvasElement | null> {
  const img = new Image()
  img.src = frame.src
  try { await img.decode() } catch { return null }

  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = Math.max(2, Math.round(WIDTH / aspect))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null

  // Frame it: `focus` lands on `at`, as far as the picture's edges allow.
  const W = img.naturalWidth
  const H = img.naturalHeight
  const { at, zoom } = aspect < 1 ? frame.tall ?? TALL : frame
  const cw = Math.min(W, H * aspect) * zoom
  const ch = cw / aspect
  const x = Math.max(0, Math.min(W - cw, frame.focus[0] * W - at[0] * cw))
  const y = Math.max(0, Math.min(H - ch, frame.focus[1] * H - at[1] * ch))
  ctx.drawImage(img, x, y, cw, ch, 0, 0, canvas.width, canvas.height)
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
  await breath()
  const grey = toGrey(image.data)
  const counts = new Uint32Array(256)
  for (const v of grey) counts[Math.min(255, Math.round(v))]++
  const level = (share: number) => {
    let seen = 0
    for (let v = 0; v < 256; v++) { seen += counts[v]; if (seen >= share * grey.length) return v }
    return 255
  }
  const lo = level(0.03)
  const span = Math.max(level(0.97) - lo, 24)
  await breath()
  // Bring the average to mid-grey, so a night scene does not flood a light
  // section with ink (nor a white sketch a dark one).
  let sum = 0
  for (let i = 0; i < grey.length; i++) {
    grey[i] = Math.max(0, Math.min(1, (grey[i] - lo) / span))
    sum += grey[i]
  }
  const mean = Math.max(0.05, Math.min(0.95, sum / grey.length))
  const gamma = Math.max(0.45, Math.min(2, Math.log(0.55) / Math.log(mean)))
  const curve = Float32Array.from({ length: 1025 }, (_, i) => (i / 1024) ** gamma * 255)
  for (let i = 0; i < grey.length; i++) {
    const v = curve[Math.round(grey[i] * 1024)]
    image.data[i * 4] = v
    image.data[i * 4 + 1] = v
    image.data[i * 4 + 2] = v
    image.data[i * 4 + 3] = 255
  }
  ctx.putImageData(image, 0, 0)
  return canvas
}
