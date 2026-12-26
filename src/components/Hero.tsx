/**
 * Hero.tsx — Landing Section
 *
 * The first viewport. The site-wide fluid gradient (FluidGradient, App.tsx)
 * shows through — Hero is background-transparent. Content:
 *   • The blackletter (Gutenberg Textura) name in ink, spanning the width
 *     (HeroWordmark): "Jiang" steps right under "Andrew"; on phones the two
 *     stack left. It holds still; the background shader traces it
 *     and the cursor's flow ripples and parts the letterforms into a spectrum
 *     (FluidGradient, [data-gl-text]).
 *   • As the Hero exits, the About section's white entry panel peeks into the
 *     bottom of the viewport from below — no animated panel in Hero.
 * Global navigation lives in SiteHeader (App.tsx), not here.
 */
import { useRef } from 'react'
import { motion, useScroll, useTransform } from 'framer-motion'
import useMediaQuery from '../hooks/useMediaQuery'
import HeroWordmark from './hero/HeroWordmark'
import { STACKED, STAGGERED } from './hero/wordmarkGlyphs'

export default function Hero() {
  const heroRef = useRef(null)
  // Wide screens step the surname right to fill the width; portrait ones
  // stack it, which keeps the letters larger.
  const isNarrow = useMediaQuery('(max-width: 767px), (max-aspect-ratio: 1/1)')
  const box = isNarrow ? STACKED : STAGGERED
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  })

  // Wordmark fades out late — stays white throughout, no colour transition.
  const wordmarkOpacity = useTransform(scrollYProgress, [0.84, 0.95], [1, 0])

  return (
    <section
      ref={heroRef}
      id="hero"
      className="relative overflow-hidden"
      style={{ minHeight: 'calc(100vh + 2px)', backgroundColor: 'transparent' }}
    >
      {/* Blackletter name in ink, chromatically split (HeroWordmark). */}
      <motion.div
        className="absolute inset-x-0"
        // Above the browser's lower bar, which 100vh runs under on phones
        style={{ bottom: 'calc(100vh - 100svh + 1.5vw)', opacity: wordmarkOpacity, zIndex: 2, paddingInline: '2vw' }}
      >
        <div className="text-ink">
          {/* Full width unless that would run taller than 82% of the screen. */}
          <HeroWordmark
            layout={isNarrow ? 'stacked' : 'staggered'}
            elastic={false}
            align="xMinYMax meet"
            className="block select-none"
            style={{ width: `min(100%, calc(82vh * ${box.w} / ${box.h}))` }}
          />
        </div>
      </motion.div>
    </section>
  )
}
