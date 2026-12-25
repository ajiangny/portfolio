/**
 * DotFlight.tsx — dots flying between frames and lines, over the page
 *
 * A canvas that is only there while one section turns into the next: About into
 * Work (Handoff.tsx), Work into the Gallery (Gallery.tsx), and its prints into
 * Contact's camp (contact/CampFall.tsx). `read` measures the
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
  /** Points to go to instead of the lines, those to land first coming first; a new array when they change. */
  points?: Float32Array
  /** The pictures the frames' `cell`s are in; likewise. */
  atlas?: HTMLCanvasElement | null
  sweep?: readonly number[]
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
    let points: Flight['points']
    let atlas: Flight['atlas']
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
      if (now.points && now.points !== points) dots.points(points = now.points)
      if (now.atlas && now.atlas !== atlas) dots.atlas(atlas = now.atlas)
      dots.draw(now.frames, now.lines, now.solid, now.k, now.light, performance.now() / 1000, now.sweep)
    }
    frame.postRender(render, true)
    return () => { cancelFrame(render); dots.dispose() }
  }, [read, photo])

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 h-full w-full" style={{ zIndex: 8, display: 'none' }} />
}
