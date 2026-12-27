/**
 * GridMontage.tsx — the About art wall as plain images
 *
 * Stands in for ArtWall.tsx under reduced motion or without WebGL2: the same
 * layout (wallLayout.ts), no tilt, and the pictures simply fade. They are printed in
 * 1-bit dots here too, which clear while one is pointed at or touched.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, useTransform, type MotionValue } from 'framer-motion'
import { fitW, layoutWall, PHOTO, type WallCell } from './wallLayout'
import { light, readTone, toned } from './wallTone'
import { bayer, BONE, DOT, INK } from '../style/dither'

const FADE_LEN = 0.08

/** The picture in dots, cropped to cover as object-fit does. */
function print(img: HTMLImageElement, canvas: HTMLCanvasElement, top: boolean) {
  const { width: w, height: h } = canvas
  const pen = canvas.getContext('2d')
  if (!pen || !img.naturalWidth) return
  const k = Math.max(w / img.naturalWidth, h / img.naturalHeight)
  const [iw, ih] = [img.naturalWidth * k, img.naturalHeight * k]
  pen.drawImage(img, (w - iw) / 2, top ? 0 : (h - ih) / 2, iw, ih)
  const { data } = pen.getImageData(0, 0, w, h)
  const tone = readTone(img)
  pen.fillStyle = INK
  pen.fillRect(0, 0, w, h)
  pen.fillStyle = BONE
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = (y * w + x) * 4
    if (toned(light(data[i], data[i + 1], data[i + 2]), tone) > bayer(x, y)) pen.fillRect(x, y, 1, 1)
  }
}

function Cell({ cell, progress }: {
  cell: WallCell
  progress: MotionValue<number>
}) {
  // The photo fades on its own cue; the one in its tile follows (AboutBento).
  const start = cell.isProfile ? PHOTO.CROSS[0] : cell.leaveStart
  const opacity = useTransform(progress, [start, start + FADE_LEN], [cell.opacity, 0])
  const img = useRef<HTMLImageElement | null>(null)
  const dots = useRef<HTMLCanvasElement | null>(null)
  const [w, h] = [Math.max(1, Math.round(cell.w / DOT)), Math.max(1, Math.round(cell.h / DOT))]
  useEffect(() => {
    let gone = false
    void img.current?.decode().then(() => { if (!gone && img.current && dots.current) print(img.current, dots.current, cell.isProfile) }, () => {})
    return () => { gone = true }
  }, [cell, w, h])
  return (
    <motion.div
      className="grid-cell absolute overflow-hidden"
      style={{
        left: cell.x - cell.w / 2,
        top: cell.y - cell.h / 2,
        width: cell.w,
        height: cell.h,
        opacity,
        zIndex: cell.z,
        borderRadius: 2,
      }}
    >
      <img
        ref={img}
        src={cell.src}
        alt=""
        className="absolute inset-0 w-full h-full object-cover"
        style={{ objectPosition: cell.isProfile ? 'top center' : 'center' }}
      />
      <canvas ref={dots} width={w} height={h} className="absolute inset-0 w-full h-full" style={{ imageRendering: 'pixelated' }} />
    </motion.div>
  )
}

export default function GridMontage({ images, cols, profileIndex, tall, progress }: {
  images: string[]
  cols: number
  profileIndex: number
  tall: boolean
  progress: MotionValue<number>
}) {
  const [vp, setVp] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }))
  useEffect(() => {
    const onResize = () => setVp({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  // 96 = the wrapper's padding in About.tsx.
  const { width, height, cells } = useMemo(
    () => layoutWall(images, cols, profileIndex, vp.w * fitW(tall), vp.h - 96, tall),
    [images, cols, profileIndex, tall, vp],
  )
  return (
    <div className="relative" style={{ width, height }}>
      {cells.map((c) => (
        <Cell key={c.src} cell={c} progress={progress} />
      ))}
    </div>
  )
}
