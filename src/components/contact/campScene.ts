// campScene.ts — the camp, printed in the site's dither, under New York's sky (campSky.ts)
//
// One canvas with a pixel to a dot, so a dot is lit or it isn't. The art
// (/public/animation/camp, made with PixelLab) is only read as light and shade:
// each piece is lit by the moon and by the fire, which flickers, and printed
// through the 8×8 Bayer matrix from the back forwards. The fire alone is in
// colour: its frames are a map of heat, which rises, tears and is printed in
// three tones of flame, with a little orange and blue coming away at its edges. By night
// the dots are light on dark; by day they are ink on paper, in the colours the sun's height
// gives them (lookAt in campSky.ts), and the paper isn't drawn here but comes through
// (FluidGradient.tsx). In between, the one is laid over the other by degrees.
import type { Shade } from '../about/Dogs'
import { GRADIENT } from '../gradient/gradientConfig'
import { pulseSignal } from '../gradient/pulseSignal'
import { TRAIL_MAX, type Trail } from '../about/wallScene'
import { DOT } from '../style/dither'
import { FORM } from './arrival'
import { ART, CREST, type Camp, type Cloud, type Piece, type Spot } from './campLayout'
import type { CampSky, Look } from './campSky'
import { acrossAt, createDraught, DRAUGHT_CELL, sheetOf, type Draught, type Sheet } from './clouds'
import { MOST_DOTS, moveStars, starDots, starsFor, type Star } from './stars'

const FRAMES = 8
const OVER = { S: 0.22, GROW: 0.07 } // the moon under the cursor: seconds to answer, and how much larger
const RIPPLED = 60 // dots that a ripple can push a cloud out of its box
const LINES = 16 // of words, at most, that the stars fade towards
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

// By day each is printed in an ink on a paler one, without a line round it: how far along
// the look's colours those are, 0 dark, 1 mid, 2 pale, 3 paper.
const INKS: Record<Piece, [number, number]> = { mountain: [1.25, 3], line: [0.75, 1.9], pineA: [0, 1.35], pineB: [0.15, 1.45], tent: [0.8, 2.5], fire: [0, 1] }

/** What casts a shadow on the ground. */
const CASTS: Piece[] = ['tent', 'pineA', 'pineB']
/** The row of a pine at which its trunk goes over into roots: those lie on the ground, and shade nothing. */
const TRUNK = 284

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
uniform float uDay;     // of the day's print over the night's, 0..1 (campSky.ts)
uniform float uEve;     // of the fire's light that shows
uniform vec3 uInks[6];  // the day's colours: dark, mid, pale, paper, and the sky's at the top and at the horizon
uniform vec3 uSun;      // the way to it, or to the moon: right, up, towards us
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
// How far a ripple pushes the sky at p, in dots: the same one, as it passes, as pulseAt in gradient/three/shaders.ts.
uniform vec4 uPulses[3];
vec2 ripple(vec2 p) {
  vec2 uv = vec2(p.x, uRes.y - p.y) / uRes, aspect = vec2(uRes.x / uRes.y, 1.0), sum = vec2(0.0);
  for (int i = 0; i < 3; i++) {
    vec4 u = uPulses[i];
    if (u.w <= 0.0) continue;
    vec2 d = (uv - u.xy) * aspect;
    float dist = length(d), k = 1.0 - pow(1.0 - u.z, 1.5);
    float x = (dist - k * (length(aspect) + 0.4)) / (0.08 + 0.08 * k);
    float amp = u.w * pow(1.0 - u.z, 0.8) * smoothstep(0.0, 0.05, u.z) * smoothstep(0.0, 0.06, dist);
    sum += d / max(dist, 0.001) * (x > 0.0 ? exp(-x * x) : cos(x * 1.7) * exp(x * 0.42)) * amp * min(aspect.x, 1.0);
  }
  return vec2(sum.x, -sum.y) * uRes.y * ${GRADIENT.PULSE_PUSH};
}
const vec3 WARM = vec3(1.0, 0.44, 0.19);
const vec3 COOL = vec3(0.36, 0.57, 1.0);
// How much of the camp is there at p, 0 loose dots .. 1: from the ground up (arrival.ts).
float formAt(vec2 p) { return clamp((uK - ${FORM.FROM} - ${FORM.UP} * clamp(1.0 - p.y / uGround, 0.0, 1.0)) / ${FORM.LEN}, 0.0, 1.0); }
// The words themselves, line by line: 0 on them .. 1 well clear. Stars and clouds fade towards them.
uniform vec4 uText[${LINES}];
uniform int uTextN;
float offText(vec2 p) {
  float off = 1e3;
  for (int i = 0; i < uTextN; i++) off = min(off, length(max(max(uText[i].xy - p, p - uText[i].zw), 0.0)));
  return off;
}
float clearOf(vec2 p) { return smoothstep(2.0, 46.0, offText(p)); }
// By day the sky opens round them as it does round a cloud: in billows, not in a box.
float openOf(vec2 p) {
  float puff = abs(noise(p / 34.0 + 3.0) - 0.5) * 1.3 + abs(noise(p / 13.0 + 8.0) - 0.5) * 0.6;
  return smoothstep(5.0, 40.0, offText(p) - 34.0 * puff);
}
bool kept(vec2 p) { // the words' part of the sky, with a ragged edge
  vec2 q = max(max(uWords.xy - p, p - uWords.zw), 0.0);
  return length(q) < 10.0 * hash(p + 3.0);
}
// One of the day's inks, 0 the darkest .. 3 the paper.
vec3 inkAt(float n) { return n < 1.0 ? mix(uInks[0], uInks[1], n) : n < 2.0 ? mix(uInks[1], uInks[2], n - 1.0) : mix(uInks[2], uInks[3], n - 2.0); }
const vec3 FLAME = vec3(1.0, 0.66, 0.31);
// The fire's light over a day's ink: a faint warmth at noon, more as the sun goes.
vec3 warmed(vec3 ink, float fire, float t) { return mix(ink, FLAME, mix(0.55, 0.85, uEve) * step(t, fire * mix(0.8, 1.0, uEve))); }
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
    dark *= uEve;                                                         // the fire casts none by day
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
${COMMON}
vec2 here() { return vec2(floor(gl_FragCoord.x), uRes.y - 1.0 - floor(gl_FragCoord.y)); }
`

const PIECE = `${HEAD}
uniform sampler2D uArt;
uniform vec4 uLook;     // moon, fire, reach, contrast
uniform float uKey;
uniform float uFlip;
uniform vec2 uShift;
uniform float uDeep;    // how far in front of it the fire is
uniform float uShade;   // 1: it can be in the tent's shadow
uniform float uSink;    // the last row that shows: roots go into the ground, not onto it
uniform float uPale;    // by day: how much paler it is for being far off
uniform vec2 uInked;    // and its two inks
vec4 art(vec2 p) {
  vec2 uv = (p - uBox.xy + 0.5) / uBox.zw;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0);
  if (uFlip > 0.5) uv.x = 1.0 - uv.x;
  return textureLod(uArt, uv, max(0.0, log2(float(textureSize(uArt, 0).x) / uBox.z)));
}
// The light on the surface at p: the moon's, the fire's on what faces it, the sun's, and where that is full.
vec4 lit(vec2 p) {
  vec4 t = art(p);
  if (t.a < 0.5) return vec4(0.0);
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
  float sky = max(0.0, dot(n, uSun));
  float moon = uLook.x * l * (0.45 + 0.75 * sky);
  // By day by its shape: from the side in the shade, over into the light, to where it faces the sun.
  float turned = smoothstep(0.3, 0.98, 0.5 + 0.5 * dot(n, uSun));
  float sun = mix(smoothstep(0.1, 0.86, mix(l, 1.0, 0.2) * mix(0.3, 1.2, turned)), 1.0, uPale * mix(0.5, 1.0, turned));
  float full = 0.8 * smoothstep(0.55, 1.0, turned) * smoothstep(0.12, 0.6, l);
  return vec4(moon,
              uLook.y * mix(0.3, l, 0.85) * facing * seen * min(uPower, 1.6) / (1.0 + far * far * 1.6), sun, full);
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
  if (q.y > uSink - 5.0 * uScale * noise(vec2(q.x / 3.5, 2.0))) discard;
  if (art(q).a < 0.5) {
    bool near = false;
    if (uKey > 0.0) for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7854;
      near = near || art(q + vec2(cos(a), sin(a)) * uKey).a > 0.5;
    }
    if (!near) discard;
    o = vec4(DARK, 1.0) * (1.0 - uDay);
    return;
  }
  float t = bayer8(p);
  vec4 a = lit(q - d * 0.35), b = lit(q + d * 0.35);
  float r = a.x + a.y, c = b.x + b.y;
  bool one = r > t, two = c > t;
  vec3 night = one && two ? lightOf(a.x + b.x, a.y + b.y) : one ? WARM : two ? COOL : DARK;
  vec3 day = mix(inkAt(uInked.x), inkAt(uInked.y), step(t, a.z));
  day = mix(day, inkAt(min(3.0, uInked.y + 0.7)), step(t, a.w)); // where it faces the sun
  day = warmed(day, a.y, t);
  o = vec4(mix(night, day, uDay), 1.0);
}`

// Behind everything: the sky and the moon.
const SKY = `${HEAD}
uniform vec3 uMoon;
uniform float uBare;    // 1: without the sky's dots
uniform vec4 uStreak;   // a shooting star: its head, and the way it goes
uniform vec2 uTail;     // how long, how bright
uniform float uPhase;   // the moon's: 0 new .. 0.5 full
uniform float uMoonly;  // 0 it is the sun .. 1 the moon
uniform float uOver;    // 0..1 as the cursor comes over it
bool moonAt(vec2 q, float t) {
  vec2 m = (q - uMoon.xy) / uMoon.z;
  if (dot(m, m) >= 1.0) return false;
  m = vec2(m.x * 0.94 - m.y * 0.34, m.x * 0.34 + m.y * 0.94);
  float edge = mix(-1.0, clamp(cos(uPhase * 6.2831853), -1.0, 0.86), uMoonly) * sqrt(max(0.0, 1.0 - m.y * m.y)); // a sliver even when it is new
  float seas = smoothstep(0.5, 0.72, noise(m * 2.3 + 14.0)) * 0.34 * uMoonly;
  return (uPhase < 0.5 ? m.x : -m.x) >= edge && seas <= t;
}
// White, and warmer the lower it is.
vec3 sunColour() { return mix(mix(uInks[3], vec3(1.0), 0.7), vec3(1.0, 0.8, 0.6), uEve); }
// By day: the dots of it, thinner towards the horizon, with a few streaks of high cloud.
vec4 dayAt(vec2 p, vec2 q, vec2 push, float t) {
  float down = clamp(p.y / (uGround - 30.0 * uScale), 0.0, 1.0);
  vec2 far = vec2(p.x - uTime * 1.2, p.y + p.x * 0.16) / uScale;
  float wisp = smoothstep(0.56, 0.86, noise(far / vec2(74.0, 9.0)) * 0.65 + noise(far / vec2(21.0, 3.4) + 9.0) * 0.35);
  float tone = mix(0.86, mix(0.1, 0.5, uEve), pow(down, 0.8)) - 0.5 * wisp * (1.0 - 0.6 * down);
  // Round the sun it thins out into the light, further when it is low, and under the cursor.
  float off = length(q - uMoon.xy) - uMoon.z, wide = uMoon.z * (2.2 + 1.6 * uEve + 1.0 * uOver);
  float halo = (1.0 - smoothstep(0.0, wide, off)) * (1.0 - uMoonly);
  tone *= 1.0 - 0.92 * halo;
  if (uBare > 0.5 || tone * openOf(p) + length(push) * 0.006 <= t) return vec4(0.0);
  return vec4(mix(mix(uInks[4], uInks[5], smoothstep(0.25, 0.95, down)), sunColour(), 0.55 * halo * uEve), 1.0);
}
vec4 nightAt(vec2 p, vec2 q, float t) {
  if (length(q - uMoon.xy) < uMoon.z) return vec4(0.0);
  if (uTail.y > 0.0) {
    vec2 to = q - uStreak.xy;
    float behind = -dot(to, uStreak.zw), off = dot(to, vec2(-uStreak.w, uStreak.z));
    float v = behind < -1.0 ? 0.0 : uTail.y * clearOf(p) * pow(clamp(1.0 - behind / uTail.x, 0.0, 1.0), 1.4);
    // Its head is a star, with four arms.
    float arm = max(abs(behind), abs(off)) / 8.0;
    if (abs(behind) * abs(off) < 3.0 * (1.0 - arm) && uTail.y * clearOf(p) * (1.0 - arm) > t * 0.7) return vec4(BONE, 1.0);
    if (abs(off) < 0.95 && v > t * 0.8) return vec4(BONE, 1.0);
    if (abs(off) < 2.0 && v * 0.42 > t) return vec4(off < 0.0 ? WARM : COOL, 1.0);
  }
  // Under the cursor it glows.
  float shine = clamp(1.0 - (length(q - uMoon.xy) - uMoon.z) / (uMoon.z * 2.4), 0.0, 1.0);
  return vec4(BONE, 1.0) * uOver * uMoonly * 0.42 * shine * shine * shine;
}
void main() {
  vec2 p = here();
  if (hash(p + 5.0) > formAt(p)) discard;
  vec2 push = ripple(p), q = p - pull(p) * 0.6 - push; // its colours part as it goes by
  float t = bayer8(p);
  o = vec4(0.0);
  // The sun, or the moon: one disc, that turns from the one into the other.
  vec2 s = push * 0.33;
  bool on = moonAt(q, t), red = moonAt(q + s, t), cyan = moonAt(q - s, t);
  if (uBare < 0.5 && (on || red || cyan)) {
    vec3 face = mix(sunColour(), BONE, uMoonly);
    o = vec4(on ? red == cyan ? face : mix(face, red ? WARM : COOL, 0.45) : red ? WARM : COOL, 1.0);
    return;
  }
  if (uDay < 1.0) o = nightAt(p, q, t);
  if (uDay > 0.0) o = mix(o, dayAt(p, q, push, t), uDay);
}`

// A cloud (clouds.ts), from its sheet, through the dither of the screen. Its white is the page's:
// it is cut out of the sky first, so the heading, which is behind it all, shows through.
const CLOUD = `${HEAD}
uniform sampler2D uArt;
uniform sampler2D uAir; // how far the cursor's draught has blown what is there
uniform vec2 uAt;       // the sheet's corner
uniform vec3 uDisc;
uniform float uCut;     // 1: cut it out, 0: print its shade
vec2 blown(vec2 p) { return texture(uAir, (p / ${DRAUGHT_CELL}.0 + 0.5) / vec2(textureSize(uAir, 0))).xy; }
void main() {
  vec2 p = here();
  if (hash(p + 5.0) > formAt(p)) discard;
  vec2 push = ripple(p), air = blown(p);
  // Its dots part where the air spreads and crowd where it is pressed, each a little by itself.
  float loose = min(1.0, length(air) / 6.0);
  float room = blown(p + vec2(4.0, 0.0)).x - blown(p - vec2(4.0, 0.0)).x + blown(p + vec2(0.0, 4.0)).y - blown(p - vec2(0.0, 4.0)).y;
  vec2 at = p - push - air * (1.0 + loose * 0.7 * (hash(p + 11.0) - 0.5)) + 0.5;
  vec2 uv = (at - uAt) / vec2(textureSize(uArt, 0));
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) discard;
  vec3 v = texture(uArt, uv).rgb;
  float t = mix(bayer8(p), hash(p + 23.0), 0.6 * loose);
  if (v.r <= bayer8(p)) discard;
  if (uCut > 0.5) { o = vec4(1.0 - 0.4 * step(length(p - uDisc.xy), uDisc.z)); return; } // the sun, or the moon, shines through a little
  float crowd = clamp(1.0 - room * 0.09, 0.15, 2.0);
  float torn = smoothstep(4.0, 22.0, length(push)) * 0.8;
  vec3 tint = hash(p) < 0.5 ? WARM : COOL;
  // By day its shade is printed, by night the moonlight on it.
  vec4 day = v.g * crowd > t ? vec4(mix(mix(uInks[1], uInks[4], 0.35), tint, torn), 1.0) : vec4(0.0);
  vec4 night = v.b * 0.62 * crowd > t ? vec4(mix(BONE, tint, torn), 1.0) * (0.34 + 0.3 * v.b) : vec4(0.0);
  o = mix(night, day, uDay) * clearOf(p);
}`

// The stars (stars.ts), a point to a dot: not by day, nor through the moon.
const STAR_VERT = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in vec4 aStar; // x, y, which kind, how bright along its tail
uniform vec3 uMoon;
out vec4 vCol;
${COMMON}
void main() {
  gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
  gl_PointSize = 1.0;
  vec2 at = aStar.xy;
  float kind = aStar.z;
  vec2 push = ripple(at);
  at += push;
  vec2 p = floor(at);
  // Some turn warm and some cool as it goes by.
  vec3 tint = mix(vec3(1.0), hash(aStar.xy + 3.0) < 0.5 ? WARM : COOL, smoothstep(4.0, 22.0, length(push)) * 0.8);
  float clear = clearOf(p);
  if (clear <= 0.0 || hash(p + 5.0) > formAt(p)) return;
  gl_Position = vec4((p + 0.5) / uRes * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
  gl_Position.x += 4.0;
  if (kind > 0.62 * (1.0 - 0.7 * uDay) || length(p - uMoon.xy) < uMoon.z) return;
  float lit = kind < 0.12 ? 1.0 : 0.62 + 0.38 * sin(uTime * (0.5 + kind * 2.4) + kind * 60.0);
  vCol = vec4(mix(DARK, BONE, (0.3 + 0.7 * lit * (1.0 - kind * 0.6)) * aStar.w) * tint, 1.0) * clear * (1.0 - uDay);
  gl_Position.x -= 4.0;
}`
const STAR_FRAG = `#version 300 es
precision highp float;
in vec4 vCol;
out vec4 o;
void main() { o = vCol; }`

// The ground, on to the lower edge, darker towards the visitor.
const GROUND = `${HEAD}
uniform sampler2D uCast1;
uniform sampler2D uCast2;
uniform vec4 uCasts[3];  // what stands on it: its box
uniform vec4 uCastAt[3]; // where its shadow starts, which way that leans, 1 if it is turned round, 1 if it is there
uniform float uLong;     // how long the shadows are, of the height of what casts them
uniform vec3 uLogs;      // the middle of the fire's foot, and half its width
// A pine.
float cover(int i, vec2 uv, float soft) {
  if (uv.x < -0.1 || uv.x > 1.1 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
  if (uCastAt[i].z > 0.5) uv.x = 1.0 - uv.x;
  float side = smoothstep(-0.1, 0.02, uv.x) * smoothstep(1.1, 0.98, uv.x);
  return side * (i == 1 ? textureLod(uCast1, uv, soft).a : textureLod(uCast2, uv, soft).a);
}
// Along the tent, in its art's px: where its cloth meets the ground, and the top of it. Its ropes and pegs shade nothing.
float hem(float x) { return x < 80.0 ? mix(79.0, 90.0, (x - 30.0) / 50.0) : mix(90.0, 82.0, (x - 80.0) / 58.0); }
float roof(float x) { return x < 57.0 ? mix(66.0, 28.0, (x - 29.0) / 28.0) : x < 110.0 ? 27.0 : mix(26.0, 70.0, (x - 110.0) / 28.0); }
// x: right against the tent, all along its hem. y: the shadow each throws, in its own shape, away from the light.
vec2 shadeOf(vec2 p) {
  vec2 dark = vec2(0.0);
  if (uCastAt[0].w > 0.5) {
    vec4 b = uCasts[0];
    float k = b.z / ${ART.tent.w}.0, lean = uCastAt[0].y;
    vec2 a = (p - b.xy) / k;
    if (uCastAt[0].z > 0.5) { a.x = ${ART.tent.w}.0 - a.x; lean = -lean; }
    float under = a.y - hem(clamp(a.x, 30.0, 138.0));
    dark.x = smoothstep(26.0, 33.0, a.x) * smoothstep(142.0, 135.0, a.x) * smoothstep(-6.0, -1.0, under) * (1.0 - smoothstep(0.0, 6.0, under));
    // What shades this stands on the hem a little to the side of it, as far as the light leans.
    float up = 0.0, x = a.x;
    for (int n = 0; n < 4; n++) { up = max(0.0, a.y - hem(clamp(x, 30.0, 138.0))) / uLong; x = a.x - lean * up; }
    float tall = hem(x) - roof(x), soft = 3.0 + 0.12 * up;
    if (under > -4.0) dark.y = smoothstep(30.0 - soft, 30.0 + soft, x) * smoothstep(138.0 + soft, 138.0 - soft, x) * (1.0 - smoothstep(tall * 0.7, tall * 1.1, up)) * (1.0 - 0.35 * clamp(up / 60.0, 0.0, 1.0));
  }
  for (int i = 1; i < 3; i++) {
    if (uCastAt[i].w < 0.5) continue;
    vec4 b = uCasts[i];
    float up = (p.y - uCastAt[i].x) / uLong; // the height of what shades this
    if (up <= 0.0) continue;
    vec2 from = vec2(p.x - uCastAt[i].y * up, uCastAt[i].x - up);
    float far = up / b.w;
    dark.y = max(dark.y, cover(i, (from - b.xy) / b.zw, 1.8 + 2.6 * far) * (1.0 - 0.75 * smoothstep(0.0, 0.9, far)));
  }
  vec2 d = (p - uLogs.xy) / vec2(uLogs.z, uLogs.z * 0.2);
  dark.x = max(dark.x, (1.0 - uEve) * 0.8 * (1.0 - smoothstep(0.35, 1.3, length(d)))); // the fire has its own light, but by day
  return dark;
}
void main() {
  vec2 p = here();
  vec2 q = p - pull(p);
  float top = uGround - (${CREST.toFixed(1)} - 4.0 * sin(q.x / 37.0) - 2.0 * sin(q.x / 11.0)) * uScale;
  if (q.y < top || hash(p * 1.3) > formAt(p)) discard;
  // A pool of light, wider than deep as it lies flat, and the moon's on the rest.
  vec2 away = (q - vec2(uLight.x, uGround)) * vec2(1.0, 2.4) / (78.0 * uScale);
  float seen = q.x > uCorner.x ? smoothstep(5.0, -5.0, -past(q, uCorner, vec2(uLight.x, uGround + 4.0 * uScale))) : 1.0;
  float fire = 0.72 * min(uPower, 1.5) * exp(-dot(away, away) * 0.9) * seen;
  float dogs = onGround(q);
  fire *= dogs;
  float back = clamp((uRes.y + 6.0 - q.y) / (uRes.y - uGround + 6.0), 0.0, 1.0);
  vec2 shades = shadeOf(q);
  float under = shades.x;
  fire *= 1.0 - 0.7 * under;
  float moon = 0.1 * (0.35 + 0.65 * dogs) * back * (1.0 - under) * (1.0 - 0.6 * shades.y);
  float t = bayer8(p);
  o = vec4(moon + fire > t ? lightOf(moon, fire) : DARK, 1.0);
  if (uDay <= 0.0) return;
  // By day, grass: longer and darker in drifts, and in tufts here and there.
  vec2 lie = (q - vec2(0.0, uGround)) / uScale;
  float drift = smoothstep(0.35, 0.8, noise(lie / vec2(58.0, 9.0)) * 0.7 + noise(lie / vec2(9.0, 3.0) + 7.0) * 0.3);
  float sun = (0.9 - 0.42 * drift - 0.12 * (1.0 - back)) * (0.35 + 0.65 * dogs);
  vec2 cell = floor(q / vec2(46.0, 24.0)), in_ = floor(q - cell * vec2(46.0, 24.0));
  vec2 g = in_ - vec2(5.0 + floor(hash(cell) * 34.0), 5.0 + floor(hash(cell + 31.0) * 17.0));
  if (hash(cell + 7.0) < 0.6 && q.y > top + 9.0 && g.y <= 0.0 && g.y > -4.0 && (g.x == 0.0 || abs(g.x) == 2.0 - floor(g.y / 2.0) - 1.0 && g.y > -3.0)) sun = 0.0;
  vec3 day = inkAt(max(under * 0.95, shades.y * 0.8) > t ? mix(0.92, 0.4, under) : sun > t ? 2.45 : 1.6);
  day = warmed(day, fire, t);
  o.rgb = mix(o.rgb, day, uDay);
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
  // Orange and blue part from it, further up and as it flickers, and with the cursor.
  float up = clamp((0.78 - uv.y) / 0.78, 0.0, 1.0);
  vec2 s = vec2((noise(vec2(uv.y * 5.0 - uTime * 2.4, uTime * 0.8)) - 0.5) * 9.0 * up * (1.0 + uFlare), 0.0) * uScale + d * 0.4;
  s.x += (s.x < 0.0 ? -1.0 : 1.0) * 1.1 * up * uScale;
  if (tone < 0.5) {
    bool red = heatAt(q - s) * 2.2 > t, cyan = heatAt(q + s) * 2.2 > t;
    if (red != cyan) { o = vec4(red ? vec3(1.0, 0.3, 0.12) : COOL, 1.0); return; }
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
  bool bark = log.g * mix(0.8, 0.62, uLit) > t;
  o = vec4(mix(bark ? BONE : DARK, inkAt(bark ? 1.7 : 0.0), uDay), 1.0);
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
void main() { o = vec4(vTone > 2.5 ? vec3(1.0, 0.94, 0.78) : vTone > 1.5 ? vec3(1.0, 0.6, 0.2) : vTone > 0.5 ? vec3(0.86, 0.25, 0.06) : vTone > -0.5 ? vec3(0.3, 0.3, 0.32) : vec3(0.62, 0.66, 0.72), 1.0); }`

interface Spark { x: number; y: number; vx: number; vy: number; age: number; life: number; smoke: boolean; seed: number }

export interface Box { x0: number; y0: number; x1: number; y1: number }
export interface CampFrame {
  camp: Camp
  /** 0..1 as the page arrives (arrival.ts), and how lit the fire is. */
  k: number
  lit: number
  trail: Trail
  /** The words' box, in dots. */
  words: Box
  /** Each line of them. */
  text: Box[]
  /** The cursor from the middle, -1..1. */
  lean: { x: number; y: number }
  /** The cursor, in dots; null when there is none. */
  mouse?: { x: number; y: number } | null
  time: number
  dt: number
  still: boolean
  /** The dogs and their ball. */
  shades: Shade[]
  sky: CampSky
  look: Look
  /** Without the sky's dots, and those of the clouds. */
  bare?: boolean
}
export interface CampScene {
  ready: Promise<void>
  draw: (f: CampFrame) => void
  /** Sparks from the fire, `n` of them; and it burns up for a moment. */
  flare: (n: number, up: number) => void
  /** Every dot of the finished camp, light by night and ink by day, unlit, in css px from the ground up. Null until the art is there. */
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
  const progs = { sky: build(QUAD, SKY), cloud: build(QUAD, CLOUD), stars: build(STAR_VERT, STAR_FRAG), piece: build(QUAD, PIECE), ground: build(QUAD, GROUND), fire: build(QUAD, FIRE), dots: build(DOTS_VERT, DOTS_FRAG) }
  if (Object.values(progs).some((p) => !p)) return null
  type Prog = NonNullable<ReturnType<typeof build>>
  const { sky, cloud, stars, piece, ground, fire, dots } = progs as Record<keyof typeof progs, Prog>

  const vao = gl.createVertexArray()
  const dotVao = gl.createVertexArray()
  const buffer = gl.createBuffer()
  const data = new Float32Array(SPARKS * 4)
  gl.bindVertexArray(dotVao)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0)

  let all: Star[] = []
  let skyOf: Camp | null = null
  let starData = new Float32Array(0)
  let clouds: { of: Cloud; sheet: Sheet; tex: WebGLTexture }[] = []
  let cloudsOf: Camp | null = null
  let draught: Draught | null = null
  const airTex = gl.createTexture()!
  let hold = 0 // of the cursor on the stars
  const heavy = { x: 0, y: 0 }
  let over = 0 // of the cursor on the moon
  const starVao = gl.createVertexArray()
  const starBuffer = gl.createBuffer()
  gl.bindVertexArray(starVao)
  gl.bindBuffer(gl.ARRAY_BUFFER, starBuffer)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0)

  /** What each piece covers, a quarter of its size: to know where the sky is open. */
  const covers = new Map<Piece, ImageData>()
  const open = (c: Camp, p: { x: number; y: number }) => p.y < c.ground - 40 * c.scale && !c.spots.some((s) => {
    const m = covers.get(s.art)
    const [u, v] = [(p.x - s.x) / s.w, (p.y - s.y) / s.h]
    if (!m || u < 0 || v < 0 || u >= 1 || v >= 1) return false
    return m.data[(Math.floor(v * m.height) * m.width + Math.floor((s.flip ? 1 - u : u) * m.width)) * 4 + 3] > 127
  })
  const textures = new Map<Piece, WebGLTexture>()
  let gone = false
  const ready = Promise.all(PIECES.map(async (name) => {
    const img = new Image()
    img.src = `/animation/camp/${name}.png`
    await img.decode()
    if (gone) return
    const pen = name === 'fire' ? null : document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    if (pen) {
      const [w, h] = [Math.ceil(img.naturalWidth / 4), Math.ceil(img.naturalHeight / 4)]
      pen.canvas.width = w
      pen.canvas.height = h
      pen.drawImage(img, 0, 0, w, h)
      covers.set(name, pen.getImageData(0, 0, w, h))
    }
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
  const lines = new Float32Array(LINES * 4)
  const inks = new Float32Array(18)
  const casts = new Float32Array(12)
  const castAt = new Float32Array(12)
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
      scene.draw({ ...f, k: 1, lit: 0, still: true, bare: true, shades: f.shades.map((d) => ({ ...d, solid: 0 })), trail: { data: f.trail.data, count: 0 }, lean: { x: 0, y: 0 } })
      const { w, h } = f.camp
      const seen = new Uint8Array(w * h * 4)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, seen)
      const out: number[] = []
      const ink = (f.look.mid[0] * 0.6 + f.look.pale[0] * 0.4) * 255
      for (let row = 0; row < h; row++) for (let x = 0; x < w; x++) if (f.look.light ? seen[(row * w + x) * 4 + 3] > 200 && seen[(row * w + x) * 4] < ink : seen[(row * w + x) * 4] > 60) out.push((x + 0.5) * DOT, (h - 1 - row + 0.5) * DOT)
      return new Float32Array(out)
    },
    power: () => power,
    draw(f) {
      const { camp: c, k, lit, still, sky: air, look } = f
      const { day } = look
      if (gone || gl.isContextLost()) return
      if (canvas.width !== c.w || canvas.height !== c.h) { canvas.width = c.w; canvas.height = c.h }
      gl.viewport(0, 0, c.w, c.h)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.disable(gl.BLEND)
      if (textures.size < PIECES.length) return
      up *= Math.exp(-f.dt * 2.1)
      const time = still ? 2 : f.time
      const flicker = still ? 0.95 : 0.86 + 0.09 * Math.sin(time * 7.3) * Math.sin(time * 3.1) + 0.05 * Math.sin(time * 17) + 0.07 * Math.sin(time * 1.3)
      power = lit * (flicker + up * 1.1) * (0.38 + 0.62 * look.eve) // what it lights; by day not much
      // One disc: the sun, which sinks behind the mountain's shoulder and comes up again from there as the moon.
      const tall = c.w < c.h * 0.8
      const disc = {
        x: c.moon.x - c.w * (tall ? 0.03 : 0.055) * look.sunk,
        y: c.moon.y + c.ground * (tall ? 0.07 : 0.2) * look.sunk,
        r: c.moon.r * (1 + 0.3 * look.sunk),
      }
      const long = 0.17 + 0.17 * look.sunk // of the shadows
      const to = [(disc.x / c.w - 0.63) * 2.2 + 0.25, 0.62 - 0.25 * look.sunk, 0.58]
      const reach = Math.hypot(...to)

      f.shades.slice(0, 3).forEach((d, i) => {
        dogs.set([d.x / DOT, d.y / DOT, d.half / DOT, d.tall / DOT], i * 4)
        there.set([d.solid, d.lift / DOT], i * 2)
      })
      f.text.slice(0, LINES).forEach((t, i) => lines.set([t.x0, t.y0, t.x1, t.y1], i * 4))
      ;[look.dark, look.mid, look.pale, look.paper, look.sky, look.low].forEach((v, i) => inks.set(v, i * 3))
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
        gl.uniform1f(p.at('uDay'), day)
        gl.uniform1f(p.at('uEve'), look.eve)
        gl.uniform3fv(p.at('uInks'), inks)
        gl.uniform3f(p.at('uSun'), to[0] / reach, to[1] / reach, to[2] / reach)
        gl.uniform4fv(p.at('uDogs'), dogs)
        gl.uniform2fv(p.at('uThere'), there)
        gl.uniform2f(p.at('uRidge'), tent.x + tent.w * (109 / 168), tent.y + tent.h * (25 / 112))
        gl.uniform2f(p.at('uCorner'), tent.x + tent.w * (80 / 168), tent.y + tent.h * (89 / 112))
        gl.uniform4f(p.at('uWords'), f.words.x0, f.words.y0, f.words.x1, f.words.y1)
        gl.uniform4fv(p.at('uText'), lines)
        gl.uniform4fv(p.at('uPulses'), pulseSignal.now)
        gl.uniform1i(p.at('uTextN'), Math.min(LINES, f.text.length))
        gl.uniform4fv(p.at('uTrail'), f.trail.data)
        gl.uniform1i(p.at('uTrailN'), day < 0.5 ? f.trail.count : 0) // on paper it doesn't bend: that shows as a round lens
      }
      const quad = () => gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      const put = (s: Spot) => {
        const look = LOOK[s.art]
        start(piece, [s.x, s.y, s.w, s.h])
        gl.uniform4f(piece.at('uLook'), look.moon, look.fire, look.reach, look.con)
        gl.uniform1f(piece.at('uKey'), look.key)
        gl.uniform2fv(piece.at('uInked'), INKS[s.art])
        gl.uniform1f(piece.at('uDeep'), look.deep)
        gl.uniform1f(piece.at('uShade'), s.art.startsWith('pine') ? 1 : 0)
        gl.uniform1f(piece.at('uSink'), s.art.startsWith('pine') ? s.foot - 2 * c.scale : 1e5)
        gl.uniform1f(piece.at('uPale'), s.art === 'mountain' ? 0.62 : s.art === 'line' ? 0.45 : 0)
        gl.uniform1f(piece.at('uFlip'), s.flip ? 1 : 0)
        gl.uniform2f(piece.at('uShift'), Math.round(-f.lean.x * look.depth * 5), Math.round(-f.lean.y * look.depth * 1.5))
        gl.bindTexture(gl.TEXTURE_2D, textures.get(s.art)!)
        quad()
      }
      gl.bindVertexArray(vao)
      start(sky, [0, 0, c.w, c.ground - 20])
      if (still || k < 0.97 || day > 0.3) { streak = null; streakIn = STREAK.FIRST_S }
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
      const met = !still && !!f.mouse && k > 0.97 && Math.hypot(f.mouse.x - disc.x, f.mouse.y - disc.y) < disc.r * 1.2 && open(c, f.mouse)
      over = still ? 0 : over + ((met ? 1 : 0) - over) * (1 - Math.exp(-f.dt / OVER.S))
      const size = disc.r * (1 + OVER.GROW * over)
      gl.uniform3f(sky.at('uMoon'), disc.x, disc.y, size)
      gl.uniform1f(sky.at('uOver'), over)
      gl.uniform1f(sky.at('uPhase'), air.moon)
      gl.uniform1f(sky.at('uMoonly'), look.moon)
      gl.uniform1f(sky.at('uBare'), f.bare ? 1 : 0)
      quad()
      if (!still) {
        const m = f.mouse
        const on = !!m && k > 0.97 && !f.text.some((t) => m.x > t.x0 - 3 && m.x < t.x1 + 3 && m.y > t.y0 && m.y < t.y1) && open(c, m)
        if (on) {
          if (hold < 0.02) Object.assign(heavy, m) // it takes hold where it is, not where it last was
          const ease = 1 - Math.exp(-f.dt / 0.07)
          heavy.x += (m.x - heavy.x) * ease
          heavy.y += (m.y - heavy.y) * ease
        }
        hold += ((on ? 1 : 0) - hold) * (1 - Math.exp(-f.dt / (on ? 0.35 : 0.2)))
        if (!on && hold < 0.004) hold = 0
      }
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      if (day < 1) {
        if (skyOf !== c) {
          skyOf = c
          all = starsFor(c.w, c.ground, c.scale)
          starData = new Float32Array(all.length * MOST_DOTS * 4)
        }
        if (!still) moveStars(all, heavy, hold, f.dt)
        const n = starDots(all, starData, still, time)
        gl.bindVertexArray(starVao)
        gl.bindBuffer(gl.ARRAY_BUFFER, starBuffer)
        gl.bufferData(gl.ARRAY_BUFFER, starData.subarray(0, n * 4), gl.DYNAMIC_DRAW)
        start(stars, [0, 0, c.w, c.h])
        gl.uniform3f(stars.at('uMoon'), disc.x, disc.y, size)
        gl.drawArrays(gl.POINTS, 0, n)
        gl.bindVertexArray(vao)
      }
      if (!f.bare) {
        if (cloudsOf !== c) {
          cloudsOf = c
          for (const { tex } of clouds) gl.deleteTexture(tex)
          const plain = (tex: WebGLTexture) => {
            gl.bindTexture(gl.TEXTURE_2D, tex)
            for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR)
            for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE)
          }
          gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
          clouds = c.clouds.map((of) => {
            const sheet = sheetOf(of)
            const tex = gl.createTexture()!
            plain(tex)
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, sheet.w, sheet.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, sheet.data)
            return { of, sheet, tex }
          })
          draught = createDraught(c.w, c.ground)
          plain(airTex)
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, draught.cols, draught.rows, 0, gl.RG, gl.FLOAT, draught.data)
        }
        if (!still && draught) {
          const was = draught.live
          draught.blow((k > 0.97 && f.mouse) || null, f.dt)
          if (was || draught.live) {
            gl.bindTexture(gl.TEXTURE_2D, airTex)
            gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, draught.cols, draught.rows, gl.RG, gl.FLOAT, draught.data)
          }
        }
        for (const { of, sheet, tex } of clouds) {
          const [left, top] = [(still ? of.x : acrossAt(of, time, c.w, c.ground, c.scale)) - sheet.foot.x, of.y - sheet.foot.y]
          start(cloud, [Math.floor(left) - RIPPLED, top - RIPPLED, sheet.w + 2 * RIPPLED, sheet.h + 2 * RIPPLED])
          gl.uniform2f(cloud.at('uAt'), left, top)
          gl.uniform3f(cloud.at('uDisc'), disc.x, disc.y, size)
          gl.activeTexture(gl.TEXTURE1)
          gl.bindTexture(gl.TEXTURE_2D, airTex)
          gl.uniform1i(cloud.at('uAir'), 1)
          gl.activeTexture(gl.TEXTURE0)
          gl.bindTexture(gl.TEXTURE_2D, tex)
          for (const cut of [1, 0]) {
            gl.uniform1f(cloud.at('uCut'), cut)
            gl.blendFunc(cut ? gl.ZERO : gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
            quad()
          }
        }
      }
      const back = c.spots.filter((s) => s.art === 'mountain' || s.art === 'line')
      back.forEach(put)
      start(ground, [0, c.ground - (CREST + 8) * c.scale, c.w, c.h - c.ground + (CREST + 8) * c.scale])
      CASTS.forEach((art, i) => {
        const s = c.spots.find((q) => q.art === art)
        if (i) {
          gl.activeTexture(gl.TEXTURE1 + i)
          gl.bindTexture(gl.TEXTURE_2D, textures.get(art)!)
          gl.uniform1i(ground.at(`uCast${i}`), 1 + i)
        }
        if (s) casts.set([s.x, s.y, s.w, s.h], i * 4)
        // Away from the light, which is far behind them.
        castAt.set(s ? [i ? s.y + (s.h * TRUNK) / ART[art].h : s.foot, Math.max(-0.5, Math.min(0.5, ((s.x + s.w / 2 - disc.x) / c.w) * 1.3)) * long, s.flip ? 1 : 0, 1] : [0, 0, 0, 0], i * 4)
      })
      gl.activeTexture(gl.TEXTURE0)
      gl.uniform4fv(ground.at('uCasts'), casts)
      gl.uniform4fv(ground.at('uCastAt'), castAt)
      gl.uniform1f(ground.at('uLong'), long)
      gl.uniform3f(ground.at('uLogs'), c.fire.x + c.fire.w / 2, c.fire.y + c.fire.h * 0.9, c.fire.w * 0.46)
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
        data.set([s.x, s.y, s.smoke ? (day > 0.5 ? -1 : 0) : left > 0.75 ? 3 : left > 0.35 ? 2 : 1, 1], i * 4)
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
      for (const { tex } of clouds) gl.deleteTexture(tex)
      gl.deleteTexture(airTex)
      for (const p of Object.values(progs)) gl.deleteProgram(p!.prog)
      gl.deleteBuffer(buffer)
      gl.deleteBuffer(starBuffer)
      gl.deleteVertexArray(starVao)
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
