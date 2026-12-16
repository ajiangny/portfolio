/**
 * SoundIcon.tsx — the nav bar's animated speaker (SiteHeader's sound toggle)
 *
 *   • On: the two waves breathe in turn (CSS loop, .snd-wave in index.css).
 *   • Off: a soft cross fades and draws in where the waves were.
 *   • Click: the glyph dips and springs back, so the toggle feels pressed.
 * Reduced motion keeps the static glyph swap: no loop or dip.
 *
 * The parent button owns the click and the sound; it bumps `burst` on every
 * toggle so the press animation replays even when toggled twice quickly.
 */
import { motion, useReducedMotion } from 'framer-motion'

export default function SoundIcon({ on, burst }: { on: boolean; burst: number }) {
  const reduce = useReducedMotion()
  return (
    <motion.svg
      key={reduce ? undefined : burst}
      className="snd-icon"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      style={{ overflow: 'visible' }}
      initial={reduce || burst === 0 ? false : { scale: 0.82 }}
      animate={{ scale: 1 }}
      transition={{ type: 'spring', stiffness: 380, damping: 18 }}
    >
      <path className="snd-cone" d="M3.5 9.5h3.5l5-4v13l-5-4H3.5z" fill="currentColor" />
      {on ? (
        <g key="on">
          <path className="snd-wave snd-wave-1" d="M15.5 9.5c.8.7 1.2 1.6 1.2 2.5s-.4 1.8-1.2 2.5" />
          <path className="snd-wave snd-wave-2" d="M18.5 6.5c1.6 1.4 2.5 3.4 2.5 5.5s-.9 4.1-2.5 5.5" />
        </g>
      ) : (
        <g key="off">
          {['M16 9.5l5 5', 'M21 9.5l-5 5'].map((d, i) => (
            <motion.path
              key={d}
              d={d}
              initial={reduce ? false : { pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.3, ease: 'easeOut', delay: i * 0.08 }}
            />
          ))}
        </g>
      )}
    </motion.svg>
  )
}
