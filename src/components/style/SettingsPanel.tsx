/**
 * SettingsPanel.tsx — the game menu's Settings screen (sound)
 *
 * Opened from the "Settings" entry in StyleMenu. A frosted glass card on the
 * menu's left side; the selected row gets the same soft glass highlight as
 * the menu list, and everything answers to the keyboard like a game options
 * screen: ↑↓ pick a row, ←→ change it, Esc goes back to the list.
 *
 * Rows: Sound (on/off, same switch as the nav bar's speaker), Music (the
 * background track's volume, style/music.ts, and Spotify's when the Premium
 * player is on), Effects (UI sounds, style/sfx.ts) and Spotify (log in with
 * Premium for full songs on the Web Playback SDK, or log out back to the
 * previews). Both volumes are remembered. The Spotify row only shows when the
 * server has a Spotify Client ID.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import * as sfx from '../../style/sfx'
import { getMusicVolume, onMusicVolumeChange, setMusicVolume } from '../../style/music'
import { getClientId, isLinked, login, onLinkChange, unlink } from '../about/spotifyAuth'
import { rememberSpotifyChoice } from '../about/spotifyChoice'

const STEP = 0.1  // ←→ volume step
const EASE = [0.22, 1, 0.36, 1] as const

type Row = 'sound' | 'music' | 'effects' | 'spotify'
const LABEL: Record<Row, string> = { sound: 'Sound', music: 'Music', effects: 'Effects', spotify: 'Spotify' }

export default function SettingsPanel({ onBack }: { onBack: () => void }) {
  const [active, setActive] = useState(0)
  const [on, setOn] = useState(sfx.isSoundOn)
  const [music, setMusic] = useState(getMusicVolume)
  const [effects, setEffects] = useState(sfx.getVolume)
  const [hasSpotify, setHasSpotify] = useState(false)
  const [linked, setLinked] = useState(isLinked)
  const [connecting, setConnecting] = useState(false)
  useEffect(() => { void getClientId().then((id) => setHasSpotify(!!id)) }, [])
  useEffect(() => onLinkChange(setLinked), [])
  const ROWS = useMemo<Row[]>(() => (hasSpotify ? ['sound', 'music', 'effects', 'spotify'] : ['sound', 'music', 'effects']), [hasSpotify])
  useEffect(() => sfx.onSoundChange(setOn), [])
  useEffect(() => onMusicVolumeChange(setMusic), [])
  useEffect(() => sfx.onVolumeChange(setEffects), [])

  const rowCount = ROWS.length
  const select = useCallback((i: number) => {
    const next = (i + rowCount) % rowCount
    if (next === active) return
    setActive(next)
    sfx.tick(next)
  }, [active, rowCount])

  // Premium on: the login popup (must open inside this click/keypress).
  // Premium off: log out, back to the previews.
  const toggleSpotify = useCallback(() => {
    if (isLinked()) { sfx.close(); unlink(); return }
    if (connecting) return
    sfx.confirm()
    setConnecting(true)
    void login().then((ok) => {
      setConnecting(false)
      if (ok) rememberSpotifyChoice('login')
    })
  }, [connecting])

  const nudge = useCallback((row: Row, dir: 1 | -1) => {
    if (row === 'sound') { sfx.setSound(!sfx.isSoundOn()); return }
    if (row === 'spotify') { toggleSpotify(); return }
    if (row === 'music') setMusicVolume(getMusicVolume() + dir * STEP)
    else { sfx.setVolume(sfx.getVolume() + dir * STEP); sfx.tick(Math.round(sfx.getVolume() * 7)) }
  }, [toggleSpotify])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input[type="range"]') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return
      if (e.key === 'Escape' || e.key === 'Backspace') { e.preventDefault(); onBack() }
      else if (e.key === 'ArrowDown') { e.preventDefault(); select(active + 1) }
      else if (e.key === 'ArrowUp') { e.preventDefault(); select(active - 1) }
      else if (e.key === 'ArrowRight') { e.preventDefault(); if (ROWS[active] !== 'spotify') nudge(ROWS[active], 1) }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); if (ROWS[active] !== 'spotify') nudge(ROWS[active], -1) }
      else if (e.key === 'Enter' && (ROWS[active] === 'sound' || ROWS[active] === 'spotify')) { e.preventDefault(); nudge(ROWS[active], 1) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, onBack, select, nudge, ROWS])

  // An On/Off style toggle: a solid white pill when lit, frosted when not.
  const chip = (lit: boolean, text: string, onClick: () => void, labelledBy: string) => (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={lit}
      aria-labelledby={labelledBy}
      className="glass-pill"
      style={{ position: 'relative', zIndex: 1, flex: '0 0 auto', whiteSpace: 'nowrap' }}
    >
      {text}
    </button>
  )

  const value = (row: Row) => row === 'music' ? music : effects

  return (
    <motion.div
      className="glass-strong"
      initial={{ y: 24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.5, ease: EASE }}
      style={{
        position: 'absolute',
        left: '8vw',
        top: '50%',
        translate: '0 -50%',
        width: 'min(620px, 84vw)',
        padding: 'clamp(1.25rem, 3vw, 2.25rem)',
        borderRadius: 'var(--panel-radius)',
        display: 'flex',
        flexDirection: 'column',
        gap: 'clamp(0.4rem, 1.2vh, 0.8rem)',
      }}
    >
      <div
        className="font-display"
        style={{ color: 'var(--color-cream)', fontSize: 'clamp(2rem, 4.6vw, 3.8rem)', lineHeight: 1, marginBottom: '0.8rem' }}
      >
        SETTINGS
      </div>

      {ROWS.map((row, i) => {
        const isActive = i === active
        return (
          <motion.div
            key={row}
            initial={{ y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.5, ease: EASE, delay: 0.06 + i * 0.05 }}
            onMouseEnter={() => select(i)}
            onFocusCapture={() => select(i)}
            style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'clamp(0.75rem, 2vw, 1.5rem)', padding: '0.8rem 1rem', minHeight: 56 }}
          >
            {isActive && (
              <motion.span
                layoutId="settings-highlight"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                aria-hidden
                style={{
                  position: 'absolute',
                  inset: 0,
                  zIndex: 0,
                  borderRadius: 'var(--panel-radius)',
                  background: 'rgb(var(--bone-rgb) / 0.10)',
                  border: '1px solid rgb(var(--bone-rgb) / 0.22)',
                }}
              />
            )}
            <span
              id={`settings-${row}`}
              className="font-mono lowercase"
              style={{ position: 'relative', zIndex: 1, color: 'var(--color-cream)', opacity: isActive ? 1 : 0.7, fontSize: 'var(--text-label)', letterSpacing: '0.2em', transition: 'opacity 0.3s ease' }}
            >
              {LABEL[row]}
            </span>

            {row === 'sound' ? (
              chip(on, on ? 'On' : 'Off', () => nudge('sound', 1), 'settings-sound')
            ) : row === 'spotify' ? (
              <span style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', gap: 14, flexDirection: 'row-reverse' }}>
                {chip(linked, connecting ? 'Logging in…' : linked ? 'Premium' : 'Previews', toggleSpotify, 'settings-spotify')}
                <span className="font-mono" style={{ color: 'rgb(var(--bone-rgb) / 0.7)', fontSize: 'var(--text-meta)', lineHeight: 1.4, maxWidth: '18em', textAlign: 'right' }}>
                  {connecting
                    ? 'Finish in the Spotify window'
                    : linked
                      ? 'Full songs, volume on Music. Press to log out.'
                      : 'Log in with Premium for full songs and volume.'}
                </span>
              </span>
            ) : (
              <span style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', gap: 14, opacity: on ? 1 : 0.5, transition: 'opacity 0.3s ease' }}>
                <input
                  type="range"
                  className="riot-range riot-range-lg"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(value(row) * 100)}
                  onChange={(e) => {
                    const v = Number(e.target.value) / 100
                    if (row === 'music') setMusicVolume(v)
                    else sfx.setVolume(v)
                  }}
                  onPointerUp={() => { if (row === 'effects') sfx.tick(Math.round(sfx.getVolume() * 7)) }}
                  aria-labelledby={`settings-${row}`}
                  aria-valuetext={`${Math.round(value(row) * 100)}%`}
                  style={{ '--fill': `${value(row) * 100}%` } as React.CSSProperties}
                />
                <span className="font-mono" style={{ color: 'rgb(var(--bone-rgb) / 0.8)', fontSize: 'var(--text-label)', width: '3ch', textAlign: 'right' }}>
                  {Math.round(value(row) * 100)}
                </span>
              </span>
            )}
          </motion.div>
        )
      })}

      <button
        type="button"
        onClick={onBack}
        className="glass-pill"
        style={{ alignSelf: 'flex-start', marginTop: '0.8rem' }}
      >
        ← Back
      </button>
    </motion.div>
  )
}
