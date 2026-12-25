/**
 * SettingsPanel.tsx — the nav's Settings rows (SiteHeader)
 *
 * Sound switches everything on or off. Under it, one volume for all music (the
 * site's own and the Spotify player, whose slider is the same one) and one for
 * the effects; both are remembered. Full songs logs in with Spotify Premium, or out
 * back to the previews; it only shows when the server has a Spotify Client ID.
 * Just the rows: SiteHeader supplies the panel round them.
 */
import { useEffect, useState, type CSSProperties } from 'react'
import * as sfx from '../../style/sfx'
import { musicVolume } from '../../style/music'
import { getClientId, isLinked, login, onLinkChange, unlink } from '../about/spotifyAuth'
import { rememberSpotifyChoice } from '../about/spotifyChoice'

export default function SettingsPanel() {
  const [on, setOn] = useState(sfx.isSoundOn)
  const [music, setMusic] = useState(musicVolume.get)
  const [effects, setEffects] = useState(sfx.getVolume)
  const [hasSpotify, setHasSpotify] = useState(false)
  const [linked, setLinked] = useState(isLinked)
  const [connecting, setConnecting] = useState(false)
  useEffect(() => { void getClientId().then((id) => setHasSpotify(!!id)) }, [])
  useEffect(() => onLinkChange(setLinked), [])
  useEffect(() => sfx.onSoundChange(setOn), [])
  useEffect(() => musicVolume.subscribe(setMusic), [])
  useEffect(() => sfx.onVolumeChange(setEffects), [])

  // Turning sound off plays the falling slash first, as the last sound you
  // hear (turning it on already confirms inside setSound).
  const toggleSound = () => {
    if (on) sfx.close()
    sfx.setSound(!on)
  }

  // Premium on: the login popup (must open inside this click).
  // Premium off: log out, back to the previews.
  const toggleSpotify = () => {
    if (linked) { sfx.close(); unlink(); return }
    if (connecting) return
    sfx.confirm()
    setConnecting(true)
    void login().then((ok) => {
      setConnecting(false)
      if (ok) rememberSpotifyChoice('login')
    })
  }

  const slider = (id: string, label: string, value: number, set: (v: number) => void, onRelease?: () => void) => {
    const pct = Math.round(value * 100)
    return (
      <div className="settings-row" data-off={on ? undefined : ''}>
        <label htmlFor={id}>{label}</label>
        <span className="settings-control">
          <input
            id={id}
            type="range"
            className="riot-range"
            min={0}
            max={100}
            value={pct}
            onChange={(e) => set(Number(e.target.value) / 100)}
            onPointerUp={onRelease}
            aria-valuetext={`${pct}%`}
            style={{ '--fill': `${pct}%` } as CSSProperties}
          />
          <span className="settings-value">{pct}</span>
        </span>
      </div>
    )
  }

  return (
    <div className="settings-rows">
      <div className="settings-row">
        <span id="settings-sound">Sound</span>
        <button type="button" className="glass-pill" aria-pressed={on} aria-labelledby="settings-sound" onClick={toggleSound}>
          {on ? 'On' : 'Off'}
        </button>
      </div>
      {slider('settings-music', 'Music', music, musicVolume.set)}
      {slider('settings-effects', 'Effects', effects, sfx.setVolume, () => sfx.tick(Math.round(sfx.getVolume() * 7)))}
      {hasSpotify && (
        <>
          <div className="settings-row">
            <span id="settings-spotify">Full songs</span>
            <button type="button" className="glass-pill" aria-labelledby="settings-spotify settings-spotify-do" id="settings-spotify-do" aria-describedby="settings-spotify-note" onClick={toggleSpotify}>
              {connecting ? 'Logging in…' : linked ? 'Log out' : 'Log in'}
            </button>
          </div>
          <p id="settings-spotify-note" className="settings-note">
            {connecting
              ? 'Finish in the Spotify window.'
              : linked
                ? 'Playing in full with your Spotify Premium.'
                : 'Spotify Premium plays songs in full, not just 30 seconds.'}
          </p>
        </>
      )}
    </div>
  )
}
