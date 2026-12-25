// test/dogGame.test.mjs — run: node --test test/dogGame.test.mjs (Node 22.18+)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as B from '../src/components/about/dogBrain.ts'
import * as G from '../src/components/about/dogGame.ts'

const TALL = 124
const box = (id, x0, top, w, h) => ({ id, x0, x1: x0 + w, top, bottom: top + h })
const BOXES = [
  box('bonsai', 40, 104, 614, 549), box('photo', 670, 104, 318, 473), box('clock', 1004, 104, 396, 290),
  box('tech', 1004, 410, 396, 326), box('about', 40, 669, 443, 199), box('status', 670, 593, 318, 60),
  box('spotify', 499, 669, 490, 199), box('social', 1004, 752, 396, 116),
]
const world = (more = {}) => ({
  view: [0, 900], tall: TALL, music: false, quiet: false, eye: null,
  frames: BOXES.map((b) => B.makeFrame(b, [], TALL)), ...more,
})
const rngOf = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
function scene(w = world(), seed = 7) {
  const rng = rngOf(seed)
  const dogs = [B.makeDog(36, 68, 210, 2.6, 'bonsai'), B.makeDog(32, 50, 190, 1.8, 'bonsai')]
  B.arrive(dogs[0], dogs[1], w, rng, 170)
  B.arrive(dogs[1], dogs[0], w, rng, 80)
  const ball = G.makeBall()
  const tick = (dt = 1 / 60) => {
    B.step(dogs[0], dogs[1], w, dt, rng)
    B.step(dogs[1], dogs[0], w, dt, rng)
    G.stepGame(ball, dogs, w, dt, rng)
  }
  const until = (ok, max, what) => {
    for (let t = 0; t < max; t += 1 / 60) { if (ok()) return t; tick() }
    assert.fail(`${what}: ball ${JSON.stringify(ball)} dogs ${dogs.map((d) => `${d.mode}@${d.home} ${d.playing}`)}`)
  }
  return { dogs, ball, w, tick, until, rng }
}

test('they start a game by themselves, throw both ways, and stop', () => {
  for (let seed = 1; seed < 15; seed++) {
    const s = scene(world(), seed)
    const threw = new Set()
    s.until(() => { if (s.ball.mode === 'air') threw.add(s.ball.by); return threw.size === 2 }, 240, `seed ${seed}: no game`)
    s.until(() => s.ball.mode === 'none', 200, `seed ${seed}: never ends`)
    assert.ok(s.dogs.every((d) => !d.playing))
  }
})

test('the ball stays in the grid, whatever happens for ten minutes', () => {
  const s = scene(world(), 21)
  for (let t = 0; t < 600; t += 1 / 60) {
    s.tick()
    if (s.ball.mode === 'none') continue
    assert.ok(s.ball.x > -20 && s.ball.x < 1460 && s.ball.y < 900, `${s.ball.mode} ${s.ball.x},${s.ball.y}`)
    assert.ok(Number.isFinite(s.ball.x + s.ball.y))
  }
})

test('thrown by the visitor, somebody brings it back into play', () => {
  for (const [vx, vy] of [[900, -500], [-900, -300], [0, 0], [300, 900]]) {
    const s = scene()
    for (let i = 0; i < 90; i++) s.tick()
    G.pickUp(s.ball)
    s.ball.x = 300; s.ball.y = 400; s.ball.vx = vx; s.ball.vy = vy
    G.throwBall(s.ball, s.dogs, s.w)
    s.until(() => s.ball.mode === 'paw', 25, `thrown ${vx},${vy}`)
  }
})

test('a sleeping dog wakes for the ball', () => {
  const s = scene()
  for (const d of s.dogs) B.rest(d, 'nap', 60)
  G.pickUp(s.ball)
  s.ball.x = 300; s.ball.y = 400
  G.throwBall(s.ball, s.dogs, s.w)
  s.until(() => s.ball.mode === 'paw', 20, 'asleep')
})

test('picking up a dog mid-game ends it for both', () => {
  const s = scene()
  s.until(() => s.ball.mode === 'air', 240, 'no game')
  B.grab(s.dogs[0])
  s.until(() => s.ball.mode === 'loose' || s.ball.mode === 'none', 5, 'goes on')
  s.until(() => s.ball.mode === 'none' || s.ball.mode === 'paw', 30, 'lies there')
})

test('put away, the dogs are free', () => {
  const s = scene()
  s.until(() => s.ball.mode === 'air', 240, 'no game')
  G.hide(s.ball, s.dogs)
  assert.ok(s.dogs.every((d) => !d.playing))
  assert.equal(s.ball.mode, 'none')
})

test('they throw further apart, over the photo too, and the ball gets there', () => {
  const photo = BOXES[1]
  let longest = 0
  let over = 0
  let games = 0
  for (let seed = 1; seed < 25; seed++) {
    const s = scene(world(), seed)
    let was = 'none'
    for (let t = 0; t < 180; t += 1 / 60) {
      s.tick()
      const { ball, dogs } = s
      if (ball.mode === 'air' && was !== 'air') {
        const long = Math.hypot(dogs[0].x - dogs[1].x, dogs[0].y - dogs[1].y)
        assert.ok(long < TALL * 9.2, `${long}`)
        longest = Math.max(longest, long)
      }
      if (was === 'air' && ball.mode === 'paw') assert.ok(Math.hypot(ball.px, ball.py) < 90, `caught from ${ball.px},${ball.py}`)
      if (ball.mode === 'air' && ball.x > photo.x0 + 80 && ball.x < photo.x1 && ball.y > photo.top && ball.y < photo.bottom) over++
      if (ball.mode === 'air') assert.ok(ball.y > 0, `off the top: ${ball.y}`)
      if (was !== 'none' && ball.mode === 'none') games++
      was = ball.mode
    }
  }
  assert.ok(longest > TALL * 5, `longest ${longest}`)
  assert.ok(over > 1200, `over the photo ${over}`)
  assert.ok(games > 20, `games ended ${games}`)
  console.log(`# longest ${Math.round(longest)} px, ${(over / 60).toFixed(0)} s over the photo in ${24 * 3} min, ${games} games`)
})
