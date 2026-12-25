/**
 * Contact.tsx — Contact Section
 *
 * Minimal close to the site: one row (mail / socials, each on a
 * single line — stacked on mobile) sitting just above the Hero wordmark,
 * reused full-bleed at the bottom with its same elastic per-letter repulsion
 * and ink-dissolve entrance, just its quiet echo here. Chanel and Coco form
 * and roam the floor in front of it. Background-transparent — the site-wide fluid gradient shows
 * through.
 */
import { useCallback, useRef } from 'react'
import { useInView } from 'framer-motion'
import InkReveal from './InkDissolve'
import HeroWordmark from './hero/HeroWordmark'
import { LINE } from './hero/wordmarkGlyphs'
import Dogs, { type Cue } from './about/Dogs'
import useMediaQuery from '../hooks/useMediaQuery'
import { useTransitionContext } from '../context/TransitionContext'
import { SOCIALS } from '../data/aboutData'

const CONTACT_EMAIL = 'andrewjiang74@gmail.com'

export default function Contact() {
  const isMobile = useMediaQuery('(max-width: 767px)')
  const { phase } = useTransitionContext()
  const dogLayerRef = useRef<HTMLDivElement | null>(null)
  const seen = useInView(dogLayerRef, { once: true, amount: 0.4 })
  const dogFrames = useCallback(() => (dogLayerRef.current ? [dogLayerRef.current] : []), [])
  const dogCue = useCallback((): Cue => (seen && phase === 'idle' ? 'in' : 'wait'), [seen, phase])

  return (
    <div
      id="contact"
      className="relative overflow-hidden flex min-h-screen flex-col"
      style={{ backgroundColor: 'transparent' }}
    >
      {/* ── Bottom stack — mail / socials row, then signature wordmark ── */}
      <div className="relative mt-auto" style={{ zIndex: 2 }}>
        <div className="flex flex-col items-center gap-2 lg:flex-row lg:items-start lg:justify-between lg:gap-6 pb-6 md:pb-8 px-6 text-center lg:text-left">
          <InkReveal margin="0px" delay={0.05} duration={1.2} maxScale={30} maxBlur={8} className="font-sans text-ink/70 text-label lg:whitespace-nowrap">
            Mail to{' '}
            <a href={`mailto:${CONTACT_EMAIL}`} className="text-ink underline underline-offset-2 hover:text-ink/60 ca-hover transition-colors">
              {CONTACT_EMAIL}
            </a>
            {' '}for collaboration
          </InkReveal>

          <InkReveal margin="0px" delay={0.1} duration={1.2} maxScale={30} maxBlur={8} className="font-sans text-ink/70 text-label lg:whitespace-nowrap lg:text-right">
            Connect on{' '}
            {SOCIALS.map((s, i) => (
              <span key={s.label}>
                <a href={s.href} target="_blank" rel="noreferrer" className="text-ink underline underline-offset-2 hover:text-ink/60 ca-hover transition-colors">
                  {s.label}
                </a>
                {i < SOCIALS.length - 2 ? ', ' : i === SOCIALS.length - 2 ? ', or ' : ''}
              </span>
            ))}
          </InkReveal>
        </div>

        {/* Wordmark — same component as Hero, full interactivity kept. Height is
            independent of the SVG's own thin aspect ratio (esp. on mobile) so
            the dogs' floor lines up with the letter baseline instead of them
            floating above/clipping out of a too-short box. */}
        <div className="relative w-full" style={{ height: `max(140px, calc(96vw * ${LINE.h} / ${LINE.w} + 3vw))` }}>
          <div className="absolute inset-x-0 bottom-0 text-ink" style={{ paddingInline: '2vw', paddingBottom: '1vw' }}>
            <HeroWordmark className="block w-full select-none" />
          </div>
          <div ref={dogLayerRef} className="dog-layer text-ink" style={{ zIndex: 1 }}>
            <Dogs frames={dogFrames} cue={dogCue} scale={isMobile ? 1.25 : 2} layerRef={dogLayerRef} />
          </div>
        </div>
      </div>
    </div>
  )
}
