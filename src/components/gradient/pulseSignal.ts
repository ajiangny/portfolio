// pulseSignal.ts — lets the page transition ripple the fluid background
//
// FluidGradient installs `fire` while it runs; TransitionProvider calls it so
// the wordmark and liquid bend just ahead of the transition's own ripple.
// x, y are client px; `seconds` is how long the ripple takes to cross.
export const pulseSignal: {
  fire: ((x: number, y: number, amp: number, seconds: number) => void) | null
} = { fire: null }
