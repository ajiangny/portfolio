// pulseSignal.ts — lets the page transition ripple the fluid background
//
// FluidGradient installs `fire` while it runs; TransitionProvider calls it so
// the wordmark and liquid bend just ahead of the transition's own ripple.
// x, y are client px; `seconds` is how long the ripple takes to cross. `now` is where each
// one is, for others that bend with it (contact/campScene.ts): x and y from the bottom left as
// shares of the screen, how far on it is 0..1, and its strength, 0 when there is none.
// `heard` are called each frame of a ripple, and once with false when the last is over.
export const pulseSignal: {
  fire: ((x: number, y: number, amp: number, seconds: number) => void) | null
  now: Float32Array
  heard: Set<(on: boolean) => void>
} = { fire: null, now: new Float32Array(12), heard: new Set() }
