// frameDots.ts — the dots About's frames break into, on their way to the list
//
// One GL point per dot. Each sets off from a frame as it dissolves (the photo's
// are the very dots it is made of), streams down and settles on one of the
// list's lines, which are still coming up. Bone over the dark ground and ink
// over the light one. Everything is a function of the scroll, so it runs back.
import { DOT } from '../style/dither'
import { BREAK_LEN, FLIGHT, MAX_LINES, RISE_GLSL, type Line } from './arrival'

const VERT = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uRes;       // css px
uniform float uDpr;
uniform vec4 uFrame;     // left, top, width, height
uniform float uStart;    // when it begins to break up
uniform float uK;
uniform float uRise;
uniform float uTime;
uniform bool uPhoto;
uniform sampler2D uDots; // the photo's dither, one texel a dot
uniform vec3 uLines[${MAX_LINES}];
uniform float uSolid[${MAX_LINES}];
uniform int uLineN;
uniform int uPointN;     // or to these points instead (Gallery to Contact), those to land first coming first
uniform sampler2D uPoints;
uniform vec4 uCell;      // the print's square in the atlas, 0..1: left, top, width, height
uniform sampler2D uAtlas;
uniform vec2 uSweep;     // how much longer the flight is to the first point, and to the last
out vec3 vCol;
${RISE_GLSL}
float h(float s) { return riseHash(vec2(float(gl_VertexID % 4096) + s, float(gl_VertexID / 4096) * 1.7 + s * 3.1)); }

void main() {
  gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
  gl_PointSize = 0.0;
  float a = h(1.3), b = h(17.9), c = h(41.7);

  vec2 home;
  if (uPhoto) {
    ivec2 size = textureSize(uDots, 0);
    ivec2 g = ivec2(gl_VertexID % size.x, gl_VertexID / size.x);
    vec4 t = texelFetch(uDots, g, 0);
    if (t.a < 0.5 ? c > 0.35 : t.r < 0.5) return;
    home = uFrame.xy + 1.0 + (vec2(g) + 0.5) * ${DOT.toFixed(1)};
  } else {
    home = uFrame.xy + vec2(h(5.1), h(9.3)) * uFrame.zw;
    if (c < 0.4) { // on its outline
      float p = h(23.0) * 2.0 * (uFrame.z + uFrame.w);
      home = uFrame.xy + (p < uFrame.z ? vec2(p, 0.0) : p < uFrame.z + uFrame.w ? vec2(uFrame.z, p - uFrame.z)
        : p < 2.0 * uFrame.z + uFrame.w ? vec2(p - uFrame.z - uFrame.w, uFrame.w) : vec2(0.0, p - 2.0 * uFrame.z - uFrame.w));
    }
    home = (floor(home / ${DOT.toFixed(1)}) + 0.5) * ${DOT.toFixed(1)};
  }

  bool toPoints = uPointN > 0;
  vec2 point = vec2(0.0);
  float length_ = ${FLIGHT.toFixed(3)};
  if (toPoints) {
    int n = min(int(b * float(uPointN)), uPointN - 1);
    int wide = textureSize(uPoints, 0).x;
    point = texelFetch(uPoints, ivec2(n % wide, n / wide), 0).xy;
    length_ *= mix(uSweep.x, uSweep.y, b);
  }
  float t = (uK - uStart - a * ${BREAK_LEN.toFixed(3)}) / length_;
  if (t <= 0.0 || (uLineN == 0 && !toPoints)) return;
  t = min(t, 1.0);
  // More set off than the lines have room for: the rest give out on the way.
  if (h(61.0) < smoothstep(0.1, 0.9, t) * (toPoints ? 0.12 : uPhoto ? 0.72 : 0.45)) return;

  vec2 to = point;
  if (toPoints) {
    if (t >= 1.0 && h(83.0) < mix(uSolid[0], uSolid[1], b)) return;
  } else {
    int n = min(int(b * float(uLineN)), uLineN - 1);
    vec3 line = uLines[n];
    float cell = floor(h(73.0) * line.z / ${(DOT * 2).toFixed(1)});
    if (t >= 1.0 && h(83.0) < uSolid[n]) return;
    to = vec2(line.x + cell * ${(DOT * 2).toFixed(1)} + 1.0, line.y + 0.5);
  }

  // It hangs for a moment, falls, and only then finds its place along the line.
  float fall = t * t * (3.0 - 2.0 * t);
  float across = smoothstep(0.15, 1.0, t);
  vec2 p = vec2(mix(home.x, to.x, across), mix(home.y, to.y, fall));
  float loose = sin(t * 3.1416);
  vec2 n2 = p / 190.0;
  p += vec2(riseNoise(n2 + uTime * 0.05) - 0.5, riseNoise(n2 + 31.0 - uTime * 0.05) - 0.5) * loose * 150.0;
  p += vec2(sin(uTime * 0.9 + a * 40.0), cos(uTime * 0.7 + b * 40.0)) * loose * 7.0;

  vCol = riseAt(p, uRes, uRise) > 0.5 ? vec3(0.055, 0.055, 0.063) : vec3(0.933, 0.925, 0.906);
  if (uCell.z > 0.0) { // it takes the print's colours with it, and loses them on the way
    vec3 own = textureLod(uAtlas, uCell.xy + clamp((home - uFrame.xy) / uFrame.zw, 0.02, 0.98) * uCell.zw, 0.0).rgb;
    float most = max(own.r, max(own.g, own.b));
    own = mix(vec3(dot(own, vec3(0.3, 0.59, 0.11))), own, 1.5) * mix(1.9, 1.0, most); // one dot alone looks paler than the picture
    vCol = mix(clamp(own, 0.14, 1.0), vCol, smoothstep(0.5, 0.95, t));
  }
  vec2 ndc = p / uRes * 2.0 - 1.0;
  gl_Position = vec4(ndc.x, -ndc.y, 0.0, 1.0);
  gl_PointSize = max(1.0, floor(${DOT.toFixed(1)} * uDpr + 0.5));
}
`
const FRAG = `#version 300 es
precision highp float;
in vec3 vCol;
out vec4 o;
void main() { o = vec4(vCol, 1.0); }
`

export interface Breaking { x: number; y: number; w: number; h: number; start: number; dots: number; photo?: boolean; cell?: [number, number, number, number] }

export interface FrameDots {
  resize: (w: number, h: number, dpr: number) => void
  /** The photo's dither as it is now. */
  photo: (canvas: HTMLCanvasElement) => void
  /** Where the dots go instead of to the lines: x, y in css px, those to land first coming first. */
  points: (at: Float32Array) => void
  /** The prints' pictures, for frames with a `cell`. */
  atlas: (canvas: HTMLCanvasElement) => void
  /** `sweep`: how much longer than usual the flight is to the first point, and the last. */
  draw: (frames: Breaking[], lines: Line[], solid: number[], k: number, rise: number, time: number, sweep?: readonly number[]) => void
  dispose: () => void
}

/** Null when WebGL2 is unavailable. */
export function createFrameDots(canvas: HTMLCanvasElement): FrameDots | null {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false })
  const prog = gl && !gl.isContextLost() && gl.createProgram()
  if (!gl || !prog) return null
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error('[frameDots]', gl.getShaderInfoLog(s)); return null }
    gl.attachShader(prog, s)
    gl.deleteShader(s)
  }
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error('[frameDots]', gl.getProgramInfoLog(prog)); return null }
  const names = ['uRes', 'uDpr', 'uFrame', 'uStart', 'uK', 'uRise', 'uTime', 'uPhoto', 'uDots', 'uLines', 'uSolid', 'uLineN', 'uPointN', 'uPoints', 'uCell', 'uAtlas', 'uSweep'] as const
  const at = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(prog, n)])) as Record<(typeof names)[number], WebGLUniformLocation | null>
  const vao = gl.createVertexArray()
  // The photo's dots, the points and the pictures, on a unit each.
  const [tex, pointTex, atlasTex] = [0, 1, 2].map((unit) => {
    const t = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST)
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE)
    return t
  })
  let pointN = 0
  let photoDots = 0
  let W = 1
  let H = 1
  let D = 1

  return {
    resize(w, h, dpr) {
      W = w; H = h; D = dpr
      const pw = Math.round(w * dpr)
      const ph = Math.round(h * dpr)
      if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph }
    },
    photo(source) {
      if (!source.width || !source.height) return
      gl.activeTexture(gl.TEXTURE0)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
      photoDots = source.width * source.height
    },
    points(at) {
      const wide = 512
      const tall = Math.max(1, Math.ceil(at.length / 2 / wide))
      const all = new Float32Array(wide * tall * 2)
      all.set(at)
      gl.activeTexture(gl.TEXTURE1)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, wide, tall, 0, gl.RG, gl.FLOAT, all)
      pointN = at.length / 2
    },
    atlas(canvas) {
      gl.activeTexture(gl.TEXTURE2)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas)
    },
    draw(frames, lines, solid, k, rise, time, sweep = [1, 1]) {
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      if (!lines.length && !pointN) return
      gl.useProgram(prog)
      gl.bindVertexArray(vao)
      gl.uniform2f(at.uRes, W, H)
      gl.uniform1f(at.uDpr, D)
      gl.uniform1f(at.uK, k)
      gl.uniform1f(at.uRise, rise)
      gl.uniform1f(at.uTime, time)
      gl.uniform1i(at.uDots, 0)
      gl.uniform1i(at.uPoints, 1)
      gl.uniform1i(at.uAtlas, 2)
      gl.uniform1i(at.uPointN, pointN)
      gl.uniform2f(at.uSweep, sweep[0], sweep[1])
      gl.uniform1i(at.uLineN, lines.length)
      if (lines.length) gl.uniform3fv(at.uLines, lines.flatMap((l) => [l.x, l.y, l.w]))
      gl.uniform1fv(at.uSolid, solid)
      for (const f of frames) {
        gl.uniform4f(at.uFrame, f.x, f.y, f.w, f.h)
        gl.uniform1f(at.uStart, f.start)
        gl.uniform4fv(at.uCell, f.cell ?? [0, 0, 0, 0])
        gl.uniform1i(at.uPhoto, f.photo ? 1 : 0)
        gl.drawArrays(gl.POINTS, 0, f.photo ? photoDots : f.dots)
      }
    },
    dispose() {
      for (const t of [tex, pointTex, atlasTex]) gl.deleteTexture(t)
      gl.deleteProgram(prog)
      gl.deleteVertexArray(vao)
    },
  }
}
