/**
 * StarBadge.tsx — spinning ring of text around a chrome four-point star.
 *
 * The ring text is set on an SVG circle path, so it scales with the badge.
 * The ring turns slowly (`.star-spin`, still under reduced motion) and the
 * star is filled with the --chrome ramp via an SVG gradient.
 */
import { useId, type CSSProperties } from 'react'

export interface StarBadgeProps {
  text: string
  size?: string
  className?: string
  style?: CSSProperties
}

// A concave four-point star, centred on (50, 50).
const STAR = 'M50 14 C53 38 62 47 86 50 C62 53 53 62 50 86 C47 62 38 53 14 50 C38 47 47 38 50 14 Z'

export default function StarBadge({ text, size = 'clamp(120px, 14vw, 210px)', className, style }: StarBadgeProps) {
  const id = useId().replace(/:/g, '')
  return (
    <div className={className} style={{ width: size, height: size, position: 'relative', ...style }}>
      <svg viewBox="0 0 200 200" className="star-spin" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' }} aria-hidden>
        <defs>
          <path id={`ring-${id}`} d="M100 100 m-78 0 a78 78 0 1 1 156 0 a78 78 0 1 1 -156 0" />
        </defs>
        <text fill="currentColor" style={{ fontFamily: 'var(--font-mono)', fontSize: 15.5, letterSpacing: '0.08em' }}>
          <textPath href={`#ring-${id}`} textLength={490} lengthAdjust="spacing">{text}</textPath>
        </text>
      </svg>
      <svg viewBox="0 0 100 100" style={{ position: 'absolute', inset: '27%', width: '46%', height: '46%' }} aria-hidden>
        <defs>
          <linearGradient id={`chrome-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--color-silver-light)" />
            <stop offset="0.45" stopColor="var(--color-silver-dark)" />
            <stop offset="0.55" stopColor="var(--color-ink)" />
            <stop offset="1" stopColor="var(--color-silver)" />
          </linearGradient>
        </defs>
        <path d={STAR} fill={`url(#chrome-${id})`} stroke="currentColor" strokeWidth="1.2" />
      </svg>
    </div>
  )
}
