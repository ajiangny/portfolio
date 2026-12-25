/** DitherName.tsx — a line of text that dissolves into the next (ditherLine.ts). */
import { useEffect, useRef } from 'react'
import { useReducedMotion } from 'framer-motion'
import { createDitherLine, type DitherLine } from './ditherLine'

export default function DitherName({ text, align = 'center' }: { text: string; align?: 'left' | 'center' }) {
  const still = !!useReducedMotion()
  const ref = useRef<HTMLCanvasElement | null>(null)
  const line = useRef<DitherLine | null>(null)

  useEffect(() => {
    if (!ref.current) return
    const made = createDitherLine(ref.current, { align, ms: 420 })
    line.current = made
    return () => { made.destroy(); line.current = null }
  }, [align])
  useEffect(() => { line.current?.show(text, still) }, [text, still])

  return <canvas ref={ref} className="dither-name" aria-hidden="true" />
}
