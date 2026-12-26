// inSight.ts — can an element be seen? Once past, About stays pinned behind Projects, hidden
// (About.tsx), where an IntersectionObserver still counts it as on screen.
export function inSight(el: Element | null) {
  if (!el) return false
  const r = el.getBoundingClientRect()
  return r.bottom > 0 && r.top < window.innerHeight && el.checkVisibility?.({ visibilityProperty: true }) !== false // older Safari hasn't got it
}
