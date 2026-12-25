// rippleVeil.ts — the dithered ripple of the page transition and the loading
// screen, drawn on a canvas
//
// A ring of the next section's colour spreads from the click. Its edge is a
// train of waves dithered on the background's grid (one canvas pixel per
// dither cell, scaled up unsmoothed), with a red/cyan fringe. Covering fills
// inward of the ring; revealing opens the page the same way. The loading screen
// uses a single swell of ink instead of the train.
import { GRADIENT } from './gradient/gradientConfig'

const BAND = 0.42 // depth of the wave train, as a share of the ripple's reach
const WAVE = 0.085 // distance between crests, likewise
const WAKE = 0.2 // single swell: how far behind the crest the page is fully open

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`

const FRAG = `
precision highp float;
uniform vec2 uRes;     // canvas size, in dither cells
uniform vec2 uOrigin;  // where the ripple starts, in cells (y up)
uniform float uT;      // 0..1 how far this phase has run
uniform float uReveal; // 0 = covering, 1 = revealing
uniform float uSingle; // 1 = one swell of ink that opens the page behind it
uniform vec3 uColor;

const float BAND = ${BAND};
const float WAVE = ${WAVE};
const float WAKE = ${WAKE};
const float FRINGE = 0.009;
const vec3 INK = vec3(0.055, 0.055, 0.063);

float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
// Wrapped to one 8x8 tile first: squaring large coordinates loses the precision
// this needs, which lit a grid of dots near the top of the screen.
float bayer8(vec2 a) { a = mod(floor(a), 8.0); return bayer2(a * 0.25) * 0.0625 + bayer2(a * 0.5) * 0.25 + bayer2(a); }

float crest(float x) { return 0.5 + 0.5 * cos(x * 6.2831853 / WAVE); }

// Is the cell filled, x behind the front? Waves alternate dense and sparse
// until the fill closes.
float filled(float x, float t) {
  float k = clamp(x / BAND, 0.0, 1.0);
  float v = k + (crest(x) - 0.45) * 1.1 * (1.0 - k) * smoothstep(0.0, 0.03, x);
  // Sparse ends are closed off, so no lone dots trail the wave.
  v = v < 0.12 ? 0.0 : v > 0.86 ? 1.0 : v;
  return x <= 0.0 ? 0.0 : k >= 1.0 ? 1.0 : step(t, v);
}

// The single swell: ink piled up at the crest, x behind it.
float swell(float x, float t) {
  float w = x < 0.0 ? 0.045 : 0.05;
  float v = exp(-x * x / (w * w)) * smoothstep(0.0, 0.1, uT) * mix(1.0, 0.7, uT);
  return v < 0.12 ? 0.0 : step(t, v);
}

vec4 single(float r, float t) {
  float x = uT * (1.0 + WAKE + 0.02) - r;
  float open = smoothstep(0.0, WAKE, x);
  open = open < 0.12 ? 0.0 : open > 0.88 ? 1.0 : step(t, open);
  float ink = swell(x, t);
  float red = (1.0 - ink) * swell(x + FRINGE, t);
  float cyan = (1.0 - ink) * swell(x - FRINGE, t);
  vec3 color = mix(uColor, INK, ink);
  color = mix(color, vec3(0.1, 0.8, 0.9), cyan);
  color = mix(color, vec3(0.92, 0.12, 0.2), red);
  float alpha = max(1.0 - open, max(ink, max(red, cyan)));
  return vec4(color * alpha, alpha);
}

void main() {
  vec2 p = gl_FragCoord.xy;
  float reach = length(max(uOrigin, uRes - uOrigin));
  vec2 d = p - uOrigin;
  float a = atan(d.y, d.x);
  float r = length(d) / reach;
  r += (sin(a * 2.0 + 1.0) + sin(a * 3.0 + r * 7.0)) * 0.004 * smoothstep(0.0, 0.3, r);
  float t = bayer8(p) + 1.0 / 128.0;
  if (uSingle > 0.5) { gl_FragColor = single(r, t); return; }
  float x = uT * (1.0 + BAND + 0.03) - r;

  float on = filled(x, t);
  float ahead = filled(x + FRINGE, t);
  float behind = filled(x - FRINGE, t);
  float body = mix(on, 1.0 - on, uReveal);

  // Waves echo a little way into the solid colour. They are cut off before they
  // thin out to single dots, which would read as a grid on the flat colour.
  float light = step(0.5, dot(uColor, vec3(0.299, 0.587, 0.114)));
  vec3 tone = mix(uColor + 0.3, uColor * 0.6, light);
  float echo = crest(x) * exp(-abs(x) * 5.0) * 0.7 * smoothstep(0.0, 0.12, uT) * (1.0 - smoothstep(0.6, 0.85, uT));
  echo *= step(0.2, echo);
  vec3 color = mix(uColor, tone, echo > 0.0 ? step(t, echo) : 0.0);

  float edge = 1.0 - smoothstep(0.0, BAND, x);
  float red = (1.0 - on) * ahead * edge;
  float cyan = on * (1.0 - behind) * edge;
  color = mix(color, vec3(0.92, 0.12, 0.2), red);
  color = mix(color, vec3(0.1, 0.8, 0.9), cyan);
  float alpha = max(body, max(red, cyan));
  gl_FragColor = vec4(color * alpha, alpha);
}
`

export interface Ripple {
  reveal: boolean
  single?: boolean                // one swell that opens the page (always a reveal)
  color: string                   // rgb(r, g, b)
  origin: { x: number; y: number } // client px
}

/** Where a click landed, or the middle of the control if it was pressed from
 *  the keyboard. */
export function clickOrigin(e: MouseEvent) {
  if (e.detail === 0 && e.target instanceof Element) {
    const r = e.target.getBoundingClientRect()
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  }
  return { x: e.clientX, y: e.clientY }
}

/** How far the single swell's crest has travelled at t, in px. */
export function swellFront({ x, y }: Ripple['origin'], t: number) {
  const reach = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
  return t * (1.02 + WAKE) * reach
}

export type DrawRipple = (ripple: Ripple, t: number) => void

/** Set the canvas up; null when WebGL is unavailable. */
export function createRippleVeil(canvas: HTMLCanvasElement): DrawRipple | null {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, stencil: false })
  if (!gl) return null
  const prog = gl.createProgram()
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const s = gl.createShader(type)
    if (!s) return null
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error('[rippleVeil]', gl.getShaderInfoLog(s))
      return null
    }
    gl.attachShader(prog, s)
  }
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null
  gl.useProgram(prog)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const aPos = gl.getAttribLocation(prog, 'aPos')
  gl.enableVertexAttribArray(aPos)
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)
  const at = (name: string) => gl.getUniformLocation(prog, name)
  const u = { res: at('uRes'), origin: at('uOrigin'), t: at('uT'), reveal: at('uReveal'), single: at('uSingle'), color: at('uColor') }
  const cell = Math.max(1, GRADIENT.DITHER_CSS_PX)

  return ({ reveal, single, color, origin }, t) => {
    const W = Math.ceil(window.innerWidth / cell)
    const H = Math.ceil(window.innerHeight / cell)
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W
      canvas.height = H
      canvas.style.width = `${W * cell}px`
      canvas.style.height = `${H * cell}px`
      gl.viewport(0, 0, W, H)
    }
    const [r = 14, g = 14, b = 16] = (color.match(/[\d.]+/g) ?? []).map(Number)
    gl.uniform2f(u.res, W, H)
    gl.uniform2f(u.origin, origin.x / cell, H - origin.y / cell)
    gl.uniform1f(u.t, t)
    gl.uniform1f(u.reveal, reveal ? 1 : 0)
    gl.uniform1f(u.single, single ? 1 : 0)
    gl.uniform3f(u.color, r / 255, g / 255, b / 255)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
}
