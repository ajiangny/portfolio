/**
 * DotFlight.tsx — dots flying between frames and lines, over the page
 *
 * A canvas that is only there while one section turns into the next: About into
 * Work (Handoff.tsx) and Work into the Gallery (Gallery.tsx). `read` measures the
 * frames and lines as they are each frame, so it holds through resizes and panning.
 */
import { useEffect, useRef } from 'react'
import { frame, cancelFrame } from 'framer-motion'
import type { Line } from './arrival'
import { createFrameDots, type Breaking } from './frameDots'

export interface Flight {
  frames: Breaking[]
  lines: Line[]
  /** How solid each line is, 0..1. */
  solid: number[]
  /** 0 all on the frames .. 1 all on the lines. */
  k: number
  /** How far up the light ground is. */
  light: number
}

interface Props {
  /** Null while there is nothing to fly. Has to be stable. */
  read: () => Flight | null
  /** The photo's dither, for a frame marked `photo`. */
  photo?: () => HTMLCanvasElement | null
}

export default function DotFlight({ read, photo }: Props) {
  const ref = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = ref.current
    const dots = canvas && createFrameDots(canvas)
    if (!dots) return // the frames just dissolve, and the lines come up by themselves
    let on = false
    const render = () => {
      const now = read()
      if (!!now !== on) {
        on = !!now
        canvas.style.display = on ? 'block' : 'none'
        const source = on && photo?.()
        if (source) dots.photo(source)
      }
      if (!now) return
      dots.resize(window.innerWidth, window.innerHeight, Math.min(window.devicePixelRatio || 1, 2))
      dots.draw(now.frames, now.lines, now.solid, now.k, now.light, performance.now() / 1000)
    }
    frame.postRender(render, true)
    return () => { cancelFrame(render); dots.dispose() }
  }, [read, photo])

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 h-full w-full" style={{ zIndex: 8, display: 'none' }} />
}
