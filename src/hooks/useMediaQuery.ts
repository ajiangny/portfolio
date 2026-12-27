/**
 * useMediaQuery.ts — Reactive Media Query Hook
 *
 * Returns true when the given media query matches, and re-renders
 * on viewport changes. Used to branch scroll choreography and grid
 * layouts between mobile and desktop.
 */
import { useCallback, useSyncExternalStore } from 'react'

/** Phones, on their side too: the layout to swipe through. */
export const PHONE = '(max-width: 767px), (max-height: 500px)'
/** A phone held upright: About is one column. */
export const UPRIGHT = '(max-width: 767px) and (min-height: 501px)'
/** Where the background shader draws the headings ([data-gl-type]), as their CSS in index.css. */
export const DRAWN_TYPE = '(hover: hover) and (min-width: 768px)'

export default function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      const mql = window.matchMedia(query)
      mql.addEventListener('change', onStoreChange)
      return () => mql.removeEventListener('change', onStoreChange)
    },
    [query]
  )

  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false
  )
}
