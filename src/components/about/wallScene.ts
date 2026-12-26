// wallScene.ts — draws the About art wall in WebGL
//
// Each picture is drawn twice. First as grains: one point per dither cell,
// lit where the picture's 1-bit dither is lit, flying home out of the ink (and
// on to the outlines of the About tiles when it leaves). Then as the picture itself, which fills
// in cell by cell over the landed grains. Both bend with the cursor's trail,
// and the picture splits into a spectrum along it. At rest the wall's pictures are
// printed in 1-bit dots, and the real one opens round the cursor (`print`); the
// Gallery's break into them towards the rim of its ball (`far`). The outlines of the About
// tiles bend the same way.
import { GRADIENT } from '../gradient/gradientConfig'
import { FAR, ORB } from '../gallery/wallGrid'
import { PLAIN, type Tone } from './wallTone'

export const TRAIL_MAX = 16

const WARP = {
  RADIUS: 95,     // px around the cursor's path that bends
  LIMIT: 46,      // px the picture can be pulled at most
  SPLIT: 0.5,     // colour split, as a share of the pull
  DITHER: 0.9,    // how readily the bent part breaks into dither cells
  LINE: 0.6,      // how far the tiles' outlines follow, as a share of the pull
}

const COMMON = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uRes;            // canvas, css px
uniform vec2 uCentre;         // picture centre, css px, y down
uniform vec2 uSize;
uniform vec2 uTilt;           // radians
uniform vec4 uCrop;           // offset, extent of the cover crop
uniform sampler2D uPic;
uniform float uCell;          // css px per dither cell
uniform vec4 uTrail[${TRAIL_MAX}]; // cursor path: x, y, pull x, pull y
uniform int uTrailN;
uniform vec3 uTone;           // black point, white point, gamma, for its 1-bit dots
uniform float uOrb;           // 0 flat .. 1 the whole canvas lies round a ball

const float ORB = ${ORB.toFixed(3)};

float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer8(vec2 a) { a = mod(floor(a), 8.0); return bayer2(a * 0.25) * 0.0625 + bayer2(a * 0.5) * 0.25 + bayer2(a); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

float toned(vec3 rgb) { return pow(clamp((dot(rgb, vec3(0.299, 0.587, 0.114)) - uTone.x) / (uTone.y - uTone.x), 0.0, 1.0), uTone.z); }

// How far the cursor's trail has pulled the point at p.
vec2 pull(vec2 p) {
  vec2 d = vec2(0.0);
  for (int i = 0; i < uTrailN; i++) {
    vec2 r = (p - uTrail[i].xy) / ${WARP.RADIUS.toFixed(1)};
    d += uTrail[i].zw * exp(-dot(r, r) * 2.0);
  }
  return d / (1.0 + length(d) / ${WARP.LIMIT.toFixed(1)});
}

// The canvas laid round a ball: its middle swells and its edges fall away. The
// corners stay where they are, so there is always something to see (wallGrid.ts, orb).
vec2 orb(vec2 p) {
  if (uOrb <= 0.0) return p;
  vec2 q = p - uRes * 0.5;
  float r = length(q) / (length(uRes) * 0.5);
  float k = r < 1e-4 ? ORB / sin(ORB) : sin(min(r * ORB, 1.5708)) / (sin(ORB) * r);
  return uRes * 0.5 + q * mix(1.0, k, uOrb);
}

// Local px (from the centre) to the screen, matching a CSS perspective of
// 1000px. z holds 1 / scale, for perspective-correct interpolation.
vec3 place(vec2 l) {
  float z = -l.x * sin(uTilt.y);
  float x = l.x * cos(uTilt.y);
  float y = l.y * cos(uTilt.x) - z * sin(uTilt.x);
  z = l.y * sin(uTilt.x) + z * cos(uTilt.x);
  float w = 1.0 - z / 1000.0;
  return vec3(orb(uCentre + vec2(x, y) / w), w);
}
vec4 toClip(vec3 s) {
  vec2 c = s.xy / uRes * 2.0 - 1.0;
  return vec4(vec2(c.x, -c.y) * s.z, 0.0, s.z);
}
vec2 toUv(vec2 l) { return uCrop.xy + (l / uSize + 0.5) * uCrop.zw; }
`

const GRAIN_VERT = `${COMMON}
uniform ivec2 uGrid;
uniform float uForm;    // 0 scattered .. 1 landed
uniform int uRoute;     // 0 in from the ink, 1 out to the frames, 2 to or from uOther
uniform vec4 uOther;    // the photo's other place: centre, size
uniform vec4 uFrames[2]; // left, top, width, height
uniform vec2 uHold;     // how much of each frame's outline is still grains
uniform float uTime;
uniform float uDpr;
uniform float uAlpha;
uniform float uInk;     // 1: ink dots for the dark parts, for a light page
const float TRAVEL = 0.6; // share of the whole one grain spends moving
out float vAlpha;

// A point on the frame's outline, on the grain grid. d runs 0..1 around it.
vec2 outline(vec4 f, float d) {
  vec2 s = f.zw - uCell;
  float p = floor(d * 2.0 * (s.x + s.y) / uCell) * uCell;
  vec2 q = p < s.x ? vec2(p, 0.0)
    : p < s.x + s.y ? vec2(s.x, p - s.x)
    : p < 2.0 * s.x + s.y ? vec2(2.0 * s.x + s.y - p, s.y)
    : vec2(0.0, 2.0 * (s.x + s.y) - p);
  return f.xy + q + uCell * 0.5;
}

void main() {
  vec2 g = vec2(gl_VertexID % uGrid.x, gl_VertexID / uGrid.x);
  vec2 home = (g + 0.5) * uCell - uSize * 0.5;
  vec3 rgb = textureLod(uPic, toUv(home), 1.0).rgb;
  float lum = toned(rgb);
  gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
  gl_PointSize = 0.0;
  vAlpha = 0.0;
  if (uInk > 0.5 ? lum >= bayer8(g) : lum <= bayer8(g) + 0.02) return;

  float a = hash(g + 3.7);
  float b = hash(g.yx + 91.3);
  float k = clamp((uForm - (bayer8(g) * 0.5 + b * 0.5) * (1.0 - TRAVEL)) / TRAVEL, 0.0, 1.0);
  // Unseen at the start of the path, then a thin dust that thickens.
  if (uRoute == 0 && (k <= 0.0 || a > k * 5.0)) return;
  // The photo crosses as two sets of grains, one of each place's dither. One
  // thins out in mid-air as the other thickens.
  if (uRoute == 2 && a >= smoothstep(0.15, 0.65, k)) return;
  float away = pow(1.0 - k, 2.2);

  // In: out of the ink around and above, falling and swirling home.
  float ang = b * 6.2831853 + away * 2.2;
  float far = uSize.y * (0.35 + 1.25 * a);
  vec2 from = home + vec2(cos(ang), sin(ang) * 0.8 - 0.55) * far * away;
  // Out: over to a tile's frame on a curve. The frame's cells let go in
  // dither order once the real tile is there.
  bool second = hash(g + 57.1) > 0.5;
  vec2 spot = outline(second ? uFrames[1] : uFrames[0], fract(a * 7.0 + b));
  if (uRoute > 0) away = smoothstep(0.0, 1.0, 1.0 - k);
  if (uRoute == 1) {
    if (hash(floor(spot / uCell)) >= (second ? uHold.y : uHold.x)) return;
    // Landed, every other cell goes out: a dotted line, not a solid rule.
    vec2 c = floor(spot / uCell);
    if (away > 0.99 && mod(c.x + c.y, 2.0) > 0.5) return;
  }
  vec2 to = (uRoute == 2 ? uOther.xy + home / uSize * uOther.zw : spot) - uCentre;
  vec2 path = mix(home, to, away);
  vec2 across = vec2(-(to - home).y, (to - home).x);
  path += across * sin(away * 3.1416) * (0.12 + 0.2 * b);
  vec2 l = uRoute == 0 ? from : path;

  // Grains in flight keep drifting while the scroll rests.
  l += vec2(sin(uTime * 0.9 + a * 40.0), cos(uTime * 0.7 + b * 40.0)) * 9.0 * min(away * 4.0, 1.0) * (uRoute == 1 ? 1.0 - smoothstep(0.7, 1.0, away) : 1.0);

  vec3 s = place(l);
  s.xy += pull(s.xy) * (1.0 + a * 1.5);
  gl_Position = toClip(s);
  gl_PointSize = max(1.0, floor(uCell * uDpr + 0.5));
  vAlpha = mix(1.0, uAlpha, smoothstep(0.6, 1.0, k));
}
`
const GRAIN_FRAG = `#version 300 es
precision highp float;
in float vAlpha;
uniform float uInk;
out vec4 o;
void main() { o = vec4(mix(vec3(0.933, 0.925, 0.906), vec3(0.055, 0.055, 0.063), uInk) * vAlpha, vAlpha); }
`

const PIC_VERT = `${COMMON}
uniform float uPad;
uniform int uMesh;      // cells a side; one is enough unless it has to curve
out vec2 vLocal;
void main() {
  int n = gl_VertexID % 6;
  int cell = gl_VertexID / 6;
  vec2 k = vec2(n == 1 || n == 2 || n == 4 ? 1 : 0, n == 2 || n == 4 || n == 5 ? 1 : 0);
  vec2 c = (vec2(cell % uMesh, cell / uMesh) + k) / float(uMesh) - 0.5;
  vLocal = c * (uSize + 2.0 * uPad);
  gl_Position = toClip(place(vLocal));
}
`
const PIC_FRAG = `${COMMON}
uniform float uDpr;
uniform float uFill;    // 0 grains only .. 1 the whole picture
uniform float uAlpha;
uniform vec3 uShadow;   // y offset, blur, alpha
uniform float uDots;    // 1: the picture is dither dots itself, and they stay on its grid
uniform float uCoarse;  // 1: breaks into dither where it bends hardest
uniform float uEdge;    // how dark the hairline round the print is
uniform float uDim;     // 0 as it is .. 1 black
uniform float uPrint;   // 1: printed in 1-bit dots, but for where it is bare
uniform float uFar;     // how far it breaks into them away from the middle of the canvas, 0..1
uniform vec2 uFarFrom;  // from here to here, of the way to a corner
uniform vec4 uBare;     // the middle of the bare part (local px), its radius, and the share of it still bare
const float RAGGED = 90.0; // px, how deep the edge of the bare part breaks up
const vec3 INK = vec3(0.055, 0.055, 0.063);
const vec3 BONE = vec3(0.933, 0.925, 0.906);
in vec2 vLocal;
out vec4 o;

float inside(vec2 l) {
  vec2 d = uSize * 0.5 - abs(l);
  return clamp(min(d.x, d.y) * uDpr + 0.5, 0.0, 1.0);
}
// Premultiplied sample, empty beyond the picture's edge. How finely it reads is worked out
// once, for the picture lying flat: left to the card, that goes wrong wherever neighbouring
// px take different paths below, and draws a thin line round what the cursor bends.
vec2 perX, perY;
vec4 pic(vec2 l) { return textureGrad(uPic, toUv(l), perX, perY) * inside(l); }

void main() {
  vec2 alongX = dFdx(vLocal), alongY = dFdy(vLocal);
  perX = alongX / uSize * uCrop.zw * 0.707;
  perY = alongY / uSize * uCrop.zw * 0.707;
  vec2 at = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
  vec2 cell = floor(at / uCell);
  float t = bayer8(cell) + 1.0 / 128.0;

  vec2 d = pull(at);
  float bend = length(d) / ${WARP.LIMIT.toFixed(1)};
  // Where it bends hardest it breaks into the page's dither: one tone per cell.
  float coarse = step(t, (bend - 0.12) * ${WARP.DITHER.toFixed(2)}) * uCoarse;
  vec2 l = vLocal - d + ((cell + 0.5) * uCell - at) * coarse;
  if (uDots > 0.5) {
    vec2 mid = (floor((vLocal + uSize * 0.5) / uCell) + 0.5) * uCell - uSize * 0.5;
    d = pull(at + mid - vLocal);
    l = mid - d;
    coarse = 0.0;
  }

  vec2 s = d * ${WARP.SPLIT.toFixed(2)};
  // Along the pull it parts into a spectrum, as the page's type does (SPECTRUM in gradient/three/shaders.ts).
  vec4 g = pic(l);
  vec3 col = g.rgb;
  float a = g.a;
  if (dot(s, s) > 0.01) {
    vec3 sum = vec3(0.0), through = vec3(0.0);
    float grain = uCoarse > 0.5 && uDots < 0.5 ? hash(floor(gl_FragCoord.xy)) - 0.5 : 0.0;
    for (int i = 0; i < 7; i++) {
      float at_ = (float(i) + grain) / 3.0 - 1.0;
      vec3 q_ = (vec3(at_) - vec3(-0.62, 0.0, 0.62)) / 0.45;
      vec3 w = exp(-q_ * q_);
      vec4 v = pic(l + s * at_ * 1.3);
      sum += v.rgb * w;
      through += w;
      a = max(a, v.a);
    }
    col = sum / through;
  }
  float n = 4.0;
  col = mix(col, clamp(floor(col * n + t) / n, 0.0, 1.0), coarse);
  // Past the picture's edge only the fringes' light shows, never black.
  a = max(g.a, min(a, max(col.r, max(col.g, col.b))));

  vec2 e = uSize * 0.5 - abs(l);
  col *= 1.0 - (1.0 - step(1.0, min(e.x, e.y))) * g.a * uEdge;

  // Round the ball, it darkens towards the rim.
  float rim = length(at - uRes * 0.5) / (length(uRes) * 0.5);
  float dark = (1.0 - uOrb * 0.28 * smoothstep(0.35, 1.05, rim)) * (1.0 - uDim);
  col *= dark;

  // The picture fills in cell by cell, in its own grid.
  vec2 own = floor((l + uSize * 0.5) / uCell);
  float on = step(mix(bayer8(own), hash(own), 0.6) + 0.001, uFill);

  float strength = uAlpha, lift = 1.0;
  if (uPrint > 0.5 || uFar > 0.0) {
    vec2 pin = floor(orb(uCentre) * uDpr + 0.5) / uDpr; // the dots go where the picture goes
    vec2 c = floor((at - pin) / uCell);
    vec2 toMid = (c + 0.5) * uCell + pin - at;
    vec2 m = vLocal + (alongX * toMid.x - alongY * toMid.y) * uDpr; // the dot's middle, on the picture
    bool open;
    if (uPrint > 0.5) {
      open = length(m - uBare.xy) + (hash(c) - 0.5) * RAGGED < uBare.z && hash(c.yx + 17.3) < uBare.w;
      lift = uBare.w * smoothstep(0.0, 1.0, uBare.z / length(uSize));
    } else {
      float out_ = length(at + toMid - uRes * 0.5) / (length(uRes) * 0.5);
      open = hash(c) >= uFar * smoothstep(uFarFrom.x, uFarFrom.y, out_);
    }
    if (!open) {
      on = step(hash(c) + 0.001, uFill);
      vec2 b = m - d;
      float th = bayer8(c) + 0.02;
      // Where it bends, its dots part into the pair of colours.
      vec2 dx = perX * uCell * uDpr, dy = perY * uCell * uDpr;
      bool one = toned(textureGrad(uPic, toUv(b - s), dx, dy).rgb) > th;
      bool two = toned(textureGrad(uPic, toUv(b + s), dx, dy).rgb) > th;
      vec2 e2 = uSize * 0.5 - abs(b);
      float in_ = step(uCell, min(e2.x, e2.y)); // a line of ink round it, one dot wide
      col = mix(INK, one && two ? BONE : one ? vec3(1.0, 0.36, 0.15) : two ? vec3(0.19, 0.455, 1.0) : INK, in_ * uAlpha);
      a = inside(b);
      col *= a * dark;
      strength = 1.0; // fainter dots, but nothing shows through them
    }
  }
  col *= on; a *= on;

  vec2 q = abs(vLocal - vec2(0.0, uShadow.x)) - uSize * 0.5;
  float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  float shade = uShadow.z * lift * uFill * (1.0 - smoothstep(-0.5 * uShadow.y, 0.6 * uShadow.y, sd));
  o = vec4(col, a + shade * (1.0 - a)) * strength;
}
`

// One side of a tile's outline per instance, with room for it to bend.
const LINE_VERT = `${COMMON}
out vec2 vLocal;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vec2 hs = uSize * 0.5;
  float pad = 50.0;
  float in_ = min(pad, hs.y);
  float side = gl_InstanceID % 2 == 0 ? -1.0 : 1.0;
  vLocal = gl_InstanceID < 2
    ? vec2(c.x * (hs.x + pad), side * (hs.y + mix(-in_, pad, c.y * 0.5 + 0.5)))
    : vec2(side * (hs.x + mix(-pad, pad, c.x * 0.5 + 0.5)), c.y * (hs.y - in_));
  gl_Position = toClip(vec3(uCentre + vLocal, 1.0));
}
`
const LINE_FRAG = `${COMMON}
uniform float uDpr;
uniform float uAlpha;
in vec2 vLocal;
out vec4 o;
float line(vec2 l) {
  vec2 q = abs(l) - uSize * 0.5 + 0.5;
  float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  return clamp((0.5 - abs(sd)) * uDpr + 0.5, 0.0, 1.0);
}
void main() {
  vec2 d = pull(uCentre + vLocal) * ${WARP.LINE.toFixed(2)};
  vec2 l = vLocal - d;
  vec2 s = d * ${WARP.SPLIT.toFixed(2)};
  float red = line(l - s), mid = line(l), blue = line(l + s);
  float k = mix(uAlpha, 1.0, smoothstep(0.0, 9.0, length(d))); // brighter where it moves
  o = vec4(vec3(0.933, 0.925, 0.906) * vec3(red, mid, blue), max(mid, max(red, blue))) * k;
}
`

export interface Frame { x: number; y: number; w: number; h: number; hold: number } // left, top

/** A tile's outline: centre, size and the strength of its line at rest. */
export interface Outline { x: number; y: number; w: number; h: number; alpha: number }

export interface Picture {
  texture: WebGLTexture
  /** Natural width / height. */
  ratio: number
  /** Cover-crop focus, 0..1. */
  focus: [number, number]
  x: number; y: number; w: number; h: number // centre and size, css px
  tiltX: number; tiltY: number               // degrees
  opacity: number
  form: number
  fill: number
  /** Where its grains fly: in from the ink, out to two tile frames, or to and
   *  from another place (centre and size). */
  route: { kind: 'ink' } | { kind: 'frames'; frames: [Frame, Frame] } | { kind: 'place'; x: number; y: number; w: number; h: number }
  shadow: { y: number; blur: number; a: number }
  /** Part of the page, not a print: `dots` for one already in dither dots,
   *  `whole` for one that never breaks into them. */
  onPage?: 'whole' | 'dots'
  /** On a light page: its grains are ink, and so is the line round it. */
  ink?: boolean
  /** For its 1-bit dots (wallTone.ts). */
  tone?: Tone
  /** Printed in those dots, but for a bare part: its middle (px from the picture's), its radius, and the share of it not yet dots again. */
  print?: { x: number; y: number; r: number; kept: number }
  /** The same dots, but only away from the middle of the canvas (FAR in gallery/wallGrid.ts): how much of that, 0..1. */
  far?: number
  /** How much darker it is, 0..1. It stays solid. */
  dim?: number
}

/** `orb`: 0 flat .. 1 everything lies round a ball. Outlines stay flat: leave them out. */
export interface Trail { data: Float32Array; count: number; orb?: number }

const MESH = 14 // cells a side of a picture that curves

export interface WallScene {
  resize: (w: number, h: number, dpr: number) => void
  upload: (bitmap: ImageBitmap) => WebGLTexture | null
  /** The same for a canvas or a playing video; pass the texture back to refresh it. `sharp`: whole pixels only. */
  uploadCanvas: (canvas: HTMLCanvasElement | HTMLVideoElement, texture: WebGLTexture | null, sharp: boolean) => WebGLTexture | null
  /** Pictures back to front. */
  draw: (pictures: Picture[], outlines: Outline[], trail: Trail, time: number) => void
  dispose: () => void
}

function program(gl: WebGL2RenderingContext, vert: string, frag: string) {
  const prog = gl.createProgram()
  for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
    const s = gl.createShader(type)
    if (!s) return null
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error('[wallScene]', gl.getShaderInfoLog(s))
      return null
    }
    gl.attachShader(prog, s)
    gl.deleteShader(s)
  }
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error('[wallScene]', gl.getProgramInfoLog(prog))
    return null
  }
  const cache = new Map<string, WebGLUniformLocation | null>()
  const at = (name: string) => {
    if (!cache.has(name)) cache.set(name, gl.getUniformLocation(prog, name))
    return cache.get(name) ?? null
  }
  return { prog, at }
}

/** Set the canvas up; null when WebGL2 is unavailable. */
export function createWallScene(canvas: HTMLCanvasElement): WallScene | null {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false })
  if (!gl || gl.isContextLost()) return null
  const grains = program(gl, GRAIN_VERT, GRAIN_FRAG)
  const pics = program(gl, PIC_VERT, PIC_FRAG)
  const lines = program(gl, LINE_VERT, LINE_FRAG)
  if (!grains || !pics || !lines) return null
  const vao = gl.createVertexArray() // no attributes: points come from gl_VertexID
  const textures = new Set<WebGLTexture>()
  const cell = Math.max(1, GRADIENT.DITHER_CSS_PX)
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
    upload(bitmap) {
      const tex = gl.createTexture()
      if (!tex) return null
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      textures.add(tex)
      return tex
    },
    uploadCanvas(source, texture, sharp) {
      const tex = texture ?? gl.createTexture()
      if (!tex) return null
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      if (!texture) {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, sharp ? gl.NEAREST : gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, sharp ? gl.NEAREST : gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        textures.add(tex)
      }
      return tex
    },
    draw(pictures, outlines, trail, time) {
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.bindVertexArray(vao)
      gl.activeTexture(gl.TEXTURE0)

      const common = (p: Picture, at: (n: string) => WebGLUniformLocation | null) => {
        const picW = p.h * p.ratio > p.w ? p.h * p.ratio : p.w // cover
        const fx = p.w / picW
        const fy = p.h / (picW / p.ratio)
        gl.uniform2f(at('uRes'), W, H)
        gl.uniform2f(at('uCentre'), p.x, p.y)
        gl.uniform2f(at('uSize'), p.w, p.h)
        gl.uniform2f(at('uTilt'), p.tiltX * Math.PI / 180, p.tiltY * Math.PI / 180)
        gl.uniform4f(at('uCrop'), (1 - fx) * p.focus[0], (1 - fy) * p.focus[1], fx, fy)
        gl.uniform1i(at('uPic'), 0)
        gl.uniform1f(at('uCell'), cell)
        gl.uniform1f(at('uDpr'), D)
        gl.uniform1f(at('uAlpha'), p.opacity)
        gl.uniform3fv(at('uTone'), p.tone ?? PLAIN)
        gl.uniform1i(at('uTrailN'), trail.count)
        gl.uniform1f(at('uOrb'), trail.orb ?? 0)
        if (trail.count) gl.uniform4fv(at('uTrail'), trail.data, 0, trail.count * 4)
      }

      for (const p of pictures) {
        gl.bindTexture(gl.TEXTURE_2D, p.texture)
        if (p.fill < 1) {
          const gw = Math.max(1, Math.floor(p.w / cell))
          const gh = Math.max(1, Math.floor(p.h / cell))
          gl.useProgram(grains.prog)
          common(p, grains.at)
          gl.uniform2i(grains.at('uGrid'), gw, gh)
          gl.uniform1f(grains.at('uForm'), p.form)
          const r = p.route
          gl.uniform1i(grains.at('uRoute'), r.kind === 'ink' ? 0 : r.kind === 'frames' ? 1 : 2)
          if (r.kind === 'frames') {
            const [f, s] = r.frames
            gl.uniform4fv(grains.at('uFrames'), [f.x, f.y, f.w, f.h, s.x, s.y, s.w, s.h])
            gl.uniform2f(grains.at('uHold'), f.hold, s.hold)
          } else if (r.kind === 'place') {
            gl.uniform4f(grains.at('uOther'), r.x, r.y, r.w, r.h)
          }
          gl.uniform1f(grains.at('uInk'), p.ink ? 1 : 0)
          gl.uniform1f(grains.at('uTime'), time)
          gl.drawArrays(gl.POINTS, 0, gw * gh)
        }
        if (p.fill > 0) {
          gl.useProgram(pics.prog)
          common(p, pics.at)
          gl.uniform1f(pics.at('uPad'), 80)
          gl.uniform1f(pics.at('uFill'), p.fill)
          gl.uniform3f(pics.at('uShadow'), p.shadow.y, p.shadow.blur, p.shadow.a)
          gl.uniform1f(pics.at('uDots'), p.onPage === 'dots' ? 1 : 0)
          gl.uniform1f(pics.at('uCoarse'), p.onPage ? 0 : 1)
          gl.uniform1f(pics.at('uEdge'), p.onPage ? 0 : p.ink ? 0.92 : 0.25)
          gl.uniform1f(pics.at('uDim'), p.dim ?? 0)
          gl.uniform1f(pics.at('uPrint'), p.print ? 1 : 0)
          gl.uniform1f(pics.at('uFar'), p.far ?? 0)
          gl.uniform2f(pics.at('uFarFrom'), FAR[0], FAR[1])
          gl.uniform4f(pics.at('uBare'), p.print?.x ?? 0, p.print?.y ?? 0, p.print?.r ?? 0, p.print?.kept ?? 0)
          const mesh = trail.orb ? MESH : 1
          gl.uniform1i(pics.at('uMesh'), mesh)
          gl.drawArrays(gl.TRIANGLES, 0, mesh * mesh * 6)
        }
      }

      if (!outlines.length) return
      gl.useProgram(lines.prog)
      gl.uniform2f(lines.at('uRes'), W, H)
      gl.uniform1f(lines.at('uDpr'), D)
      gl.uniform1i(lines.at('uTrailN'), trail.count)
      if (trail.count) gl.uniform4fv(lines.at('uTrail'), trail.data, 0, trail.count * 4)
      for (const f of outlines) {
        gl.uniform2f(lines.at('uCentre'), f.x, f.y)
        gl.uniform2f(lines.at('uSize'), f.w, f.h)
        gl.uniform1f(lines.at('uAlpha'), f.alpha)
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 4)
      }
    },
    dispose() {
      textures.forEach((t) => gl.deleteTexture(t))
      gl.deleteProgram(grains.prog)
      gl.deleteProgram(pics.prog)
      gl.deleteProgram(lines.prog)
      gl.deleteVertexArray(vao)
    },
  }
}
