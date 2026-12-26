// ripple.ts — how far the ripples push what is at a point: pulseAt in three/shaders.ts, for the page's own elements

const step = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

/**
 * At x, y (px from the top left) of a screen w × h: the push, as a share of the
 * screen's height before GRADIENT.PULSE_PUSH, x to the right and y down.
 * `pulses` is pulseSignal.now.
 */
export function rippleAt(pulses: ArrayLike<number>, x: number, y: number, w: number, h: number) {
  const wide = w / h
  let sx = 0
  let sy = 0
  for (let i = 0; i < pulses.length; i += 4) {
    const z = pulses[i + 2]
    const strength = pulses[i + 3]
    if (strength <= 0) continue
    const dx = (x / w - pulses[i]) * wide
    const dy = 1 - y / h - pulses[i + 1]
    const far = Math.hypot(dx, dy)
    const k = 1 - (1 - z) ** 1.5
    const at = (far - k * (Math.hypot(wide, 1) + 0.4)) / (0.08 + 0.08 * k)
    const amp = strength * (1 - z) ** 0.8 * step(0, 0.05, z) * step(0, 0.06, far)
    const wave = (at > 0 ? Math.exp(-at * at) : Math.cos(at * 1.7) * Math.exp(at * 0.42)) * amp * Math.min(wide, 1)
    sx += dx / Math.max(far, 0.001) * wave
    sy -= dy / Math.max(far, 0.001) * wave
  }
  return { x: sx, y: sy }
}
