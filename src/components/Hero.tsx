/**
 * Hero.tsx — Landing Section
 *
 * The first viewport. The site-wide fluid gradient (FluidGradient, App.tsx)
 * shows through — Hero is background-transparent. Content:
 *   • Andrew's logo, slowly spinning, in the open bone field.
 *   • The blackletter name stacked, "Andrew" over "Jiang" (HeroWordmark),
 *     bottom-left, in ink. It holds still; the background shader traces it
 *     and the cursor's flow ripples and red/cyan-fringes the letterforms
 *     (FluidGradient, [data-gl-text]).
 *   • As the Hero exits, the About section's white entry panel peeks into the
 *     bottom of the viewport from below — no animated panel in Hero.
 * Global navigation lives in SiteHeader (App.tsx), not here.
 */
import { useRef } from 'react'
import { motion, useScroll, useTransform } from 'framer-motion'
import InkReveal from './InkDissolve'
import HeroWordmark from './hero/HeroWordmark'

export default function Hero() {
  const heroRef = useRef(null)
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  })

  // Eyebrow exits: drift up + fade.
  const eyebrowY = useTransform(scrollYProgress, [0, 0.5], [0, -40])
  const eyebrowOpacity = useTransform(scrollYProgress, [0, 0.35], [1, 0])

  // Wordmark fades out late — stays white throughout, no colour transition.
  const wordmarkOpacity = useTransform(scrollYProgress, [0.84, 0.95], [1, 0])

  return (
    <section
      ref={heroRef}
      id="hero"
      className="relative overflow-hidden"
      style={{ minHeight: 'calc(100vh + 2px)', backgroundColor: 'transparent' }}
    >
      {/* Spinning logo in the open bone field above the wordmark. The SVG is
          white, so invert(1) turns it ink. Hover = the stamp sound
          (data-sfx, style/sfx.ts); the spin stops under reduced motion. */}
      <motion.div
        className="absolute pointer-events-none select-none"
        style={{ opacity: eyebrowOpacity, y: eyebrowY, zIndex: 2, right: 'clamp(20px, 7vw, 140px)', top: 'clamp(96px, 22vh, 260px)' }}
      >
        <InkReveal delay={0.25} duration={1.2} maxScale={30} maxBlur={8} className="text-ink">
          <span className="hero-eyebrow block" data-sfx="stamp" style={{ padding: 0 }}>
            <img
              src="/favicon/logo.svg"
              alt=""
              aria-hidden="true"
              draggable={false}
              className="star-spin block"
              style={{ width: 'clamp(72px, 8vw, 132px)', height: 'auto', filter: 'invert(1)' }}
            />
          </span>
        </InkReveal>
      </motion.div>

      {/* Blackletter name in ink, chromatically split (HeroWordmark). */}
      <motion.div
        className="absolute inset-x-0"
        style={{ bottom: '1.5vw', opacity: wordmarkOpacity, zIndex: 2, paddingInline: '2vw' }}
      >
        <div className="text-ink">
          {/* Stacked: Andrew over Jiang, left-aligned, sized so the pair
              fills about 70% of the screen height and never overflows. */}
          <HeroWordmark
            stacked
            elastic={false}
            align="xMinYMax meet"
            className="block select-none"
            style={{ width: 'min(100%, calc(70vh * 1440 / 833))' }}
          />
        </div>
      </motion.div>
    </section>
  )
}
