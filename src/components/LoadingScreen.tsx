/**
 * LoadingScreen.tsx — Entry Loading Veil
 *
 * The cover and its logo are plain markup in index.html, drawn by public/intro.js
 * on a thread of its own from before this script has even arrived. This lets it
 * finish once the site is ready, then fades the cover into the page, which
 * cannot be scrolled until it is gone (lockScroll). The fades run off the main
 * thread too.
 *
 * A new visitor is first asked about sound (EntryPrompt.tsx), under the logo.
 *
 * Reduced motion: a still logo and a shorter fade.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import EntryPrompt from './EntryPrompt'
import * as sfx from '../style/sfx'

declare global {
  interface Window { __intro?: { cover: HTMLElement; finish: () => Promise<void> } }
}

const FADE_MS = 600      // the cover fading into the page
const LOGO_FADE_MS = 300 // the logo goes first, so it never overlaps the title

const SCROLL_KEYS = new Set([' ', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', 'Tab'])

/** Hold the page still: no wheel, swipe or keys (Tab too: focus scrolls).
 *  Not Lenis's own stop(): this effect runs before Lenis exists, and the
 *  gallery starts it again when it mounts. Caught on the way down, so Lenis
 *  never hears of it. */
function lockScroll() {
  const block = (e: Event) => {
    if (e.cancelable) e.preventDefault()
    e.stopImmediatePropagation()
  }
  const key = (e: KeyboardEvent) => {
    if ((e.key === ' ' || e.key === 'Tab') && document.querySelector('.entry')) return // its buttons need them, and the page is inert
    if (SCROLL_KEYS.has(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) block(e)
  }
  const how = { capture: true, passive: false }
  window.addEventListener('wheel', block, how)
  window.addEventListener('touchmove', block, how)
  window.addEventListener('keydown', key, how)
  document.documentElement.classList.add('scroll-locked')
  return () => {
    window.removeEventListener('wheel', block, how)
    window.removeEventListener('touchmove', block, how)
    window.removeEventListener('keydown', key, how)
    document.documentElement.classList.remove('scroll-locked')
  }
}

/** `onOpen`: the logo is complete and the cover is about to fade. */
export default function LoadingScreen({ ready, onOpen }: { ready: boolean; onOpen: () => void }) {
  const [gone, setGone] = useState(!window.__intro?.cover.isConnected)
  const [asking, setAsking] = useState(false)

  useLayoutEffect(() => {
    if (!gone) return lockScroll()
  }, [gone])

  const lifting = useRef(false)
  const lift = useCallback(async () => {
    if (lifting.current) return // a late Spotify login, say, after Skip
    lifting.current = true
    const intro = window.__intro!
    onOpen()
    sfx.wipe() // silent unless this visitor has sound on
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const { cover } = intro
    const how = { fill: 'forwards' } as const
    cover.firstElementChild!.animate({ opacity: [1, 0] }, { ...how, duration: LOGO_FADE_MS, easing: 'ease-out' })
    await cover.animate({ opacity: [1, 0] }, { ...how, duration: still ? 300 : FADE_MS, delay: LOGO_FADE_MS * 0.7, easing: 'ease-in-out' }).finished
    setGone(true)
    cover.remove()
  }, [onOpen])

  useEffect(() => {
    const intro = window.__intro
    if (!ready || gone) return
    if (!intro) { onOpen(); return }
    let stopped = false
    void intro.finish().then(() => {
      if (stopped) return
      if (sfx.hasSoundChoice()) void lift()
      else setAsking(true)
    })
    return () => { stopped = true }
  }, [ready, gone, onOpen, lift])

  return asking && !gone ? createPortal(<EntryPrompt onEnter={lift} />, window.__intro!.cover) : null
}
