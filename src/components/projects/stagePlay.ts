// stagePlay.ts — how an opened project's pictures follow one another (Stage.tsx)
//
// auto: by itself · held: on the one that was chosen, clips looping · paused: still
export type Mode = 'auto' | 'held' | 'paused'

export const SHOW_S = 5 // how long a screenshot stays; a clip stays until it ends

export const wrap = (i: number, count: number) => ((i % count) + count) % count

/** Whether it moves on by itself at all right now. */
export const runs = (mode: Mode, waiting: boolean, count: number) => mode === 'auto' && !waiting && count > 1

/** Time a screenshot has been up, a moment later; `done` once it is the next one's turn. */
export function tick(shown: number, dt: number, running: boolean) {
  const now = running ? shown + dt : shown
  return { shown: now, done: running && now >= SHOW_S }
}

/** Pressing a thumbnail: another one is kept, the one that is up stops or goes on. */
export const pressed = (mode: Mode, same: boolean): Mode => (!same ? 'held' : mode === 'paused' ? 'auto' : 'paused')

/** Which way a drag across the picture asks to go: 1 next, -1 back, 0 neither. */
export function swiped(dx: number, dy: number, width: number) {
  if (Math.abs(dx) < Math.min(60, width * 0.15) || Math.abs(dx) < Math.abs(dy) * 1.4) return 0
  return dx < 0 ? 1 : -1
}
