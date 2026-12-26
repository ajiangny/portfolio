// src/components/gradient/three/shaders.ts
// GLSL ES 1.00 for RawShaderMaterial (no version directive; WebGL2 compiles it).
// RawShaderMaterial injects nothing, so each stage declares its own precision
// and the vertex stage declares the `position` attribute supplied by the plane.
import { RISE_GLSL } from '../../projects/arrival'

export const VERT = /* glsl */ `
precision highp float;
attribute vec3 position;
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

// An additive Gaussian splat into uTarget (aspect-corrected).
export const SPLAT = /* glsl */ `
precision highp float;
uniform sampler2D uTarget;
uniform vec3 uColor;
uniform vec2 uPoint;
uniform float uRadius;
uniform float uAspectRatio;
varying vec2 vUv;
void main() {
  vec2 p = vUv - uPoint;
  p.x *= uAspectRatio;
  vec3 splat = exp(-dot(p, p) / uRadius) * uColor;
  vec3 base = texture2D(uTarget, vUv).xyz;
  gl_FragColor = vec4(base + splat, 1.0);
}
`

// Semi-Lagrangian advection of uSource along uVelocity, with dissipation.
export const ADVECT = /* glsl */ `
precision highp float;
uniform sampler2D uVelocity;
uniform sampler2D uSource;
uniform vec2 uTexelSize;
uniform float uDt;
uniform float uDissipation;
varying vec2 vUv;
void main() {
  vec2 coord = vUv - uDt * texture2D(uVelocity, vUv).xy * uTexelSize;
  gl_FragColor = uDissipation * texture2D(uSource, coord);
}
`

export const DIVERGENCE = /* glsl */ `
precision highp float;
uniform sampler2D uVelocity;
uniform vec2 uTexelSize;
varying vec2 vUv;
void main() {
  float L = texture2D(uVelocity, vUv - vec2(uTexelSize.x, 0.0)).x;
  float R = texture2D(uVelocity, vUv + vec2(uTexelSize.x, 0.0)).x;
  float B = texture2D(uVelocity, vUv - vec2(0.0, uTexelSize.y)).y;
  float T = texture2D(uVelocity, vUv + vec2(0.0, uTexelSize.y)).y;
  float div = 0.5 * (R - L + T - B);
  gl_FragColor = vec4(div, 0.0, 0.0, 1.0);
}
`

// Two rounds of the solve in one pass: starting a pass costs more than what it works out.
export const JACOBI = /* glsl */ `
precision highp float;
uniform sampler2D uPressure;
uniform sampler2D uDivergence;
uniform vec2 uTexelSize;
varying vec2 vUv;
void main() {
  float L = texture2D(uPressure, vUv - vec2(uTexelSize.x, 0.0)).x;
  float R = texture2D(uPressure, vUv + vec2(uTexelSize.x, 0.0)).x;
  float B = texture2D(uPressure, vUv - vec2(0.0, uTexelSize.y)).x;
  float T = texture2D(uPressure, vUv + vec2(0.0, uTexelSize.y)).x;
  float div = texture2D(uDivergence, vUv).x;
  float pressure = (L + R + B + T - div) * 0.25;
  gl_FragColor = vec4(pressure, 0.0, 0.0, 1.0);
}
`

export const GRADIENT_SUBTRACT = /* glsl */ `
precision highp float;
uniform sampler2D uPressure;
uniform sampler2D uVelocity;
uniform vec2 uTexelSize;
varying vec2 vUv;
void main() {
  float L = texture2D(uPressure, vUv - vec2(uTexelSize.x, 0.0)).x;
  float R = texture2D(uPressure, vUv + vec2(uTexelSize.x, 0.0)).x;
  float B = texture2D(uPressure, vUv - vec2(0.0, uTexelSize.y)).x;
  float T = texture2D(uPressure, vUv + vec2(0.0, uTexelSize.y)).x;
  vec2 vel = texture2D(uVelocity, vUv).xy;
  vel -= 0.5 * vec2(R - L, T - B);
  gl_FragColor = vec4(vel, 0.0, 1.0);
}
`

// Final picture, "dithered chrome": the field (a vertical base gradient mixed
// toward the ink by dye density, plus bright caustic veins where the dye
// folds) is sampled across a spectrum (SPECTRUM) so every edge in the liquid
// runs from amber to blue (chromatic aberration). The split is always slightly on, swells near the cursor and
// with the fluid's own speed. Each channel is then quantised with an 8×8
// Bayer matrix on a chunky pixel grid, which turns the smooth liquid into a
// grainy, print-like dither. A monochrome grain is added last.
//
// It takes two passes, for speed. CELLS works all of that out once per dither cell. COMPOSITE
// scales it up and prints the type over it, which alone needs every px of the screen.
// How a lens parts light: long waves one way, short ones the other, each running into the
// next, with a little red again at the violet end. t: -1 .. 1 across the split.
const SPECTRUM = /* glsl */ `
vec3 spectrum(float t) {
  vec3 d = (vec3(t) - vec3(0.62, 0.0, -0.62)) / vec3(0.46, 0.42, 0.46);
  vec3 c = exp(-d * d);
  c.r += 0.28 * exp(-(t + 0.95) * (t + 0.95) / 0.05);
  return c;
}
`

export const CELLS = /* glsl */ `
precision highp float;
uniform sampler2D uDye;
uniform sampler2D uVelocity;
uniform vec3 uBase0;
uniform vec3 uBase1;
uniform vec3 uInk;
uniform float uDyeIntensity;
uniform float uDyeMax;
uniform float uRefraction;
uniform float uTime;
uniform float uGrain;
uniform vec2 uRes;          // framebuffer size in px
uniform vec2 uMouse;        // pointer in uv, x < 0 when absent
uniform float uAberration;  // resting split, in uv
uniform float uAberrationHot; // extra split near the cursor / in fast flow
uniform float uDitherPx;    // dither cell size in framebuffer px (0 = off)
uniform float uLevels;      // tones per channel after dithering
uniform float uSimH;        // fluid grid height (velocity is in grid cells)
uniform sampler2D uArtA;    // artwork close-ups in greyscale, one per section (data/sectionArt.ts)
uniform sampler2D uArtB;
uniform vec2 uArtForm;      // 0..1 how far each has formed out of the dither
uniform vec2 uArtStrength;
uniform vec2 uArtZoom;      // x = how far the pictures zoom, y = seconds in and out
uniform vec3 uArtFromA;     // xy = the click a picture spreads from, z = 1 if there was one
uniform vec3 uArtFromB;
uniform vec4 uPulses[3];    // ripples: xy = origin in uv, z = progress 0..1, w = strength (0 = none)
uniform vec3 uPulseLook;    // push, colour split (both in screen heights), ink
uniform float uRise;        // 0..1 About → Projects: the light ground coming up (projects/arrival.ts)
uniform vec3 uRiseColor;
uniform float uRiseMix;     // how much of it there is over the liquid: less as night falls (contact/campSky.ts)
uniform vec2 uScreen;       // css px
varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}

// Recursive ordered-dither matrix (0..1), no lookup texture needed.
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
// (Wrapped to one 8x8 tile: squaring large coordinates loses precision.)
float bayer8(vec2 a) { a = mod(floor(a), 8.0); return bayer4(0.5 * a) * 0.25 + bayer2(a); }
// Is this cell on, at coverage v? Thresholds sit half a level in from either
// end and the ends are explicit, so 0 lights no cell and 1 lights them all.
float dithered(float v, vec2 a) {
  if (v <= 0.0) return 0.0;
  if (v >= 1.0) return 1.0;
  return step(bayer8(a) + 1.0 / 128.0, v);
}

${RISE_GLSL}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

${SPECTRUM}
vec3 field(vec2 uv) {
  uv = clamp(uv, 0.0, 1.0);
  float density = clamp(texture2D(uDye, uv).x * uDyeIntensity, 0.0, uDyeMax);
  vec3 base = mix(uBase1, uBase0, uv.y);
  vec3 color = mix(base, uInk, pow(density, 0.85) * 0.85);

  // Bright folds: the crest is the ink pushed toward the base's opposite end,
  // so dark ink on a light ground gets dark veins and vice versa.
  float e = 0.0016;
  float gx = texture2D(uDye, uv + vec2(e, 0.0)).x - texture2D(uDye, uv - vec2(e, 0.0)).x;
  float gy = texture2D(uDye, uv + vec2(0.0, e)).x - texture2D(uDye, uv - vec2(0.0, e)).x;
  float fold = length(vec2(gx, gy)) * uDyeIntensity;
  float veins = smoothstep(0.012, 0.10, fold);
  float baseLum = dot(base, vec3(0.299, 0.587, 0.114));
  // (Eased round the middle, so a ground fading light to dark never snaps.)
  vec3 crest = mix(min(uInk * 1.35 + 0.08, vec3(1.0)), uInk * 0.35, smoothstep(0.3, 0.7, baseLum));
  color = mix(color, crest, veins * 0.65);
  color = mix(color, crest, smoothstep(0.7, 1.0, density) * 0.7);
  return color;
}

// One artwork's tone (0..1) while it forms: every dither cell starts out
// looking at a stray spot of the picture and drifts home, in patches.
float artTone(sampler2D art, float form, vec3 from, vec2 uv, vec2 cellId, vec2 flow, float light) {
  if (form <= 0.0) return 0.0;
  float patch_ = vnoise(uv * 4.0 + 3.7);
  float reach = min(length((uv - from.xy) * vec2(uRes.x / uRes.y, 1.0)) / 1.6, 1.0);
  patch_ = mix(patch_, reach * 0.8 + patch_ * 0.2, from.z);
  float here = smoothstep(0.0, 1.0, clamp(form * 1.7 - patch_ * 0.7, 0.0, 1.0));
  float away = (1.0 - here) * (1.0 - here);
  vec2 stray = vec2(hash21(cellId), hash21(cellId + 19.3)) - 0.5;
  vec2 swirl = vec2(vnoise(uv * 5.0), vnoise(uv * 5.0 + 11.1)) - 0.5;
  // Slow breathing zoom; never below 1, so the picture's edges stay off screen.
  float zoom = 1.0 + uArtZoom.x * (0.5 - 0.5 * cos(uTime * 6.2831853 / uArtZoom.y));
  float lum = texture2D(art, (uv - 0.5) / zoom + 0.5 + flow + stray * away * 0.22 + swirl * away * 0.35).r;
  return smoothstep(0.12, 0.95, mix(lum, 1.0 - lum, light)) * here;
}

// The ripples at a point: xy = outward direction x strength (in uv, per screen
// height), z = strength of the front. Each is a crest with smaller waves trailing
// behind it, widening and weakening as it travels.
vec3 pulseAt(vec2 uv) {
  vec2 aspect = vec2(uRes.x / uRes.y, 1.0);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    vec4 p = uPulses[i];
    if (p.w <= 0.0) continue;
    vec2 d = (uv - p.xy) * aspect;
    float dist = length(d);
    float k = 1.0 - pow(1.0 - p.z, 1.5);
    float x = (dist - k * (length(aspect) + 0.4)) / (0.08 + 0.08 * k);
    float amp = p.w * pow(1.0 - p.z, 0.8) * smoothstep(0.0, 0.05, p.z) * smoothstep(0.0, 0.06, dist);
    // Ahead of the crest: a clean edge. Behind it: a fading train of waves.
    float wave = x > 0.0 ? exp(-x * x) : cos(x * 1.7) * exp(x * 0.42);
    sum += vec3(d / max(dist, 0.001) / aspect * wave * amp * min(aspect.x, 1.0), max(wave, 0.0) * amp);
  }
  return sum;
}

void main() {
  // One px here is one dither cell of the screen, so the whole picture reads as chunky pixels.
  vec2 cellId = floor(gl_FragCoord.xy);
  vec2 cell = gl_FragCoord.xy * uDitherPx;
  vec2 uv0 = cell / uRes;

  vec2 vel = texture2D(uVelocity, uv0).xy;
  vec3 pulse = pulseAt(uv0);
  vec2 uv = uv0 + vel * uRefraction - pulse.xy * uPulseLook.x;

  // Split direction: away from the cursor when it is on screen, otherwise
  // away from the centre. Strength = resting + (cursor proximity + flow speed).
  vec2 aspect = vec2(uRes.x / uRes.y, 1.0);
  vec2 origin = uMouse.x < 0.0 ? vec2(0.5) : uMouse;
  vec2 d = (uv0 - origin) * aspect;
  float dist = length(d);
  vec2 dir = dist > 0.0001 ? d / dist : vec2(1.0, 0.0);
  float near = uMouse.x < 0.0 ? 0.0 : exp(-dist * dist / 0.035);
  float speed = clamp(length(vel) * 0.02, 0.0, 1.0);
  float amt = uAberration + uAberrationHot * max(near, speed);
  // Same apparent length on any screen shape: measured against the
  // shorter side (height on landscape, width on portrait).
  vec2 off = dir * amt * vec2(1.0, aspect.x) / max(aspect.x, 1.0) + pulse.xy * uPulseLook.y;

  vec3 color = vec3(0.0), through = vec3(0.0);
  for (int i = 0; i < 5; i++) {
    float t = float(i) * 0.5 - 1.0;
    vec3 w = spectrum(t);
    color += field(uv + off * t * 1.3) * w;
    through += w;
  }
  color /= through;

  // How light the ground is, for everything that prints on it.
  float ground = dot((uBase0 + uBase1) * 0.5, vec3(0.299, 0.587, 0.114));

  // Artwork: printed in this section's own ink before the dither, so the same
  // dots that draw the liquid gather into the picture. Shadows print on light
  // grounds, highlights on dark ones; it thins out behind the nav.
  if (uArtForm.x + uArtForm.y > 0.0) {
    float light = smoothstep(0.3, 0.7, ground);
    vec2 flow = vel / uSimH * 0.35 - pulse.xy * uPulseLook.x;
    float tone = max(
      artTone(uArtA, uArtForm.x, uArtFromA, uv0, cellId, flow, light) * uArtStrength.x,
      artTone(uArtB, uArtForm.y, uArtFromB, uv0, cellId, flow, light) * uArtStrength.y
    );
    vec3 print = mix(min(uInk * 1.35 + 0.08, vec3(1.0)), uInk * 0.6, light);
    color = mix(color, print, tone * smoothstep(1.0, 0.88, uv0.y));
  }

  // The ripple's front, printed faintly in the section's ink.
  color = mix(color, uInk, min(pulse.z, 1.0) * uPulseLook.z);

  if (uGrain > 0.0) {
    float g = hash21(cell + fract(uTime) * 137.0) - 0.5;
    color += g * uGrain;
  }

  if (uDitherPx > 0.0) {
    // Quantise inside the palette's own range (darkest to lightest of base,
    // ink and crest) so flat ground stays clean and only the liquid dithers.
    vec3 crestD = uInk * 0.35;
    vec3 crestL = min(uInk * 1.35 + 0.08, vec3(1.0));
    vec3 lo = min(min(uBase0, uBase1), min(uInk, crestD));
    vec3 hi = max(max(uBase0, uBase1), max(uInk, crestL));
    vec3 lightBase = max(uBase0, uBase1);
    float lightGround = smoothstep(0.3, 0.7, dot(lightBase, vec3(0.299, 0.587, 0.114)));
    // Light ground: the ground is the top of the range; dark ground: bottom.
    lo = mix(lo, min(lo, crestD), lightGround);
    hi = mix(max(hi, crestL), lightBase, lightGround);
    vec3 span = max(hi - lo, vec3(0.04));
    vec3 x = clamp((color - lo) / span, 0.0, 1.0);
    // Dead zone at the ground's end so a faint wash leaves the ground clean.
    x = mix(clamp((x - 0.07) / 0.93, 0.0, 1.0), clamp(x / 0.93, 0.0, 1.0), lightGround);
    float t = bayer8(cellId) - 0.5;
    float n = max(uLevels - 1.0, 1.0);
    x = clamp(floor(x * n + 0.5 + t) / n, 0.0, 1.0);
    color = lo + x * span;
  }

  // About → Projects: the light ground comes up, under the heading that forms on it.
    if (uRise > 0.0) {
    vec2 at = uv0;
    float risen = riseAt(vec2(at.x, 1.0 - at.y) * uScreen, uScreen, uRise);
    color = mix(color, uRiseColor, uRiseMix * dithered(risen, cellId));
  }

  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`

export const COMPOSITE = /* glsl */ `
precision highp float;
uniform sampler2D uVelocity;
uniform vec3 uBase0;
uniform vec3 uBase1;
uniform float uTime;
uniform vec2 uRes;          // framebuffer size in px
uniform float uDitherPx;    // dither cell size in framebuffer px (0 = off)
uniform sampler2D uText;    // DOM type marked [data-gl-text], drawn to a canvas (alpha = coverage)
uniform vec3 uTextColor;    // ink: the type on light grounds, and the flood
uniform vec3 uTextLight;    // bone: the type on dark grounds
uniform float uTextWarp;    // how hard the flow bends the type
uniform float uTextSplit;   // colour split of the type along the flow
uniform float uSimH;        // fluid grid height (velocity is in grid cells)
uniform sampler2D uWordA;   // section names the wordmark morphs into (nav hover)
uniform sampler2D uWordB;
uniform vec3 uMorph;        // 0..1 how far each has formed: wordmark, word A, word B
uniform vec2 uWordShift;    // how far each word has scrolled since it was drawn
uniform vec4 uPulses[3];    // ripples: xy = origin in uv, z = progress 0..1, w = strength (0 = none)
uniform vec3 uPulseLook;    // push, colour split (both in screen heights), ink
uniform float uFlood;       // 0..1 Hero → About ink flood (scroll-driven)
uniform float uWet;         // 0..1 the liquid showing through that ink, behind About's art wall
uniform float uDrift;       // how far the grains of type stray as it dissolves (1 = the name's)
uniform float uRise;        // 0..1 About → Projects: the light ground coming up (projects/arrival.ts)
uniform float uRiseInk;     // 1: the type on it is ink, 0: bone
uniform vec2 uScreen;       // css px
uniform vec2 uFloodOrigin;  // where the flood starts (the name), in uv
uniform sampler2D uCells;  // the ground, a px to a dither cell (CELLS)
uniform vec2 uCellRes;
uniform vec4 uTypeBox;      // where there is type, in uv: left, bottom, right, top (right < left: nowhere)
uniform vec2 uTypeRoom;     // how far outside it a ripple can carry it
varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}

// Recursive ordered-dither matrix (0..1), no lookup texture needed.
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
// (Wrapped to one 8x8 tile: squaring large coordinates loses precision.)
float bayer8(vec2 a) { a = mod(floor(a), 8.0); return bayer4(0.5 * a) * 0.25 + bayer2(a); }
// Is this cell on, at coverage v? Thresholds sit half a level in from either
// end and the ends are explicit, so 0 lights no cell and 1 lights them all.
float dithered(float v, vec2 a) {
  if (v <= 0.0) return 0.0;
  if (v >= 1.0) return 1.0;
  return step(bayer8(a) + 1.0 / 128.0, v);
}

${RISE_GLSL}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

// Type while it morphs. Formed, it is the crisp drawing. As it lets go, patch by
// patch, its strokes thin like drying ink, then break into dither cells that
// drift off along a swirl; forming is the same in reverse. Two words doing this
// at once read as one body of ink changing shape.
float inkType(sampler2D tex, float form, vec2 uv) {
  if (form <= 0.0) return 0.0;
  if (form >= 1.0) return texture2D(tex, uv).a;
  float aspect = uRes.x / uRes.y;
  float turn = vnoise(uv * vec2(aspect, 1.0) * 5.0 + 2.3) * 0.65 + uv.x * 0.35;
  float here = smoothstep(0.0, 1.0, clamp(form * 1.8 - turn * 0.8, 0.0, 1.0));
  if (here <= 0.0) return 0.0;
  if (here >= 1.0) return texture2D(tex, uv).a;
  float away = 1.0 - here;

  float px = max(uDitherPx, 1.0) * 1.5;
  vec2 id = floor(uv * uRes / px);
  vec2 cuv = (id + 0.5) * px / uRes;
  vec2 np = cuv * vec2(aspect, 1.0) * 3.5;
  vec2 swirl = vec2(vnoise(np + uTime * 0.15), vnoise(np + 17.0 - uTime * 0.15)) - 0.5;
  vec2 stray = vec2(hash21(id), hash21(id + 31.7)) - 0.5;
  vec2 q = cuv + (swirl * away * 0.34 + stray * away * away * 0.2) * uDrift / vec2(aspect, 1.0);

  // A soft reading of the strokes, so raising the cut thins them.
  vec2 r = (0.004 + 0.012 * away) / vec2(aspect, 1.0);
  float soft = texture2D(tex, q).a * 0.28 + 0.18 * (
    texture2D(tex, q + vec2(r.x, 0.0)).a + texture2D(tex, q - vec2(r.x, 0.0)).a +
    texture2D(tex, q + vec2(0.0, r.y)).a + texture2D(tex, q - vec2(0.0, r.y)).a);
  float ink = clamp((soft - away * 0.55) / 0.4, 0.0, 1.0) * smoothstep(0.0, 0.3, here);
  float grains = dithered(ink, id);
  return mix(grains, texture2D(tex, uv).a, smoothstep(0.88, 1.0, here));
}

${SPECTRUM}
// The wordmark, or whatever it is turning into, at a point.
float typeAt(vec2 uv) {
  if (uMorph.x >= 1.0) return texture2D(uText, uv).a;
  return max(inkType(uText, uMorph.x, uv), max(
    inkType(uWordA, uMorph.y, uv - vec2(0.0, uWordShift.x)),
    inkType(uWordB, uMorph.z, uv - vec2(0.0, uWordShift.y))));
}

// The ripples at a point: xy = outward direction x strength (in uv, per screen
// height), z = strength of the front. Each is a crest with smaller waves trailing
// behind it, widening and weakening as it travels.
vec3 pulseAt(vec2 uv) {
  vec2 aspect = vec2(uRes.x / uRes.y, 1.0);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    vec4 p = uPulses[i];
    if (p.w <= 0.0) continue;
    vec2 d = (uv - p.xy) * aspect;
    float dist = length(d);
    float k = 1.0 - pow(1.0 - p.z, 1.5);
    float x = (dist - k * (length(aspect) + 0.4)) / (0.08 + 0.08 * k);
    float amp = p.w * pow(1.0 - p.z, 0.8) * smoothstep(0.0, 0.05, p.z) * smoothstep(0.0, 0.06, dist);
    // Ahead of the crest: a clean edge. Behind it: a fading train of waves.
    float wave = x > 0.0 ? exp(-x * x) : cos(x * 1.7) * exp(x * 0.42);
    sum += vec3(d / max(dist, 0.001) / aspect * wave * amp * min(aspect.x, 1.0), max(wave, 0.0) * amp);
  }
  return sum;
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 cellId = floor(frag / uDitherPx);
  vec2 cell = (cellId + 0.5) * uDitherPx;
  vec2 uv0 = cell / uRes;
  vec3 color = texture2D(uCells, (cellId + 0.5) / uCellRes).rgb;
  vec3 liquid = color;

  float ground = dot((uBase0 + uBase1) * 0.5, vec3(0.299, 0.587, 0.114));
  float risen = 0.0;
  if (uRise > 0.0) risen = riseAt(vec2(uv0.x, 1.0 - uv0.y) * uScreen, uScreen, uRise);
  // Type is ink on a light ground and bone on a dark one. It changes over cell
  // by cell through the dither while the ground passes mid-grey.
  float toBone = (1.0 - smoothstep(0.45, 0.53, ground)) * (1.0 - risen * uRiseInk);
  vec3 typeColor = mix(uTextColor, uTextLight, dithered(toBone, cellId));

  // Type rides the same flow: it stays put and crisp at rest, but where the
  // liquid moves it bends the letterforms (velocity warp) and parts them
  // into a spectrum along the flow. Drawn after the dither, at full resolution.
  vec2 fuv = frag / uRes;
  vec2 tvel = texture2D(uVelocity, fuv).xy / uSimH;
  // Most of the screen has no type on it, nor any that could be bent this far.
  vec2 over = fuv + tvel * uTextWarp;
  vec2 room = abs(tvel) * uTextSplit * 1.7 + uTypeRoom;
  if (all(greaterThan(over + room, uTypeBox.xy)) && all(lessThan(over - room, uTypeBox.zw))) {
    vec2 push = pulseAt(fuv).xy;
    vec2 tuv = fuv + tvel * uTextWarp - push * uPulseLook.x;
    vec2 toff = tvel * uTextSplit + push * uPulseLook.y;
    // Each px starts at its own point between the steps, so they read as grain, not as bands.
    vec3 cover = vec3(0.0);
    // As many steps as it is long: most of the time it is a few px.
    float far = length(toff * uRes);
    if (far < 0.2) cover = vec3(typeAt(tuv));
    else {
      vec3 through = vec3(0.0);
      float grain = hash21(frag) - 0.5;
      float steps = far < 3.0 ? 4.0 : far < 10.0 ? 6.0 : 10.0;
      for (int i = 0; i < 11; i++) {
        if (float(i) > steps) break;
        float t = (float(i) + grain) / steps * 2.0 - 1.0;
        vec3 w = spectrum(t);
        cover += typeAt(tuv + toff * t * 1.5) * w;
        through += w;
      }
      cover /= through;
      // Graded: amber for acid yellow, ice for cyan, and no green where two edges cross.
      float warm = max(cover.b - max(cover.r, cover.g), 0.0), cool = max(cover.r - max(cover.g, cover.b), 0.0);
      float lost = max(min(cover.r, cover.b) - cover.g, 0.0), left_ = max(cover.g - max(cover.r, cover.b), 0.0);
      cover += vec3(-0.22 * cool, 0.3 * warm + 0.1 * cool + 0.75 * lost - 0.6 * left_, -0.3 * warm);
    }
    // Melt: during the flood the letters run downward in ragged columns,
    // like wet ink, by smearing each column's coverage from above.
    if (uFlood > 0.001) {
      float col = floor(frag.x / (max(uDitherPx, 1.0) * 3.0));
      float run = uFlood * uFlood * 0.45 * (0.25 + 0.75 * hash21(vec2(col, 7.0)));
      for (int i = 1; i <= 6; i++) {
        float a = typeAt(tuv + vec2(0.0, run * float(i) / 6.0));
        cover = max(cover, vec3(a));
      }
    }
    color = mix(color, typeColor, cover);
  }

  // Ink flood (Hero → About): ink spreads out from the name through a noisy
  // front with a dithered edge until it fills the screen. Scroll drives it,
  // so it runs backwards too.
  if (uFlood > 0.001) {
    vec2 fpx = uv0;
    vec2 aspect = vec2(uRes.x / uRes.y, 1.0);
    float dd = length((fpx - uFloodOrigin) * aspect);
    vec2 np = cell / uRes.y * 2.6;
    float nz = vnoise(np + uTime * 0.04) * 0.6 + vnoise(np * 2.9 - uTime * 0.07) * 0.4;
    float maxd = length(max(uFloodOrigin, 1.0 - uFloodOrigin) * aspect);
    float seed = typeAt(frag / uRes) * 0.5 * min(uFlood * 6.0, 1.0) * (1.0 - toBone);
    float f = uFlood * (maxd + 0.6) - dd - (nz - 0.5) * 0.6 + seed;
    float m = clamp(f / 0.16, 0.0, 1.0);
    float flooded = dithered(m, cellId);
    // Once it is full the ink comes alive, patch by patch.
    float wet = dithered(clamp(uWet * 1.7 - nz * 0.7, 0.0, 1.0), cellId);
    color = mix(color, mix(uTextColor, liquid, wet), flooded);
  }

  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`
