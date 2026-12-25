// campScene.ts — the camp at night, printed in the site's dither
//
// One canvas with a pixel to a dot, so a dot is lit or it isn't. The art
// (/public/animation/camp, made with PixelLab) is only read as light and shade:
// each piece is lit by the moon and by the fire, which flickers, and printed
// through the 8×8 Bayer matrix from the back forwards. The fire alone is in
// colour: its frames are a map of heat, which rises, tears and is printed in
// three tones of flame, with a little red and cyan coming away at its edges. Nothing is drawn behind the words.
import type { Shade } from '../about/Dogs'
import { TRAIL_MAX, type Trail } from '../about/wallScene'
import { DOT } from '../style/dither'
import { FORM } from './arrival'
import type { Camp, Piece, Spot } from './campLayout'

const FRAMES = 8
const FIRE_FPS = 7
const SPARKS = 160
const STREAK = { FIRST_S: 2.5, EVERY_S: [5, 11], LASTS_S: 0.95 } // shooting stars, once the page is there
const PIECES: Piece[] = ['mountain', 'line', 'pineA', 'pineB', 'tent', 'fire']
// moon and fire: how much of each light it takes. reach: how far the fire's carries,
// in dots. con: contrast. key: dots of dark round it, against what is behind.
// depth: how far it moves with the cursor.
const LOOK: Record<Piece, { moon: number; fire: number; reach: number; con: number; key: number; depth: number; deep: number }> = {
  mountain: { moon: 0.68, fire: 0, reach: 1, con: 1.5, key: 0, depth: 0.2, deep: 60 },
  line: { moon: 0.42, fire: 0.9, reach: 80, con: 1.8, key: 1, depth: 0.45, deep: 40 },
  pineA: { moon: 0.55, fire: 1.7, reach: 170, con: 1.9, key: 2, depth: 0.8, deep: 20 },
  pineB: { moon: 0.52, fire: 1.7, reach: 170, con: 1.9, key: 2, depth: 0.65, deep: 20 },
  tent: { moon: 0.3, fire: 1.55, reach: 170, con: 1.3, key: 2, depth: 0.9, deep: 22 },
  fire: { moon: 0, fire: 0, reach: 1, con: 1, key: 1, depth: 1, deep: 0 },
}

const COMMON = `
uniform vec2 uRes;      // dots
uniform vec2 uLight;    // the fire
uniform float uPower;   // of its light, now
uniform float uTime;
uniform float uK;       // of the page's arrival
uniform float uScale;
uniform float uGround;
uniform vec4 uWords;    // kept clear: left, top, right, bottom
uniform vec4 uTrail[${TRAIL_MAX}];
uniform int uTrailN;
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer8(vec2 a) { a = mod(floor(a), 8.0); return bayer2(a * 0.25) * 0.0625 + bayer2(a * 0.5) * 0.25 + bayer2(a) + 0.0078; }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// How far the cursor has pulled the picture at p, in dots.
vec2 pull(vec2 p) {
  vec2 d = vec2(0.0);
  for (int i = 0; i < uTrailN; i++) {
    vec2 r = (p - uTrail[i].xy) / 46.0;
    d += uTrail[i].zw * exp(-dot(r, r) * 2.0);
  }
  return d / (1.0 + length(d) / 13.0);
}
// How much of the camp is there at p, 0 loose dots .. 1: from the ground up (arrival.ts).
float formAt(vec2 p) { return clamp((uK - ${FORM.FROM} - ${FORM.UP} * clamp(1.0 - p.y / uGround, 0.0, 1.0)) / ${FORM.LEN}, 0.0, 1.0); }
vec2 here() { return vec2(floor(gl_FragCoord.x), uRes.y - 1.0 - floor(gl_FragCoord.y)); }
bool kept(vec2 p) { // the words' part of the sky, with a ragged edge
  vec2 q = max(max(uWords.xy - p, p - uWords.zw), 0.0);
  return length(q) < 10.0 * hash(p + 3.0);
}
const vec3 BONE = vec3(0.933, 0.925, 0.906);
const vec3 DARK = vec3(0.031, 0.031, 0.035);
// The colour of a lit dot: the moon's, or the fire's, by whose light it mostly is.
vec3 lightOf(float moon, float fire) {
  return mix(BONE, vec3(1.0, 0.66, 0.31), smoothstep(0.25, 0.75, fire / max(moon + fire, 0.001)));
}
// 1 in the light of the fire .. 0 behind the tent, whose highest and nearest points these are.
uniform vec2 uRidge;
uniform vec2 uCorner;
// The dogs and their ball, in dots: x, feet, half as wide, height; and how much of each is there, and how far up in the air.
uniform vec4 uDogs[3];
uniform vec2 uThere[3];
// Their shadow on the ground, which is seen from low down: a dot further down is a good deal nearer.
float onGround(vec2 p) {
  float seen = 1.0;
  vec2 deep = vec2(1.0, 2.4), from = vec2(uLight.x, uGround + 2.0 * uScale) * deep;
  for (int i = 0; i < 3; i++) {
    vec4 g = uDogs[i];
    if (uThere[i].x <= 0.0) continue;
    vec2 at = vec2(g.x, g.y + uThere[i].y - 1.0) * deep, q = p * deep;
    vec2 ray = at - from;
    float far = max(length(ray), 1.0);
    ray /= far;
    float on = dot(q - from, ray), off = abs(dot(q - from, vec2(-ray.y, ray.x)));
    float past = max(0.0, on - far) / far;                               // in lengths from the fire to it
    float wide = g.z * 0.95 * (1.0 + 0.45 * min(past, 2.0));
    float soft = 2.0 + 11.0 * min(past, 4.0) * uScale;                      // the flames are wide: it blurs as it goes
    float dark = (1.0 - smoothstep(wide - soft, wide + soft, off)) * smoothstep(far - g.z * 0.5, far, on)
      * exp(-max(0.0, on - far) / (g.w * 3.2));
    vec2 under = (q - at) / vec2(g.z * 1.1, g.z * 0.9);
    dark *= 0.45 + 0.55 * smoothstep(12.0, 60.0, far / uScale);           // close by, the flames reach round it
    dark = max(dark, 0.9 * (1.0 - smoothstep(0.5, 1.1, length(under))));  // and right beneath it
    seen *= 1.0 - 0.92 * dark * uThere[i].x * exp(-uThere[i].y / 26.0);
  }
  return seen;
}
// And on what stands behind them.
float onThings(vec2 p) {
  float seen = 1.0;
  for (int i = 0; i < 3; i++) {
    vec4 g = uDogs[i];
    float side = sign(g.x - uLight.x), reach = (p.x - uLight.x) * side, near = (g.x - uLight.x) * side;
    if (uThere[i].x <= 0.0 || near < g.z || reach < near) continue;
    float y = uLight.y + (p.y - uLight.y) * near / reach; // where the light on its way to p passes the dog
    float soft = 3.0 + 7.0 * (reach - near) / near;
    seen *= 1.0 - 0.75 * uThere[i].x * smoothstep(g.y - g.w - soft, g.y - g.w + soft, y) * (1.0 - smoothstep(g.y - soft, g.y + soft, y));
  }
  return seen;
}
float past(vec2 p, vec2 edge, vec2 from) { // how far p is under the ray that just clears the edge
  vec2 ray = edge - from;
  return p.y - (from.y + ray.y / max(ray.x, 1.0) * (p.x - from.x));
}
`
const QUAD = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform vec4 uBox;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 p = (uBox.xy - 24.0 + c * (uBox.zw + 48.0)) / uRes * 2.0 - 1.0;
  gl_Position = vec4(p.x, -p.y, 0.0, 1.0);
}`
const HEAD = `#version 300 es
precision highp float;
precision highp int;
uniform vec4 uBox;
out vec4 o;
${COMMON}`

const PIECE = `${HEAD}
uniform sampler2D uArt;
uniform vec4 uLook;     // moon, fire, reach, contrast
uniform float uKey;
uniform float uFlip;
uniform vec2 uShift;
uniform float uDeep;    // how far in front of it the fire is
uniform float uShade;   // 1: it can be in the tent's shadow
vec4 art(vec2 p) {
  vec2 uv = (p - uBox.xy + 0.5) / uBox.zw;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0);
  if (uFlip > 0.5) uv.x = 1.0 - uv.x;
  return textureLod(uArt, uv, max(0.0, log2(float(textureSize(uArt, 0).x) / uBox.z)));
}
// The light on the surface at p: the moon's, and the fire's on what faces it.
vec2 lit(vec2 p) {
  vec4 t = art(p);
  if (t.a < 0.5) return vec2(0.0);
  t.rgb /= t.a;
  float l = clamp((t.r - 0.5) * uLook.w + 0.5, 0.0, 1.0);
  vec3 n = vec3(t.gb * 2.0 - 1.0, 0.0);
  if (uFlip > 0.5) n.x = -n.x;
  n.z = sqrt(max(0.0, 1.0 - dot(n.xy, n.xy)));
  vec3 to = vec3(uLight.x - p.x, p.y - uLight.y, uDeep * uScale);
  float far = length(to) / (uLook.z * uScale);
  float facing = max(0.0, dot(n, to / length(to)));
  float seen = uShade > 0.5 && p.x > uRidge.x ? smoothstep(10.0, -14.0, past(p, uRidge, uLight)) : 1.0;
  if (uDeep < 30.0) seen *= onThings(p);
  return vec2(uLook.x * l * (0.45 + 0.75 * max(0.0, dot(n, vec3(0.55, 0.6, 0.58)))),
              uLook.y * mix(0.3, l, 0.85) * facing * seen * min(uPower, 1.6) / (1.0 + far * far * 1.6));
}
void main() {
  vec2 p = here();
  if (kept(p)) discard;
  float loose = 1.0 - formAt(p);
  if (hash(p * 1.7 + 9.0) < loose * 1.02) discard;
  vec2 q = p - uShift;
  q += (vec2(noise(p / 26.0), noise(p / 26.0 + 40.0)) - 0.5) * loose * 30.0;
  vec2 d = pull(p);
  q -= d;
  if (art(q).a < 0.5) {
    bool near = false;
    if (uKey > 0.0) for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7854;
      near = near || art(q + vec2(cos(a), sin(a)) * uKey).a > 0.5;
    }
    if (!near) discard;
    o = vec4(DARK, 1.0);
    return;
  }
  float t = bayer8(p);
  vec2 a = lit(q - d * 0.35), b = lit(q + d * 0.35);
  float r = a.x + a.y, c = b.x + b.y;
  o = vec4(mix(DARK, lightOf(a.x + b.x, a.y + b.y), vec3(step(t, r), step(t, c), step(t, c))), 1.0);
}`

// Behind everything: the stars and the moon.
const SKY = `${HEAD}
uniform vec3 uMoon;
uniform vec4 uStreak;   // a shooting star: its head, and the way it goes
uniform vec2 uTail;     // how long, how bright
void main() {
  vec2 p = here();
  if (kept(p) || hash(p + 5.0) > formAt(p)) discard;
  vec2 q = p - pull(p) * 0.6;
  float r = uMoon.z;
  if (length(q - uMoon.xy) < r && length(q - uMoon.xy + vec2(0.42, 0.24) * r) > 0.94 * r) { o = vec4(BONE, 1.0); return; }
  if (length(q - uMoon.xy) < r) discard;
  if (uTail.y > 0.0) {
    vec2 to = q - uStreak.xy;
    float behind = -dot(to, uStreak.zw), off = dot(to, vec2(-uStreak.w, uStreak.z));
    float v = behind < -1.0 ? 0.0 : uTail.y * pow(clamp(1.0 - behind / uTail.x, 0.0, 1.0), 1.4);
    if (abs(off) < 0.95 && v > bayer8(p) * 0.8) { o = vec4(BONE, 1.0); return; }
    if (abs(off) < 2.0 && v * 0.42 > bayer8(p)) { o = vec4(off < 0.0 ? vec3(1.0, 0.165, 0.24) : vec3(0.0, 0.784, 0.94), 1.0); return; }
  }
  vec2 cell = floor(q / 26.0);
  vec2 at = floor((cell + 0.1 + 0.8 * vec2(hash(cell), hash(cell + 7.0))) * 26.0);
  float kind = hash(cell + 21.0);
  if (kind > 0.62 || floor(q) != at) discard;
  float lit = kind < 0.12 ? 1.0 : 0.62 + 0.38 * sin(uTime * (0.5 + kind * 2.4) + kind * 60.0);
  o = vec4(mix(DARK, BONE, 0.3 + 0.7 * lit * (1.0 - kind * 0.6)), 1.0);
}`

// The ground, on to the lower edge, darker towards the visitor.
const GROUND = `${HEAD}
void main() {
  vec2 p = here();
  vec2 q = p - pull(p);
  float top = uGround - (16.0 - 4.0 * sin(q.x / 37.0) - 2.0 * sin(q.x / 11.0)) * uScale;
  if (q.y < top || hash(p * 1.3) > formAt(p)) discard;
  // A pool of light, wider than deep as it lies flat, and the moon's on the rest.
  vec2 away = (q - vec2(uLight.x, uGround)) * vec2(1.0, 2.4) / (78.0 * uScale);
  float seen = q.x > uCorner.x ? smoothstep(5.0, -5.0, -past(q, uCorner, vec2(uLight.x, uGround + 4.0 * uScale))) : 1.0;
  float fire = 0.72 * min(uPower, 1.5) * exp(-dot(away, away) * 0.9) * seen;
  float dogs = onGround(q);
  fire *= dogs;
  float moon = 0.1 * (0.35 + 0.65 * dogs) * clamp((uRes.y + 6.0 - q.y) / (uRes.y - uGround + 6.0), 0.0, 1.0);
  o = vec4(moon + fire > bayer8(p) ? lightOf(moon, fire) : DARK, 1.0);
}`

// The logs, and the flames over them.
const FIRE = `${HEAD}
uniform sampler2D uArt;
uniform float uLit;     // 0 cold .. 1
uniform float uFlare;
uniform float uBeat;    // which frame, and how far to the next
const float LOGS = ${(74 / 112).toFixed(4)}; // where the flames come out from between them
vec4 at(vec2 uv, float n) {
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0);
  return textureLod(uArt, vec2((clamp(uv.x, 0.006, 0.994) + mod(n, ${FRAMES}.0)) / ${FRAMES}.0, uv.y), 0.0);
}
// The heat at p, 0..1.
float heatAt(vec2 q) {
  vec2 uv = (q - uBox.xy + 0.5) / uBox.zw;
  if (uLit < 0.02 || uv.y > 0.8) return 0.0;
  float high = clamp((0.78 - uv.y) / 0.78, 0.0, 1.0); // up the flames
  float grow = uLit * (1.0 + 0.32 * uFlare);
  vec2 f = vec2(uv.x, 0.78 - (0.78 - uv.y) / max(grow, 0.02));
  // The air it burns in: it sways at the tips, and is torn from below upwards.
  float s = uTime * 1.6;
  f.x += (noise(vec2(uv.y * 3.0 + s, 4.0)) - 0.5) * 0.24 * high + (noise(vec2(uv.y * 9.0 + s * 2.2, uv.x * 5.0)) - 0.5) * 0.12 * high;
  float n = floor(uBeat);
  float heat = mix(at(f, n).r, at(f, n + 1.0).r, smoothstep(0.0, 1.0, uBeat - n));
  heat -= noise(vec2(uv.x * 11.0, uv.y * 8.0 + s * 2.6)) * high * 0.75;
  return clamp(heat * (1.0 + 0.2 * uFlare), 0.0, 1.0);
}
void main() {
  vec2 p = here();
  vec2 d = pull(p);
  vec2 q = p - d;
  vec2 uv = (q - uBox.xy + 0.5) / uBox.zw;
  float t = bayer8(p);
  // Three tones, each breaking into the next dot by dot, and the last into the night.
  float v = heatAt(q) * 3.05;
  float tone = floor(v) + step(t, fract(v));
  // Red and cyan part from it, further up and as it flickers, and with the cursor.
  float up = clamp((0.78 - uv.y) / 0.78, 0.0, 1.0);
  vec2 s = vec2((noise(vec2(uv.y * 5.0 - uTime * 2.4, uTime * 0.8)) - 0.5) * 9.0 * up * (1.0 + uFlare), 0.0) * uScale + d * 0.4;
  s.x += (s.x < 0.0 ? -1.0 : 1.0) * 1.1 * up * uScale;
  if (tone < 0.5) {
    bool red = heatAt(q - s) * 2.2 > t, cyan = heatAt(q + s) * 2.2 > t;
    if (red != cyan) { o = vec4(red ? vec3(1.0, 0.165, 0.24) : vec3(0.0, 0.784, 0.94), 1.0); return; }
  }
  if (tone > 0.5) {
    o = vec4(tone > 2.5 ? vec3(1.0, 0.94, 0.78) : tone > 1.5 ? vec3(1.0, 0.6, 0.2) : vec3(0.86, 0.25, 0.06), 1.0);
    return;
  }
  if (uv.y < LOGS || hash(p * 1.7 + 9.0) < 1.0 - formAt(p)) discard;
  ivec2 size = textureSize(uArt, 0) / ivec2(${FRAMES}, 1);
  vec4 log = texelFetch(uArt, clamp(ivec2(uv * vec2(size)), ivec2(0), size - 1), 0);
  if (log.b < 0.4) discard;
  if (log.g > 0.92 && uLit > t) { o = vec4(1.0, 0.6, 0.2, 1.0); return; } // the cracks under the flames
  // The edge of each log towards the flames: a clean line in their colours, that
  // only breaks up where the light gives out. The rest is all but dark.
  float rim = clamp((log.b - 0.56) / 0.44, 0.0, 1.0) * min(1.3, uPower);
  float rung = rim + (t - 0.5) * 0.3;
  if (rung > 0.2) { o = vec4(rung > 0.78 ? vec3(1.0, 0.82, 0.48) : rung > 0.45 ? vec3(1.0, 0.6, 0.2) : vec3(0.86, 0.25, 0.06), 1.0); return; }
  o = vec4(log.g * mix(0.8, 0.62, uLit) > t ? BONE : DARK, 1.0);
}`

const DOTS_VERT = `#version 300 es
precision highp float;
uniform vec2 uRes;
layout(location = 0) in vec4 aDot; // x, y, tone, size
out float vTone;
void main() {
  gl_Position = vec4((floor(aDot.x) + 0.5) / uRes.x * 2.0 - 1.0, 1.0 - (floor(aDot.y) + 0.5) / uRes.y * 2.0, 0.0, 1.0);
  gl_PointSize = aDot.w;
  vTone = aDot.z;
}`
const DOTS_FRAG = `#version 300 es
precision highp float;
in float vTone;
out vec4 o;
void main() { o = vec4(vTone > 2.5 ? vec3(1.0, 0.94, 0.78) : vTone > 1.5 ? vec3(1.0, 0.6, 0.2) : vTone > 0.5 ? vec3(0.86, 0.25, 0.06) : vec3(0.3, 0.3, 0.32), 1.0); }`

interface Spark { x: number; y: number; vx: number; vy: number; age: number; life: number; smoke: boolean; seed: number }

export interface CampFrame {
  camp: Camp
  /** 0..1 as the page arrives (arrival.ts), and how lit the fire is. */
  k: number
  lit: number
  trail: Trail
  /** The words' box, in dots. */
  words: { x0: number; y0: number; x1: number; y1: number }
  /** The cursor from the middle, -1..1. */
  lean: { x: number; y: number }
  time: number
  dt: number
  still: boolean
  /** The dogs and their ball. */
  shades: Shade[]
}
export interface CampScene {
  ready: Promise<void>
  draw: (f: CampFrame) => void
  /** Sparks from the fire, `n` of them; and it burns up for a moment. */
  flare: (n: number, up: number) => void
  /** Every dot of the finished camp, unlit, in css px from the ground up. Null until the art is there. */
  dots: (f: CampFrame) => Float32Array | null
  /** How bright the fire is just now, about 0..1, more when it flares. */
  power: () => number
  dispose: () => void
}

/** Null when WebGL2 is unavailable. */
export function createCampScene(canvas: HTMLCanvasElement): CampScene | null {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true })
  if (!gl || gl.isContextLost()) return null
  const build = (vert: string, frag: string) => {
    const prog = gl.createProgram()!
    for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error('[campScene]', gl.getShaderInfoLog(s)); return null }
      gl.attachShader(prog, s)
      gl.deleteShader(s)
    }
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error('[campScene]', gl.getProgramInfoLog(prog)); return null }
    const seen = new Map<string, WebGLUniformLocation | null>()
    return { prog, at: (n: string) => { if (!seen.has(n)) seen.set(n, gl.getUniformLocation(prog, n)); return seen.get(n)! } }
  }
  const progs = { sky: build(QUAD, SKY), piece: build(QUAD, PIECE), ground: build(QUAD, GROUND), fire: build(QUAD, FIRE), dots: build(DOTS_VERT, DOTS_FRAG) }
  if (Object.values(progs).some((p) => !p)) return null
  type Prog = NonNullable<ReturnType<typeof build>>
  const { sky, piece, ground, fire, dots } = progs as Record<keyof typeof progs, Prog>

  const vao = gl.createVertexArray()
  const dotVao = gl.createVertexArray()
  const buffer = gl.createBuffer()
  const data = new Float32Array(SPARKS * 4)
  gl.bindVertexArray(dotVao)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0)

  const textures = new Map<Piece, WebGLTexture>()
  let gone = false
  const ready = Promise.all(PIECES.map(async (name) => {
    const img = new Image()
    img.src = `/animation/camp/${name}.png`
    await img.decode()
    if (gone) return
    const tex = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, name === 'fire' ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE)
    textures.set(name, tex)
  })).then(() => {})

  let sparks: Spark[] = []
  let owed = 0
  let burst = 0
  let up = 0
  let power = 0
  let streakIn = STREAK.FIRST_S
  let streak: { x: number; y: number; dx: number; dy: number; far: number; tail: number; age: number } | null = null
  const dogs = new Float32Array(12)
  const there = new Float32Array(6)
  const spark = (c: Camp, smoke: boolean, hard: number): Spark => ({
    x: c.light.x + (Math.random() - 0.5) * c.fire.w * (smoke ? 0.2 : 0.4),
    y: c.light.y - (smoke ? c.fire.h * 0.5 : Math.random() * c.fire.h * 0.25),
    vx: (Math.random() - 0.5) * (smoke ? 4 : 16 + 90 * hard) * c.scale,
    vy: -(smoke ? 12 + Math.random() * 8 : 26 + Math.random() * 34 + Math.random() * 90 * hard) * c.scale,
    age: 0, life: smoke ? 4 + Math.random() * 3 : 0.8 + Math.random() * (1.5 + hard), smoke, seed: Math.random() * 9,
  })

  const scene: CampScene = {
    ready,
    flare(n, more) { burst += n; up = Math.min(1.3, up + more) },
    dots(f) {
      if (gone || textures.size < PIECES.length) return null
      scene.draw({ ...f, k: 1, lit: 0, still: true, shades: f.shades.map((d) => ({ ...d, solid: 0 })), trail: { data: f.trail.data, count: 0 }, lean: { x: 0, y: 0 } })
      const { w, h } = f.camp
      const seen = new Uint8Array(w * h * 4)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, seen)
      const out: number[] = []
      for (let row = 0; row < h; row++) for (let x = 0; x < w; x++) if (seen[(row * w + x) * 4] > 60) out.push((x + 0.5) * DOT, (h - 1 - row + 0.5) * DOT)
      return new Float32Array(out)
    },
    power: () => power,
    draw(f) {
      const { camp: c, k, lit, still } = f
      if (gone || gl.isContextLost()) return
      if (canvas.width !== c.w || canvas.height !== c.h) { canvas.width = c.w; canvas.height = c.h }
      gl.viewport(0, 0, c.w, c.h)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      if (textures.size < PIECES.length) return
      up *= Math.exp(-f.dt * 2.1)
      const time = still ? 2 : f.time
      const flicker = still ? 0.95 : 0.86 + 0.09 * Math.sin(time * 7.3) * Math.sin(time * 3.1) + 0.05 * Math.sin(time * 17) + 0.07 * Math.sin(time * 1.3)
      power = lit * (flicker + up * 1.1)

      f.shades.slice(0, 3).forEach((d, i) => {
        dogs.set([d.x / DOT, d.y / DOT, d.half / DOT, d.tall / DOT], i * 4)
        there.set([d.solid, d.lift / DOT], i * 2)
      })
      const tent = c.spots.find((s) => s.art === 'tent')!
      const start = (p: Prog, box: readonly number[]) => {
        gl.useProgram(p.prog)
        gl.uniform2f(p.at('uRes'), c.w, c.h)
        gl.uniform4f(p.at('uBox'), box[0], box[1], box[2], box[3])
        gl.uniform2f(p.at('uLight'), c.light.x, c.light.y)
        gl.uniform1f(p.at('uPower'), power)
        gl.uniform1f(p.at('uTime'), time)
        gl.uniform1f(p.at('uK'), k)
        gl.uniform1f(p.at('uScale'), c.scale)
        gl.uniform1f(p.at('uGround'), c.ground)
        gl.uniform4fv(p.at('uDogs'), dogs)
        gl.uniform2fv(p.at('uThere'), there)
        gl.uniform2f(p.at('uRidge'), tent.x + tent.w * (109 / 168), tent.y + tent.h * (25 / 112))
        gl.uniform2f(p.at('uCorner'), tent.x + tent.w * (80 / 168), tent.y + tent.h * (89 / 112))
        gl.uniform4f(p.at('uWords'), f.words.x0, f.words.y0, f.words.x1, f.words.y1)
        gl.uniform4fv(p.at('uTrail'), f.trail.data)
        gl.uniform1i(p.at('uTrailN'), f.trail.count)
      }
      const quad = () => gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      const put = (s: Spot) => {
        const look = LOOK[s.art]
        start(piece, [s.x, s.y, s.w, s.h])
        gl.uniform4f(piece.at('uLook'), look.moon, look.fire, look.reach, look.con)
        gl.uniform1f(piece.at('uKey'), look.key)
        gl.uniform1f(piece.at('uDeep'), look.deep)
        gl.uniform1f(piece.at('uShade'), s.art.startsWith('pine') ? 1 : 0)
        gl.uniform1f(piece.at('uFlip'), s.flip ? 1 : 0)
        gl.uniform2f(piece.at('uShift'), Math.round(-f.lean.x * look.depth * 5), Math.round(-f.lean.y * look.depth * 1.5))
        gl.bindTexture(gl.TEXTURE_2D, textures.get(s.art)!)
        quad()
      }
      gl.bindVertexArray(vao)
      start(sky, [0, 0, c.w, c.ground - 20])
      if (still || k < 0.97) { streak = null; streakIn = STREAK.FIRST_S }
      else if (streak) { if ((streak.age += f.dt / STREAK.LASTS_S) >= 1) streak = null }
      else if ((streakIn -= f.dt) <= 0) {
        // Across the open sky, mostly down to the left, the way the mountain falls.
        const left = Math.random() < 0.7
        const slope = 0.3 + Math.random() * 0.3
        streak = {
          x: c.w * (left ? 0.5 + Math.random() * 0.45 : 0.3 + Math.random() * 0.25), y: c.ground * (0.03 + Math.random() * 0.2),
          dx: Math.cos(slope) * (left ? -1 : 1), dy: Math.sin(slope),
          far: (150 + Math.random() * 110) * c.scale, tail: (45 + Math.random() * 35) * c.scale, age: 0,
        }
        streakIn = STREAK.EVERY_S[0] + Math.random() * (STREAK.EVERY_S[1] - STREAK.EVERY_S[0])
      }
      if (streak) {
        const gone = streak.far * (1 - (1 - streak.age) ** 1.6) // quick at first
        gl.uniform4f(sky.at('uStreak'), streak.x + streak.dx * gone, streak.y + streak.dy * gone, streak.dx, streak.dy)
        gl.uniform2f(sky.at('uTail'), Math.max(2, Math.min(gone, streak.tail)), Math.min(1, streak.age * 8, (1 - streak.age) * 2.5))
      } else gl.uniform2f(sky.at('uTail'), 1, 0)
      gl.uniform3f(sky.at('uMoon'), c.moon.x, c.moon.y, c.moon.r)
      quad()
      const back = c.spots.filter((s) => s.art === 'mountain' || s.art === 'line')
      back.forEach(put)
      start(ground, [0, c.ground - 24 * c.scale, c.w, c.h - c.ground + 24 * c.scale])
      quad()
      c.spots.filter((s) => !back.includes(s)).forEach(put)
      start(fire, [c.fire.x, c.fire.y, c.fire.w, c.fire.h])
      gl.uniform1f(fire.at('uLit'), lit)
      gl.uniform1f(fire.at('uFlare'), up)
      gl.uniform1f(fire.at('uBeat'), (time * FIRE_FPS) % FRAMES)
      gl.bindTexture(gl.TEXTURE_2D, textures.get('fire')!)
      quad()

      // Sparks, and a thread of smoke
      if (still) return
      if (lit < 0.5) { sparks = []; burst = 0; return }
      owed += f.dt
      while (owed > 0.22) { owed -= 0.22; if (sparks.length < SPARKS) sparks.push(spark(c, Math.random() < 0.45, 0)) }
      for (; burst > 0; burst--) if (sparks.length < SPARKS) sparks.push(spark(c, false, Math.min(1, up)))
      sparks = sparks.filter((s) => (s.age += f.dt) < s.life)
      sparks.forEach((s, i) => {
        s.vx += Math.sin(time * 3 + s.seed * 7) * 40 * f.dt * c.scale
        s.vx *= Math.exp(-f.dt * 1.1)
        s.vy *= Math.exp(-f.dt * 0.5)
        s.x += s.vx * f.dt
        s.y += s.vy * f.dt
        const left = 1 - s.age / s.life
        data.set([s.x, s.y, s.smoke ? 0 : left > 0.75 ? 3 : left > 0.35 ? 2 : 1, 1], i * 4)
      })
      if (!sparks.length) return
      gl.useProgram(dots.prog)
      gl.uniform2f(dots.at('uRes'), c.w, c.h)
      gl.bindVertexArray(dotVao)
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data)
      gl.drawArrays(gl.POINTS, 0, sparks.length)
    },
    dispose() {
      gone = true
      for (const t of textures.values()) gl.deleteTexture(t)
      for (const p of Object.values(progs)) gl.deleteProgram(p!.prog)
      gl.deleteBuffer(buffer)
      gl.deleteVertexArray(vao)
      gl.deleteVertexArray(dotVao)
    },
  }
  return scene
}

/** The cursor's trail in dots, from one in css px. */
export function inDots(from: Trail, to: Trail) {
  for (let i = 0; i < from.count * 4; i++) to.data[i] = from.data[i] / DOT
  to.count = from.count
}
