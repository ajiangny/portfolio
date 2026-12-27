/**
 * sections.ts — Single Source of Truth for Section Navigation
 *
 * Every place that navigates between sections (global SiteHeader,
 * Contact footer) reads from this table, so a section's theme colour
 * or landing offset only ever needs to change here.
 *
 * Fields:
 *   id             — DOM id of the section element (also the #hash target)
 *   label          — text shown in nav UIs
 *   themeRgb       — the section's background colour; used to tint the
 *                    transition veil and nav hover states
 *   scrollOffsetVh — extra scroll offset (in viewport-heights) past the
 *                    section top, so navigation lands on the section's
 *                    "settled" state:
 *                      about    +2.7vh → progress 0.45, where the
 *                                        tiles fill in (phones: HOLD, where
 *                                        they start to scroll)
 *                      projects +0     → normal-flow section; land on the
 *                                        heading with the first card below
 *                      contact  +0     → content fits one viewport exactly
 *                                        (an offset would clamp at max
 *                                        scroll and cut the heading)
 */

import { clickOrigin } from '../components/rippleVeil'
import { screenHeight } from '../style/screen'
import { HOLD } from '../components/projects/arrival'
import { PHONE } from '../hooks/useMediaQuery'
import { campNow } from '../components/contact/campNow'

export interface Section {
  id: string
  label: string
  themeRgb: [number, number, number]
  scrollOffsetVh: number
}

export const SECTIONS: Section[] = [
  { id: 'hero',     label: 'Home',     themeRgb: [238, 236, 231],   scrollOffsetVh: 0 },
  { id: 'about',    label: 'About',    themeRgb: [14, 14, 16],   scrollOffsetVh: 2.7 },
  // Named Work for visitors; the id stays, so old links to #projects still land.
  { id: 'projects', label: 'Work',     themeRgb: [238, 236, 231], scrollOffsetVh: 0 },
  { id: 'gallery',  label: 'Gallery',  themeRgb: [8, 8, 9],       scrollOffsetVh: 0 },
  { id: 'contact',  label: 'Contact',  themeRgb: [8, 8, 9], scrollOffsetVh: 0 },
]

/** Sections shown in the global SiteHeader nav (everything except Home itself). */
export const NAV_SECTIONS = SECTIONS.filter((s) => s.id !== 'hero')

export const getSection = (id: string) => SECTIONS.find((s) => s.id === id)

/** CSS color string for a section's theme, with an ink fallback. Contact's by day is its sky's paper. */
export function getSectionColor(id: string): string {
  const s = getSection(id)
  const { light, paper } = campNow().look
  if (id === 'contact' && light) return `rgb(${paper.map((v) => Math.round(v * 255)).join(', ')})`
  return s ? `rgb(${s.themeRgb.join(', ')})` : 'var(--color-ink)'
}

/** Shape of `navigate` from useTransitionContext(). */
export type NavigateFn = (
  target: string,
  options: { offset?: number },
  color: string,
  origin: { x: number; y: number }, // where the ripple starts, in client px
) => void

/**
 * Run the ripple page transition to a section, in its theme colour and with
 * its landing offset. The ripple starts at the click, or at the middle of the
 * control when it was pressed from the keyboard.
 */
export function goToSection(navigate: NavigateFn, id: string, e: MouseEvent) {
  const s = getSection(id)
  const offset = id === 'about' && window.matchMedia(PHONE).matches ? HOLD : s?.scrollOffsetVh
  const options = offset
    ? { offset: screenHeight() * offset }
    : {}
  navigate(`#${id}`, options, getSectionColor(id), clickOrigin(e))
}
