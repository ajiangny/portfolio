/**
 * Contact.tsx — the end of the site: a camp under New York's sky, and how to get in touch
 *
 * The words stand in the open sky over the camp (contact/campScene.ts), with
 * Chanel and Coco about the fire. Pressing the fire makes
 * it flare. Like the Gallery it is pinned from one screen before its own box arrives,
 * and forms over it: its prints fall in dots and become the camp (contact/CampFall.tsx,
 * timings in contact/arrival.ts).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import DitherReveal from './style/DitherReveal'
import Dogs, { type Cue, type Shade } from './about/Dogs'
import ProximityGlow from './about/ProximityGlow'
import CampCanvas, { type CampHandle } from './contact/CampCanvas'
import CampFall from './contact/CampFall'
import { campFormed, contactAt, wordsFormed } from './contact/arrival'
import { campOf, groundOf } from './contact/campLayout'
import { campNow, useCampNow } from './contact/campNow'
import { newYorkAt } from './about/newYork'
import RippleText from './style/RippleText'
import { DOT } from './style/dither'
import { ditherTo } from './style/ditherMask'
import useMediaQuery, { DRAWN_TYPE, PHONE } from '../hooks/useMediaQuery'
import { useTransitionContext } from '../context/TransitionContext'
import { RESUME_URL, SOCIALS } from '../data/aboutData'

const CONTACT_EMAIL = 'andrewjiang74@gmail.com'
const LINKS = [...SOCIALS, { label: 'Resume', href: RESUME_URL }]
const THERE = 0.97      // from here on it can be used, and the dogs come
const COPIED_MS = 2200
const DOG_FLOOR = 8     // px their feet are above the lower edge of their frame (dogBrain.ts)

const formed = () => true

function Copy() {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const id = setTimeout(() => setCopied(false), COPIED_MS)
    return () => clearTimeout(id)
  }, [copied])
  const copy = async () => {
    try { await navigator.clipboard.writeText(CONTACT_EMAIL); setCopied(true) } catch { /* the address is there to select */ }
  }
  return (
    <button type="button" data-sfx data-cursor-pill="word" aria-label="Copy the email address" className="grid justify-items-start" onClick={copy}>
      {[!copied, copied].map((on, i) => (
        <DitherReveal key={i} on={on} duration={0.4} className="col-start-1 row-start-1"><RippleText>{i ? 'Copied' : 'Copy'}</RippleText></DitherReveal>
      ))}
      <span role="status" className="sr-only">{copied ? 'Email address copied' : ''}</span>
    </button>
  )
}

export default function Contact() {
  const section = useRef<HTMLElement | null>(null)
  const screen = useRef<HTMLDivElement | null>(null)
  const words = useRef<HTMLDivElement | null>(null)
  const dogLayer = useRef<HTMLDivElement | null>(null)
  const fire = useRef<HTMLButtonElement | null>(null)
  const camp = useRef<CampHandle | null>(null)
  const phone = useMediaQuery(PHONE)
  const drawn = useMediaQuery(DRAWN_TYPE) // the heading, by the background: elsewhere its own letters bend
  const still = !!useReducedMotion()
  const { phase } = useTransitionContext()
  const ground = useRef<HTMLDivElement | null>(null)
  const at = useRef(0)
  const { look, at: now } = useCampNow()
  const ny = newYorkAt(now)

  useEffect(() => {
    const el = screen.current!
    const parts = [...words.current!.children] as HTMLElement[]
    const update = () => {
      const k = Math.max(0, Math.min(1, contactAt(section.current!.getBoundingClientRect())))
      at.current = k
      el.toggleAttribute('data-there', k > THERE)
      el.inert = k < THERE
      el.style.visibility = k > 0 ? 'visible' : 'hidden'
      // A still picture of the camp doesn't form, it fades.
      const scene = el.querySelector<HTMLElement>('.camp, picture')!
      if (ground.current) ground.current.style.opacity = `${campFormed(k, 0) * campNow().look.day}`
      scene.style.opacity = still || scene.tagName === 'PICTURE' ? `${campFormed(k, 0)}` : ''
      parts.forEach((part, i) => {
        const v = wordsFormed(k, Math.min(i, 2))
        ditherTo(part, v, still)
        part.dataset.form = v.toFixed(3) // the heading's, for the background shader
      })
    }
    const place = () => {
      const view = { w: document.documentElement.clientWidth, h: el.clientHeight }
      const { fire: f } = campOf(view)
      dogLayer.current!.style.height = `${groundOf(view) + DOT * 4 + DOG_FLOOR}px`
      Object.assign(fire.current!.style, { left: `${f.x * DOT}px`, top: `${f.y * DOT}px`, width: `${f.w * DOT}px`, height: `${f.h * DOT}px` })
      update()
    }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(el)
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => { ro.disconnect(); window.removeEventListener('scroll', update); window.removeEventListener('resize', update) }
  }, [still, look])

  const dogFrames = useCallback(() => (dogLayer.current ? [dogLayer.current] : []), [])
  const firelight = useCallback(() => camp.current?.fire() ?? null, [])
  const shade = useCallback((dogs: Shade[]) => camp.current?.shade(dogs), [])
  const dogCue = useCallback((): Cue => (at.current <= 0 ? 'hide' : at.current < 0.9 ? 'out' : at.current > THERE && phase === 'idle' ? 'in' : 'wait'), [phase])

  return (
    <section id="contact" ref={section} aria-labelledby="contact-title" className="contact">
      <div className="contact-pin">
        <div ref={screen} className="contact-screen" data-light={look.light || undefined} style={{ visibility: 'hidden' }}>
          {/* Reduced motion keeps the background as it is, so until night the ground is a panel. */}
          {still && look.day > 0 && <div ref={ground} aria-hidden="true" className="contact-ground" style={{ background: `rgb(${look.paper.map((v) => Math.round(v * 255)).join(' ')})` }} />}
          <CampCanvas ref={camp} section={section} words={words} />
          <div ref={words} className="contact-words">
            <h2 id="contact-title" data-gl-type className="font-display">{drawn ? 'Contact' : <RippleText key="own">Contact</RippleText>}</h2>
            <p className="contact-mail">
              <a href={`mailto:${CONTACT_EMAIL}`} data-sfx data-cursor-pill="word"><RippleText glow>{CONTACT_EMAIL}</RippleText></a>
              <Copy />
            </p>
            <p className="contact-links">
              {LINKS.map((l) => <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" data-sfx data-cursor-pill="word"><RippleText>{l.label}</RippleText></a>)}
            </p>
            <p className="contact-now">
              <RippleText glow>{`${ny.hour}:${ny.minute} ${ny.half} in New York`}</RippleText>
            </p>
          </div>
          <div ref={dogLayer} className="camp-dogs" data-now={!look.light ? 'stars' : undefined}>
            {/* An extra, for the mouse and fingers. */}
            <button ref={fire} type="button" tabIndex={-1} aria-hidden="true" data-sfx data-warm className="camp-fire" onClick={() => camp.current?.flare()} />
            <Dogs frames={dogFrames} cue={dogCue} scale={phone ? 1.25 : 2} layerRef={dogLayer} fire={firelight} onShade={shade} />
          </div>
          <ProximityGlow within={screen} ready={formed} ink={look.light} />
        </div>
      </div>
      {!still && <CampFall section={section} camp={camp} phone={phone} />}
    </section>
  )
}
