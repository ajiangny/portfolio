// dogFood.ts — something to eat: it turns up, drops, and a dog comes for it
//
// Plain functions, like dogGame.ts. dogDish.ts draws it.

import { go, homeOf, pet, rest, trick, type Dog, type Rng, type World } from './dogBrain.ts'

export const FOODS = ['biscuit', 'steak', 'watermelon', 'strawberry', 'fish'] as const
export type FoodName = (typeof FOODS)[number]
export const BITES = 4
const BITE_S = 0.75
const FORM_S = 0.55      // hangs there while its dots gather
const G = 1500
const SETTLE = 0.07

export interface Food {
  /** drop: on its way down. lying: on the floor. mouth: being eaten. */
  mode: 'none' | 'drop' | 'lying' | 'mouth'
  kind: number
  who: 0 | 1
  x: number
  /** Its middle. */
  y: number
  vy: number
  left: number
  bites: number
  /** The side the dog is on, which goes first. */
  from: -1 | 1
}

export const makeFood = (): Food => ({ mode: 'none', kind: 0, who: 0, x: 0, y: 0, vy: 0, left: 0, bites: 0, from: -1 })

/** In front of a dog that is waiting (attend in dogBrain.ts), never the same twice running. */
export function serve(f: Food, dogs: [Dog, Dog], w: World, who: 0 | 1, half: number, rng: Rng) {
  const d = dogs[who]
  const home = homeOf(d, w)
  const far = d.half + half * 1.6
  const fits = (s: number) => d.x + s * far > home.lo + half && d.x + s * far < home.hi - half
  if (!fits(d.face) && fits(-d.face)) d.face = d.face > 0 ? -1 : 1
  f.kind = (f.kind + 1 + Math.floor(rng() * (FOODS.length - 1))) % FOODS.length
  f.who = who
  f.x = Math.max(home.lo + half, Math.min(home.hi - half, d.x + d.face * far))
  f.y = home.floor - w.tall
  f.vy = 0
  f.left = FORM_S
  f.bites = 0
  f.mode = 'drop'
}

/** `mouth`: where each dog's is, ahead of its middle and off the ground. True once it has all been eaten. */
export function stepFood(f: Food, dogs: [Dog, Dog], w: World, half: number, mouth: { x: number; up: number }[], dt: number) {
  if (f.mode === 'none') return false
  const d = dogs[f.who]
  if (!d.busy) { f.mode = 'none'; return false } // called or carried away
  const floor = homeOf(d, w).floor - half
  if (f.mode === 'drop') {
    if ((f.left -= dt) > 0) return false
    f.vy += G * dt
    f.y += f.vy * dt
    if (f.y < floor) return false
    f.y = floor
    if (f.vy > 160) { f.vy *= -0.4; return false }
    f.mode = 'lying'
    const by = f.x - Math.sign(f.x - d.x || d.face) * d.half * 0.9
    if (Math.abs(by - d.x) > 2) go(d, 'walk', by)
    return false
  }
  if (f.mode === 'lying') {
    f.y = floor
    if (d.mode !== 'idle') return false
    if (Math.abs(f.x - d.x) > 1) d.face = f.x > d.x ? 1 : -1
    f.mode = 'mouth'
    f.from = d.face > 0 ? -1 : 1
    rest(d, 'eat', BITE_S * BITES + 0.35)
    return false
  }
  if (d.mode !== 'eat') { f.mode = 'none'; return false }
  const k = 1 - Math.exp(-dt / SETTLE)
  f.x += (d.x + d.face * mouth[f.who].x - f.x) * k
  f.y += (d.y - mouth[f.who].up - f.y) * k
  f.bites = Math.max(0, Math.floor((BITE_S * BITES - d.left) / BITE_S) + 1)
  if (f.bites < BITES) return false
  f.mode = 'none'
  d.busy = false
  rest(d, 'idle', 0.5)
  return true
}

/** So good it dances, or does its trick. */
export function thank(d: Dog, rng: Rng) {
  if (rng() < 0.4) trick(d)
  else pet(d)
}
