/** LogoIcon.tsx — one logo from logos.ts, changing and lighting up in dither. */
import { useEffect, useRef } from 'react'
import { useReducedMotion } from 'framer-motion'
import { createDitherIcon, type DitherIcon } from './ditherIcon'
import type { LogoId } from '../../data/logos'

/** Nothing is drawn until there is an `id`; the first one forms out of dots. */
export default function LogoIcon({ id, lit }: { id: LogoId | null; lit: boolean }) {
  const still = !!useReducedMotion()
  const ref = useRef<HTMLCanvasElement | null>(null)
  const icon = useRef<DitherIcon | null>(null)

  useEffect(() => {
    if (!ref.current) return
    const made = createDitherIcon(ref.current)
    icon.current = made
    return () => { made.destroy(); icon.current = null }
  }, [])
  useEffect(() => { if (id) icon.current?.show(id, still) }, [id, still])
  useEffect(() => { icon.current?.light(lit, still) }, [lit, still])

  return <canvas ref={ref} className="logo-icon" data-lit={(id && lit) || undefined} aria-hidden="true" />
}
