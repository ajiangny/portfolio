/**
 * SocialTile.tsx — resume and socials, four alike in a row
 *
 * The name of the one pointed at dissolves in underneath; where there is no
 * hover (phones) every icon carries its name instead.
 */
import { useState } from 'react'
import LogoIcon from './LogoIcon'
import DitherName from './DitherName'
import { RESUME_URL, SOCIALS, type Social } from '../../data/aboutData'

const LINKS: Social[] = [{ label: 'Resume', href: RESUME_URL, icon: 'resume' }, ...SOCIALS]

export default function SocialTile({ shown }: { shown: boolean }) {
  const [over, setOver] = useState<number | null>(null)
  return (
    <div className="ab-tile ab-tile-hover social">
      <div className="social-row" onPointerLeave={() => setOver(null)}>
        {LINKS.map((l, i) => (
          <a
            key={l.label}
            href={l.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={l.label}
            data-sfx
            data-cursor-pill="outline"
            onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOver(i) }}
            onFocus={(e) => { if (e.target.matches(':focus-visible')) setOver(i) }}
            onBlur={() => setOver(null)}
          >
            <span className="tech-cell"><LogoIcon id={shown ? l.icon : null} lit={over === i} /></span>
            <span className="social-name" aria-hidden="true">{l.label}</span>
          </a>
        ))}
      </div>
      <DitherName text={!shown ? '' : over === null ? 'Resume and socials' : LINKS[over].label} />
    </div>
  )
}
