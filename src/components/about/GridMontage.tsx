/**
 * GridMontage.tsx — the About art wall as plain images
 *
 * Stands in for ArtWall.tsx under reduced motion or without WebGL2: the same
 * layout (wallLayout.ts), no tilt, and the pictures simply fade.
 */
import { useEffect, useMemo, useState } from 'react'
import { motion, useTransform, type MotionValue } from 'framer-motion'
import { layoutWall, PHOTO, type WallCell } from './wallLayout'

const FADE_LEN = 0.08

function Cell({ cell, progress }: {
  cell: WallCell
  progress: MotionValue<number>
}) {
  // The photo fades on its own cue; the one in its tile follows (AboutBento).
  const start = cell.isProfile ? PHOTO.CROSS[0] : cell.leaveStart
  const opacity = useTransform(progress, [start, start + FADE_LEN], [cell.opacity, 0])
  const { y, blur, a } = cell.shadow
  return (
    <motion.div
      className="absolute overflow-hidden"
      style={{
        left: cell.x - cell.w / 2,
        top: cell.y - cell.h / 2,
        width: cell.w,
        height: cell.h,
        opacity,
        zIndex: cell.z,
        borderRadius: 2,
        boxShadow: `0 ${y}px ${blur}px rgba(0,0,0,${a})`,
      }}
    >
      <img
        src={cell.src}
        alt=""
        className="absolute inset-0 w-full h-full object-cover"
        style={{ objectPosition: cell.isProfile ? 'top center' : 'center' }}
      />
    </motion.div>
  )
}

export default function GridMontage({ images, cols, profileIndex, progress }: {
  images: string[]
  cols: number
  profileIndex: number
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
    () => layoutWall(images, cols, profileIndex, vp.w * 0.88, vp.h - 96),
    [images, cols, profileIndex, vp],
  )
  return (
    <div className="relative" style={{ width, height }}>
      {cells.map((c) => (
        <Cell key={c.src} cell={c} progress={progress} />
      ))}
    </div>
  )
}
