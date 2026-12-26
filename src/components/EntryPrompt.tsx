/**
 * EntryPrompt.tsx — the loading screen's questions, for a new visitor
 *
 * Sound on or off, and if on, whether to log in to Spotify for full songs, which
 * can be skipped. The press on "On" is also what lets the browser play: the music
 * comes in under the second question. That one is left out where it has no use (no
 * Client ID on the server, or logged in already). Both answers are the ones Settings
 * and the player use, so neither asks again.
 *
 * Shown by LoadingScreen inside the cover, outside #root, which is inert meanwhile.
 */
import { useEffect, useRef, useState } from 'react'
import * as sfx from '../style/sfx'
import DitherReveal from './style/DitherReveal'
import { getClientId, isLinked, login } from './about/spotifyAuth'
import { rememberSpotifyChoice } from './about/spotifyChoice'

const REVEAL_S = 0.5
const CLIENT_WAIT_MS = 1500 // for the server to say whether there is a login

type Step = 'sound' | 'spotify' | 'connecting' | 'failed'

export default function EntryPrompt({ onEnter }: { onEnter: () => void }) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [step, setStep] = useState<Step>('sound')
  const [leaving, setLeaving] = useState(false)

  useEffect(() => { void getClientId() }, []) // known by the time it is needed

  useEffect(() => {
    const cover = document.getElementById('intro')
    const root = document.getElementById('root')
    if (!cover || !root) return
    cover.setAttribute('data-asking', '')
    cover.removeAttribute('role') // no longer "Loading"
    cover.removeAttribute('aria-label')
    root.inert = true
    return () => { root.inert = false; cover.removeAttribute('data-asking') }
  }, [])

  // Each question is read out, and Tab starts at its answers.
  useEffect(() => { ref.current?.focus({ preventScroll: true }) }, [step])

  const enter = () => {
    setLeaving(true)
    onEnter()
  }

  const soundOn = () => {
    sfx.setSound(true) // inside the press, or the browser won't play
    const late = new Promise<null>((r) => { setTimeout(() => r(null), CLIENT_WAIT_MS) })
    void Promise.race([getClientId(), late]).then((id) => { if (id && !isLinked()) setStep('spotify'); else enter() })
  }
  const soundOff = () => { sfx.setSound(false); enter() }

  const logIn = () => {
    sfx.confirm()
    setStep('connecting')
    void login().then((ok) => {
      if (ok) { rememberSpotifyChoice('login'); enter() } else setStep('failed')
    })
  }
  const skip = () => { sfx.confirm(); rememberSpotifyChoice('skip'); enter() }

  const views = {
    sound: {
      title: 'Sound on or off?',
      body: 'There is music, and small sounds as you move around. You can change this in Settings.',
      answers: [['On', soundOn], ['Off', soundOff]],
    },
    spotify: {
      title: 'Log in to Spotify?',
      body: 'Optional. With Spotify Premium, my playlist plays full songs instead of 30-second previews.',
      answers: [['Log in', logIn], ['Skip', skip]],
    },
    connecting: {
      title: 'Finish in the Spotify window',
      body: 'The site opens as soon as you’re logged in.',
      answers: [['Skip', skip]],
    },
    failed: {
      title: 'Login didn’t finish',
      body: 'The Spotify window was closed or blocked. Try again, or log in later from Settings.',
      answers: [['Try again', logIn], ['Skip', skip]],
    },
  } satisfies Record<Step, { title: string; body: string; answers: [string, () => void][] }>
  const view = views[step]

  return (
    <div
      ref={ref}
      className="entry"
      role="dialog"
      aria-modal="true"
      aria-labelledby="entry-title"
      aria-describedby="entry-body"
      tabIndex={-1}
      onKeyDown={(e) => { if (e.key === 'Escape') { if (step === 'sound') soundOff(); else skip() } }}
    >
      <DitherReveal key={step} on={!leaving} duration={REVEAL_S}>
        <h2 id="entry-title" className="font-display">{view.title}</h2>
        <p id="entry-body">{view.body}</p>
        <div className="entry-answers">
          {view.answers.map(([name, act]) => (
            <button key={name} type="button" disabled={leaving} data-sfx data-cursor-pill="fill" onClick={act}>{name}</button>
          ))}
        </div>
      </DitherReveal>
    </div>
  )
}
