/**
 * App.tsx — Root Application Component
 *
 * Composes the full single-page portfolio by stacking five
 * scroll-driven sections: Hero → About → Projects → Gallery → Contact.
 *
 * Wraps everything in:
 *   • LenisContext  — smooth-scroll instance shared across sections
 *   • TransitionProvider — blur/ink-dissolve page-transition state
 *   • LoadingContext — signals the loading screen when the gradient is warm
 *
 * Below-fold sections are heavy to mount (580vh About, Gallery pieces, API
 * calls), so they come one at a time behind the loading screen, after the
 * WebGL prewarm. It lifts once they are all in and frames run on time again.
 */
import { useState, useEffect, useCallback, startTransition } from 'react'
import { MotionConfig } from 'framer-motion'
import useLenis from './hooks/useLenis'
import { LenisContext } from './context/LenisContext'
import { LoadingContext } from './context/LoadingContext'
import { TransitionProvider } from './context/TransitionProvider'
import PageTransition from './components/PageTransition'
import LoadingScreen from './components/LoadingScreen'
import Hero from './components/Hero'
import About from './components/About'
import Projects from './components/Projects'
import Gallery from './components/Gallery'
import Contact from './components/Contact'
import FluidGradient from './components/gradient/FluidGradient'
import { openIntro } from './components/gradient/introSignal'
import SiteHeader from './components/SiteHeader'
import Cursor from './components/Cursor'
import { installHoverSfx } from './style/sfx'
import { installMusic } from './style/music'

const SECTIONS_BELOW = [About, Projects, Gallery, Contact]
const FONTS_LIMIT_MS = 3000 // a font host this slow is not waited for
const CALM_MS = 28       // a frame this short: the page has caught up
const CALM_LIMIT_MS = 1200 // …or it is let in regardless

function App() {
  const lenisRef = useLenis()

  // ---- Loading gate: fonts + WebGL prewarm must both complete ----
  const [fontsReady, setFontsReady] = useState(false)
  const [gradientReady, setGradientReady] = useState(false)

  useEffect(() => {
    // The stylesheet loads without holding the page up (index.html); its fonts come after it.
    const sheet = document.querySelector<HTMLLinkElement>('link[data-fonts]')
    const done = () => { void document.fonts.ready.then(() => setFontsReady(true)) }
    if (!sheet || sheet.media === 'all') { done(); return }
    sheet.addEventListener('load', done)
    sheet.addEventListener('error', done)
    const late = setTimeout(() => setFontsReady(true), FONTS_LIMIT_MS)
    return () => { clearTimeout(late); sheet.removeEventListener('load', done); sheet.removeEventListener('error', done) }
  }, [])

  // Hover ticks for every opted-in surface (About tiles, project cards,
  // gallery prints, Hero title), gated by the sound toggle inside sfx.
  useEffect(() => installHoverSfx(), [])
  // Background music follows the sound switch (style/music.ts).
  useEffect(() => installMusic(), [])

  const onGradientReady = useCallback(() => setGradientReady(true), [])
  const siteReady = fontsReady && gradientReady

  // ---- The sections below, one per breath ----
  const [mounted, setMounted] = useState(0)
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    if (!siteReady) return
    if (mounted < SECTIONS_BELOW.length) {
      const id = setTimeout(() => startTransition(() => setMounted(mounted + 1)), 30)
      return () => clearTimeout(id)
    }
    let raf = 0
    let calm = 0
    let last = performance.now()
    const began = last
    const watch = () => {
      const now = performance.now()
      calm = now - last < CALM_MS ? calm + 1 : 0
      last = now
      if (calm > 4 || now - began > CALM_LIMIT_MS) setSettled(true)
      else raf = requestAnimationFrame(watch)
    }
    raf = requestAnimationFrame(watch)
    return () => cancelAnimationFrame(raf)
  }, [siteReady, mounted])

  return (
    <LenisContext.Provider value={lenisRef}>
      {/* reducedMotion="user" lets Framer Motion honour OS-level
          prefers-reduced-motion for its spring/transform animations */}
      <MotionConfig reducedMotion="user">
      <TransitionProvider>
        <LoadingContext.Provider value={{ onReady: onGradientReady }}>
          <div className="text-ink min-h-screen overflow-x-clip">
            <FluidGradient />
            <Cursor />
            <SiteHeader />
            <PageTransition />
            <LoadingScreen ready={settled} onOpen={openIntro} />
            <main>
              <Hero />
              {SECTIONS_BELOW.slice(0, mounted).map((Section, i) => <Section key={i} />)}
            </main>
          </div>
        </LoadingContext.Provider>
      </TransitionProvider>
      </MotionConfig>
    </LenisContext.Provider>
  )
}

export default App

