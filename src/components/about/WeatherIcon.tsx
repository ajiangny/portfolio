/** WeatherIcon.tsx — the sky as a gothic mark (weatherGlyphs.ts); hovering .clock-weather sets it moving. */
import { useId, type CSSProperties } from 'react'
import { COVER, GLYPHS, type Glyph } from './weatherGlyphs'

export default function WeatherIcon({ glyph }: { glyph: Glyph }) {
  const mask = useId()
  const parts = GLYPHS[glyph]
  return (
    <svg className="weather-icon" viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" aria-hidden="true">
      {parts.some((p) => p.behind) && (
        <mask id={mask} maskUnits="userSpaceOnUse" x="-2" y="-2" width="28" height="28">
          <rect x="-2" y="-2" width="28" height="28" fill="#fff" />
          <path d={COVER} fill="#000" stroke="#000" strokeWidth={2.2} />
        </mask>
      )}
      {parts.map((p, i) => (
        <g key={`${glyph}${i}`} mask={p.behind ? `url(#${mask})` : undefined}>
          <path d={p.d} fillRule={p.solid ? 'nonzero' : undefined} data-move={p.move} style={{ '--wait': `${p.wait ?? 0}s` } as CSSProperties} />
        </g>
      ))}
    </svg>
  )
}
