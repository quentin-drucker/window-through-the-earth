// The view through the planet, traced one sight line per pixel. Everything is in "tunnel space": the bore is a cylinder of
// radius 1 around the y axis, your floor crosses it at y = 0, and it comes out at y = len, where +y is the other side's own "up".
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import photos from './photos.json' with { type: 'json' };

THREE.ColorManagement.enabled = false; // the shaders decode and encode color themselves

const EYE = 2.9, SHORT = 4.3, LONG = 95, STRATA = 256;
const HEAT = { crust: .02, 'upper-mantle': .36, 'lower-mantle': .56, 'outer-core': .82, 'inner-core': 1 };
// Which photograph stands in for each kind of place by day, with a low sun, and at night. [name, brightness]
const SCENES = {
  city: [['canary_wharf', 1], ['canary_wharf', .5], ['shanghai_bund', .13]],
  forest: [['je_gray_02', .8], ['spruit_sunrise', .7], ['kloppenheim_02', .16]],
  grass: [['rooitou_park', 1], ['spruit_sunrise', .75], ['kloppenheim_02', .16]],
  desert: [['goegap', .9], ['goegap', .45], ['rogland_clear_night', .2]],
  mountain: [['table_mountain_1', 1], ['table_mountain_1', .55], ['rogland_clear_night', .2]],
  ice: [['winter_lake_01', 1.5], ['winter_lake_01', .8], ['winter_lake_01', .12]],
  sea: [['kloofendal_48d_partly_cloudy_puresky', 1], ['belfast_sunset_puresky', .8], ['kloppenheim_02', .16]],
};
// Where in each photograph the best view is, as a fraction of the full turn, so you land facing it.
const BEST = { canary_wharf: .14, shanghai_bund: .59, je_gray_02: .4, rooitou_park: .33, spruit_sunrise: .36, kloppenheim_02: .5, goegap: .22, rogland_clear_night: .8, table_mountain_1: .3, winter_lake_01: .5, kloofendal_48d_partly_cloudy_puresky: .33, belfast_sunset_puresky: .5 };
const file = name => `${import.meta.env?.BASE_URL ?? './'}photos/${name}.webp`;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

const FRAGMENT = /* glsl */`
precision highp float; precision highp sampler2D;
in vec2 at01; out vec4 result;
uniform vec3 eye; uniform mat3 look, toWorld; uniform vec2 tanFov, videoFit, facing, shift; uniform float pixel;
uniform float time, len, open, plug, fish, daylight, wet, cloud, water, night, lowSun, murk, isVideo, envMix, through, arrive, glow, gainA, gainB;
uniform vec3 floorUp, roomLight, skyLight, hot, tintA, tintB; uniform float hSoil;
uniform sampler2D strata, room, envA, envB, video, wood, woodRelief, soil, soilRelief, rock, rockRelief, crackRelief;
const float PI = 3.14159265, HOLE = 1.;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= .5; } return s; }
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
vec3 photo(vec3 c) { c = lin(c); return min(c / max(1. - c, .02), 6.); }

// Colors of incandescent rock, from the first dull red to white.
vec3 incandescent(float h) {
  vec3 c = mix(vec3(.55, .02, .003), vec3(1., .13, .012), smoothstep(.2, .5, h));
  c = mix(c, vec3(1., .34, .05), smoothstep(.5, .75, h)); c = mix(c, vec3(1., .66, .28), smoothstep(.75, .92, h));
  return mix(c, vec3(1., .93, .82), smoothstep(.92, 1., h)) * (.1 + 2.5 * h * h * h);
}
vec2 sphere(vec3 d) { return vec2(atan(d.z, d.x + 1e-6) / (2. * PI) + .5, .5 + asin(clamp(d.y, -1., 1.)) / PI); }
vec3 pano(sampler2D t, vec3 d, float spread) {
  float w = float(textureSize(t, 0).x); return photo(textureLod(t, sphere(d), log2(max(spread * pixel * w / (2. * PI), 1.))).rgb);
}

// --- The far side
vec3 grade(vec3 c) {
  float l = dot(c, vec3(.21, .72, .07)), flatL = .72 * l / (1. + .75 * l); // under cloud: no sun, soft contrast, little color
  return mix(c, mix(vec3(flatL) * vec3(.95, 1., 1.05), c * flatL / max(l, .001), .38), cloud);
}
vec3 air(vec3 d, float spread) {
  d.xz = mat2(facing.x, facing.y, -facing.y, facing.x) * d.xz;
  vec3 c = pano(envA, d, spread) * gainA * tintA; if (envMix > 0.) c = mix(c, pano(envB, d, spread) * gainB * tintB, envMix);
  float l = dot(c, vec3(.21, .72, .07)), base = dot(skyLight, vec3(.21, .72, .07));
  // Which pixels are sky: all of them at sea or over ice, else the blue ones by day and those brighter than the land by night.
  float sky = (water > .5 ? 1. : max(smoothstep(.06, .48, (c.b - c.r) / max(l, .001)) * (1. - night), night * smoothstep(.3, .7, l / max(base, .001)) * smoothstep(.12, .28, d.y))) * smoothstep(-.02, .03, d.y);
  c = mix(c, vec3(1.25, .62, .3) * base * 1.3, lowSun * sky * .7 * exp(-max(d.y, 0.) * 4.5)); // a low sun warms the horizon
  float cover = cloud * sky * murk; if (cover > .01) { vec2 q = d.xz / (max(d.y, 0.) + .22); float deck = fbm(q * 1.3 + time * .01) * .7 + fbm(q * 3.7 - time * .013) * .3;
    c = mix(c, vec3(.94, 1., 1.07) * base * (.55 + .75 * deck), min(cover * 1.25, 1.)); }
  return grade(c / (1. + max(dot(c, vec3(.21, .72, .07)) - .6, 0.) * .5)); // the sky keeps its detail, as in a well exposed photo
}
vec3 sea(vec3 d, float spread, vec3 from) {
  float t = from.y / max(-d.y, .012); vec2 p = from.xz + d.xz * t; float far = max(smoothstep(3., 160., t), smoothstep(.1, 1.5, t * t / from.y * (spread - 1.) * pixel)); // squeezed into the opening, a pixel spans many waves
  vec2 slope = vec2(0.), w = vec2(1., 0.); float a = .3, f = .42; int steps = int(mix(15., 5., far));
  for (int i = 0; i < steps; i++) { float x = dot(p, w) * f + time * sqrt(f) * 1.15 + float(i) * 1.7, e = exp(sin(x) - 1.);
    slope += w * e * cos(x) * a * f; p += w * e * cos(x) * a * .22; a *= .8; f *= 1.27; w = mat2(-.737369, .675490, -.675490, -.737369) * w; } // each wave turned by the golden angle
  slope *= mix(.95, .12, far);
  vec3 n = normalize(vec3(-slope.x, 1., -slope.y)), r = reflect(d, n); r.y = abs(r.y) + .05; r = normalize(r);
  float fresnel = .02 + .98 * pow(clamp(1. - dot(-d, n), 0., 1.), 5.); float foam = smoothstep(.62, .95, length(slope)) * (1. - far) * noise(p * 5.) ;
  vec3 deep = vec3(.006, .045, .07) * dot(skyLight, vec3(.45)) + vec3(.01, .11, .11) * skyLight * max(slope.x + .12, 0.) * .5;
  vec3 c = mix(deep, air(r, spread * 3. + 14.), clamp(fresnel, 0., 1.)); c = mix(c, skyLight * .5, foam * .5);
  return t > 140. ? mix(c, air(normalize(vec3(d.x, .05, d.z)), spread + 8.), smoothstep(140., 900., t)) : c;
}
vec3 outside(vec3 d, float spread, vec3 from) {
  if (water > .5 && water < 1.5 && d.y < 0.) return sea(d, spread, from);
  if (water > 1.5) d = normalize(vec3(d.x, d.y < 0. ? d.y - .035 : d.y * .85 + .15, d.z)); // open ice: the shore between snow and sky is skipped
  else if (water > .5) d = normalize(vec3(d.x, d.y * .96 + .05, d.z)); // lifted, to leave the photograph's own land below the horizon
  return air(d, spread);
}

// --- Your side: the room, or the live camera
vec3 feed(vec3 p) { // where a point on the floor shows up in the camera picture
  vec3 q = transpose(look) * (p - eye); vec2 s = q.xy / max(-q.z, .001) / tanFov * .5; return lin(texture(video, clamp((s + shift * .5) * videoFit + .5, .002, .998)).rgb);
}
vec3 room3(vec3 d, vec3 p, float r) {
  vec3 w = toWorld * d, far = vec3(0.); float down = -w.y, near = smoothstep(.2, .42, down);
  if (near < 1.) far = pano(room, w, 1.) * .92;
  if (near <= 0.) return far;
  vec2 q = w.xz / down * 1.55;
  vec2 t = q * .62; vec3 col = lin(texture(wood, t).rgb), rel = texture(woodRelief, t).rgb;
  vec3 n = normalize(vec3((rel.r - .5) * 1.6, 1., (rel.g - .5) * 1.6)), v = -w;
  vec3 refl = reflect(w, n); vec3 irr = pano(room, normalize(vec3(-q.x * .3, 1., -q.y * .3)), 700.) * .55 + pano(room, vec3(.35, .5, -.79), 500.) * .35;
  vec3 near3 = col * vec3(.84, .77, .73) * irr * 1.75 + pano(room, refl, 70.) * (.025 + .3 * pow(clamp(1. - dot(v, n), 0., 1.), 5.)) * (1.2 - rel.b * .4);
  return mix(far, near3 * mix(.82, 1.06, rel.b), near);
}
vec3 floorAt(vec3 d, vec3 p, float r) { return isVideo > .5 ? feed(p) : room3(d, p, r); }

// --- The wall of the bore
vec3 wall(vec3 p, vec3 d, float dist, float depth) {
  float a = atan(p.z, p.x), s = clamp(p.y / len, 0., 1.), R = dot(p.xz, p.xz);
  vec2 round0 = vec2(cos(a), sin(a)); float wob = (noise(round0 * 1.4 + 9.) - .5) * .06 + (noise(round0 * 4.5 + p.y * 3.) - .5) * .02;
  float band = min(depth, len - p.y); // distance from the nearer surface
  vec4 st = texture(strata, vec2(clamp(s + wob * .35 * smoothstep(0., .1, s) * (1. - smoothstep(.9, 1., s)) * 4.1 / len, 0., 1.), .5));
  float shore = (fbm(round0 * 3.5 + p.y * 2.) - .47) * 1.5 + (noise(round0 * 17. + p.y * 9.) - .5) * .35, heat = st.r, molten = smoothstep(.3, .62, texture(strata, vec2(clamp(s + shore * .16 / max(len, 4.) * smoothstep(0., .1, s) * (1. - smoothstep(.9, 1., s)), 0., 1.), .5)).b), dirt = 1. - smoothstep(-.05, .05, band - hSoil + wob * 1.6);
  // Texture steps by hand, so the wrap-around of the angle leaves no seam.
  vec3 px = dFdx(p), py = dFdy(p); vec2 gx = vec2((p.x * px.z - p.z * px.x) / R, px.y), gy = vec2((p.x * py.z - p.z * py.x) / R, py.y);
  vec2 k = vec2(4. / (2. * PI), .62), t = vec2(a + p.y * .21, p.y) * k; gx.x += gx.y * .21; gy.x += gy.y * .21; gx *= k; gy *= k; // twisted, so repeats never line up into rays
  vec3 axisDir = vec3(0., 1., 0.), side = vec3(-sin(a), 0., cos(a)), inward = vec3(-cos(a), 0., -sin(a));
  float slab = .13, inSlab = 1. - smoothstep(slab - .004, slab + .004, depth); heat *= 1. - inSlab; // a leaning floor can cut the shaft among the molten layers
  vec3 c = vec3(0.);
  if (molten < 1.) { // rock and soil
    float hr = textureGrad(rockRelief, t, gx, gy).b; vec2 slide = vec2(dot(d, side), dot(d, axisDir)) / max(-dot(d, inward), .3) * k * (hr - .5) * -.07; t += slide;
    // Where one copy of the rock photo meets the next, fade to another copy laid out differently.
    vec2 t2 = t * vec2(.75, .77) + vec2(.125, .37), edge = min(fract(t), 1. - fract(t)); float second = 1. - smoothstep(.02, .2, min(edge.x, edge.y));
    vec3 rel = vec3(0.), base = vec3(0.);
    if (dirt < 1.) {
      rel = textureGrad(rockRelief, t, gx, gy).rgb; base = textureGrad(rock, t, gx, gy).rgb;
      if (second > 0.) { rel = mix(rel, textureGrad(rockRelief, t2, gx, gy).rgb, second); base = mix(base, textureGrad(rock, t2, gx, gy).rgb, second); }
      base = lin(base) * vec3(1.02, .98, .95) * 1.25;
    }
    if (dirt > 0.) { rel = mix(rel, textureGrad(soilRelief, t, gx, gy).rgb, dirt); base = mix(base, lin(textureGrad(soil, t, gx, gy).rgb) * 1.1, dirt); }
    float beds = .86 + .22 * noise(vec2(p.y * 7. + wob * 26., 2.)) + .12 * noise(vec2(p.y * 31. + wob * 60., 5.)); base *= mix(beds, 1., dirt);
    vec3 n = normalize(inward + side * (rel.r - .5) * 2.1 + axisDir * (rel.g - .5) * 2.1);
    n = normalize(n + axisDir * .05 * sin(p.y * 74. + a) * (1. - molten)); // the drill's faint spiral
    if (inSlab > 0. && isVideo < 2.) { // the cut edge of the floor itself: boards on concrete
      float ply = step(depth, .045); vec3 cut = mix(vec3(.15, .145, .135) * (.6 + .8 * noise(vec2(a * 60., depth * 260.))), vec3(.36, .2, .1) * (.7 + .5 * noise(vec2(a * 9., depth * 420.))), ply);
      base = mix(base, cut * .8, inSlab); n = normalize(mix(n, inward, inSlab)); }

    float fall0 = 1. / (1. + depth * depth * 2.6), fall1 = 1. / (1. + pow(max(len - p.y, 0.), 2.) * 2.2);
    vec3 up = normalize(vec3(-p.x * .7, -1., -p.z * .7)), on = normalize(vec3(-p.x * .7, 1., -p.z * .7));
    vec3 light = roomLight * fall0 * (.32 + 1.15 * max(dot(n, up), 0.)) + skyLight * fall1 * (.25 + 1.1 * max(dot(n, on), 0.));
    float ahead = textureLod(strata, vec2(min(s + .5 / len, 1.), .5), 0.).r, back = textureLod(strata, vec2(max(s - .5 / len, 0.), .5), 0.).r;
    light += incandescent(ahead) * .1 * (.4 + max(dot(n, on), 0.)) + incandescent(back) * .1 * (.4 + max(dot(n, up), 0.));
    float ao = .45 + .55 * smoothstep(.1, .75, rel.b); c = base * mix(vec3(1.), vec3(.32, .27, .25), smoothstep(.1, .5, heat)) * light * ao;
    if (heat > .1) { // heat shows first in the cracks, then the whole face glows, then it flows
      float patch0 = noise(round0 * 1.5 + p.y * vec2(1.3, -.9) + 20.), crack = textureGrad(crackRelief, vec2(t.x, t.y * .8) + rel.rg * .05, gx, gy).b;
      float seam = exp(-crack * mix(11., 4.5, patch0 * heat)) * smoothstep(.75 - heat * .9, 1.1 - heat * .6, patch0 + .35 * (1. - rel.b) + .15);
      float pulse = .85 + .3 * noise(round0 * 1.7 + vec2(p.y * .8 - time * .12));
      c += incandescent(min(heat + .2 * seam, .78)) * seam * 2.6 * smoothstep(.1, .4, heat) + incandescent(heat) * smoothstep(.2, .8, heat) * (.08 + 1.5 * pow(1. - rel.b, 2.2)) * (.35 + 1.1 * patch0) * pulse; }
  }
  if (molten > 0.) {
    vec2 m = vec2(cos(a) * 1.6 + sin(a) * 1.1, sin(a) * 1.6) * 1.3 + vec2(p.y * .5, p.y * 1.7); float tt = time * .07;
    vec2 warp = vec2(fbm(m + tt), fbm(m + 5.2 - tt)), flowAt = m * 1.5 + warp * 2.4 + vec2(tt, -tt * 1.7);
    float swell = fbm(flowAt), ripple = .47, slopeX = 0., calm = smoothstep(5., 26., dist);
    if (calm < 1.) { vec2 at = flowAt * 4.2 + warp * 3.; float near = fbm(at); slopeX = (fbm(at + vec2(.09, .05)) - near) * (1. - calm); ripple = mix(near, .47, calm); } // no glitter in the distance
    // Temperature varies smoothly from skin to melt; the ripples lean toward or away from the light of the hotter metal ahead.
    float melt = clamp(heat - .02 - .62 * smoothstep(.24, .78, swell) * (1.15 - heat) * 2.2 - .3 * (ripple - .47), .16, 1.);
    vec3 liquid = incandescent(melt) * (.62 + .9 * (1. - smoothstep(.3, .62, ripple))) * (1. + slopeX * 7.);
    liquid += incandescent(min(heat + .1, 1.)) * pow(clamp(.5 + slopeX * 6., 0., 1.), 6.) * .7; liquid *= mix(.68, .52, through) * mix(1., .62, through * smoothstep(.84, 1., heat)); // an exposure a camera would choose
    c = mix(c, liquid, molten);
  }
  // Glowing haze between you and the wall
  float haze = 1. - exp(-dist * mix(.045, .02, smoothstep(5., 60., len))); return mix(c, hot * .5, haze * .4 * glow);
}
// Windows copies a function into every place that calls it before compiling, so each heavy one is called once. With three calls the first visit froze for ten seconds.
void main() {
  vec3 d = normalize(look * vec3((at01 * 2. - 1. - shift) * tanFov, -1.)), c = vec3(0.), hole = vec3(0.), o = eye, into = d; // o, into: the sight line where it enters the shaft
  float raw = 0., keep = 0., gone = 0., r = 0.; bool away = eye.y > len, enters = true, wallHit = false, open_air = away; // keep: how much of c covers the hole
  vec3 far = d, from = eye - vec3(0., len, 0.); float wide = 1., shade = 1.;
  if (away) {                                                 // standing on the other side
    enters = false;
    if (d.y < 0.) { vec3 q = eye + d * ((len - eye.y) / d.y); r = length(q.xz); float w = min(fwidth(r) * 1.2 + .002, .2); // it leaps at the horizon
      enters = r < 1. + w; keep = smoothstep(1. - w, 1. + w, r); o = vec3(q.xz * min(1., .999 / max(r, 1e-3)), len).xzy; }
  } else if (through < .5) {                                  // at home, looking at the floor
    float down = dot(floorUp, d), t = -dot(floorUp, eye) / min(down, -1e-4); vec3 p = eye + d * t; r = length(p.xz);
    if (down > -.004) r = 99.;
    float w = fwidth(length(d.xz)) * EYE * 1.3 + .0015, cut = step(.001, open);
    if (r > 1. - w || cut < .5) {
      vec3 ground = down < 0. || isVideo < .5 ? floorAt(d, p, r) : lin(texture(video, clamp((at01 - .5) * videoFit + .5, .002, .998)).rgb); raw = isVideo;
      float edge = max(r - 1., 0.);
      ground *= 1. - cut * (.5 * exp(-edge * 26.) + .22 * exp(-edge * 5.));                          // the floor darkens where it is cut
      ground += cut * (ground + .02) * hot * glow * open * (.5 * exp(-edge * 7.) + .07 * exp(-edge * 1.6)); // and catches the glow
      ground += cut * roomLight * .22 * (1. - smoothstep(.004, .012, abs(edge - .009))) * (.5 + .5 * dot(p.xz / max(length(p.xz), 1e-3), vec2(-.6, .8))); // a fine beveled edge
      c = ground;
    }
    enters = r < 1. + w && cut > .5; o = p; o.xz *= min(1., .9995 / max(r, 1e-4)); gone = t;
    if (enters) { keep = smoothstep(1. - w, 1. + w, r); raw *= keep;
      into = normalize(d + glow * .006 * (1. - smoothstep(.55, 1., r)) * (vec3(noise(d.xz * 34. + time * 1.3), 0., noise(d.zx * 34. - time * 1.1 + 9.)) - vec3(.5, 0., .5))); }
  }
  // Inside the shaft: the falling disc, the room behind you, the wall, or out the other end
  float A = dot(into.xz, into.xz) + 1e-9, B = dot(o.xz, into.xz), C = dot(o.xz, o.xz) - HOLE, t = (-B + sqrt(max(B * B - A * C, 0.))) / A;
  vec3 p = o + into * t; float top = -dot(floorUp.xz, p.xz) / floorUp.y;
  if (enters) {
    bool disc = false; vec3 at = vec3(0.);
    if (plug < len && into.y > 0.) { float tp = dot(floorUp, vec3(0., plug, 0.) - o) / dot(floorUp, into); at = o + into * tp - vec3(0., plug, 0.); disc = tp > -.02 && dot(at.xz, at.xz) < 1.; }
    if (disc) { float e = 1. - smoothstep(.93, 1., length(at.xz)) * .6; // the drilled-out disc of floor, dropping away
      hole = floorAt(normalize(at - eye), at, length(at.xz)) * e / (1. + plug * plug * .5) + hot * glow * .1 * smoothstep(0., 2., plug); }
    else if (into.y < 0. && p.y < 0.) hole = roomLight * (1.3 - .5 * length((o + into * (-o.y / into.y)).xz)); // looking back down: your room's ceiling
    else if (p.y < len) wallHit = true;
    else {
      vec3 q = o + into * ((len - o.y) / into.y); float rim = length(q.xz), a = atan(q.z, q.x + 1e-6), polar = min(rim, 1.) * 1.665;
      vec3 dome = vec3(cos(a) * sin(polar), cos(polar), sin(a) * sin(polar)); // the whole sky and horizon squeezed into the opening
      open_air = true; far = normalize(mix(dome, into, fish)); wide = mix(11., 1., fish); from = vec3(0., 1.6, 0.); shade = 1. - .75 * smoothstep(.9, 1., rim) * (1. - fish);
    }
  }
  if (wallHit) hole = wall(p, into, gone + t, p.y - top);
  if (open_air) { vec3 view = outside(far, wide, from) * shade; if (away) c = view; else hole = view; }
  if (away && d.y < 0.) { c *= 1. - .6 * exp(-max(r - 1., 0.) * 7.); c += incandescent(.6) * .05 * glow * exp(-max(r - 1., 0.) * 3.); }
  if (enters) c = mix(hole, c, keep);
  result = vec4(c, raw);
}`.replace(/EYE/g, EYE.toFixed(2));

const VERTEX = 'out vec2 at01; void main() { at01 = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';

// Film response, speed blur, rain and grain. The live camera picture passes through nearly untouched.
const FINISH = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, speed: { value: 0 }, rain: { value: 0 }, snow: { value: 0 }, aspect: { value: 1 }, dark: { value: 0 }, shift: { value: new THREE.Vector2() } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: /* glsl */`uniform sampler2D tDiffuse; uniform float time, speed, rain, snow, aspect, dark; uniform vec2 shift; varying vec2 vUv;
    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    vec3 film(vec3 x) { x *= .82; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
    void main() {
      vec2 c = vUv - .5; vec4 s = texture2D(tDiffuse, vUv);
      if (speed > .01) { vec2 mid = .5 + shift * .5; for (int i = 1; i < 11; i++) s += texture2D(tDiffuse, mid + (vUv - mid) * (1. - speed * .055 * (float(i) + hash(vUv * 713. + time) - .5) / 10.)); s /= 11.; }
      vec3 col = mix(pow(film(s.rgb), vec3(1. / 2.2)), pow(clamp(s.rgb, 0., 1.), vec3(1. / 2.2)), clamp(s.a, 0., 1.));
      for (int i = 0; i < 3; i++) { if (rain + snow < .01) break; float k = float(i), z = 1. + k * .8; vec2 q = vec2(c.x * aspect, c.y);
        if (snow > .01) { q = q * z * 9. + vec2(sin(time * .6 + k * 2. + c.y * 5.) * .5, time * (.9 + k * .2)); vec2 id = floor(q), f = fract(q) - .5 - (vec2(hash(id), hash(id + 7.)) - .5) * .7; col += (1. - dark * .7) * .75 * snow * (1. - smoothstep(.02, .09, length(f))) * step(.45, hash(id + 3.)); }
        else { q = vec2((q.x + q.y * .06) * z * 34., q.y * z * 1.7 + time * (4.6 + k)); vec2 id = vec2(floor(q.x), 0.); q.y += hash(id) * 9.; id.y = floor(q.y); vec2 f = fract(q); col += (1. - dark * .6) * .17 * rain * (1. - smoothstep(0., .09, abs(f.x - .5))) * smoothstep(0., .3, f.y) * (1. - smoothstep(.3, .55, f.y)) * step(.55, hash(id + 5.)); } }
      col *= 1. - .34 * smoothstep(.35, .95, length(c * vec2(min(aspect, 1.3), min(1. / aspect, 1.3)))) * (1. - s.a * .6);
      col += (hash(vUv * 917. + fract(time)) - .5) * .018; gl_FragColor = vec4(col, 1.);
    }`,
};

export function createTunnel(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), camera = new THREE.PerspectiveCamera(50, 1, .02, 400);
  const blank = new THREE.DataTexture(new Uint8Array([90, 100, 110, 255]), 1, 1); blank.needsUpdate = true;
  const strataData = new Uint8Array(STRATA * 4), strataNow = new Float32Array(STRATA * 4), strata = new THREE.DataTexture(strataData, STRATA, 1);
  strata.minFilter = strata.magFilter = THREE.LinearFilter;
  const v3 = (...a) => ({ value: new THREE.Vector3(...a) }), f1 = value => ({ value });
  const u = {
    eye: v3(), look: { value: new THREE.Matrix3() }, toWorld: { value: new THREE.Matrix3() }, tanFov: { value: new THREE.Vector2(1, 1) }, videoFit: { value: new THREE.Vector2(1, 1) }, facing: { value: new THREE.Vector2(1, 0) }, shift: { value: new THREE.Vector2() }, pixel: f1(.001),
    time: f1(0), len: f1(SHORT), open: f1(0), plug: f1(0), fish: f1(0), daylight: f1(1), wet: f1(0), cloud: f1(.2), water: f1(0), night: f1(0), lowSun: f1(0), murk: f1(1), isVideo: f1(0), envMix: f1(0), through: f1(0), arrive: f1(0), glow: f1(0), gainA: f1(1), gainB: f1(1),
    floorUp: v3(0, -1, 0), roomLight: v3(.9, .87, .84), skyLight: v3(1, 1, 1), hot: v3(), tintA: v3(1, 1, 1), tintB: v3(1, 1, 1), hSoil: f1(.42),
    strata: { value: strata }, room: { value: blank }, envA: { value: blank }, envB: { value: blank }, video: { value: blank },
    wood: { value: blank }, woodRelief: { value: blank }, soil: { value: blank }, soilRelief: { value: blank }, rock: { value: blank }, rockRelief: { value: blank }, crackRelief: { value: blank },
  };
  scene.add(Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, vertexShader: VERTEX, fragmentShader: FRAGMENT, depthTest: false, depthWrite: false })), { frustumCulled: false }));
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .26, .5, 1.3), finish = new ShaderPass(FINISH);
  composer.addPass(new RenderPass(scene, flat)); composer.addPass(bloom); composer.addPass(finish);

  // --- Photographs: small ones first, so sweeping across the globe never waits; the full one when you settle on a place
  const loader = new THREE.TextureLoader(), cache = new Map();
  const load = (name, tile) => {
    if (!cache.has(name)) cache.set(name, loader.loadAsync(file(name)).then(t => {
      t.wrapS = THREE.RepeatWrapping; t.wrapT = tile ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
      if (tile) t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); renderer.initTexture(t); return t;
    }, error => { cache.delete(name); throw error; }));
    return cache.get(name);
  };
  let shown = { name: '', gain: 1 }, asked = { key: '' }, fading = null, big = ''; // big: which photograph is on screen at full size
  const drop = (name, t) => { cache.delete(name); t.dispose(); };
  async function show(next, full) {
    full ||= asked.full && asked.name === next.name; // a change of light must not cancel the sharp picture
    const key = [next.name, next.gain, next.water, next.low, full].join(); if (key === asked.key) return;
    const mine = asked = { key, full, name: next.name };
    let sharp = full, t;
    try { t = await load(full ? next.name : `${next.name}-small`); } catch { sharp = false; t = await load(`${next.name}-small`).catch(() => null); }
    while (fading) await fading;
    if (mine !== asked || !t) { if (sharp && t && asked.name !== next.name && big !== next.name) drop(next.name, t); return; } // someone moved on while this one was on its way
    fading = (async () => {
      u.envB.value = t; u.gainB.value = next.gain; u.tintB.value.fromArray(next.tint);
      const same = shown.name === next.name && shown.water === next.water; if (!shown.name || shown.water !== next.water) u.water.value = next.water;
      const start = performance.now(), time = shown.name ? (same ? 500 : 380) : 1;
      await new Promise(done => { api.fade = now => { u.envMix.value = smooth(0, 1, (now - start) / time); if (now - start >= time) { api.fade = null; done(); } }; });
      const old = u.envA.value; u.envA.value = t; u.envMix.value = 0; u.gainA.value = next.gain; u.tintA.value.copy(u.tintB.value);
      if (big && old !== t) drop(big, old);
      big = sharp ? next.name : ''; shown = next;
    })();
    await fading; fading = null;
  }

  let nightGoal = 0, lowGoal = 0, middle = null, biome = 'sea', altitude = 40, zoom = 1, view = { w: 1, h: 1 }, wetGoal = 0, cloudGoal = .2, rainKind = 'rain', plug = 0, plugSpeed = 0, plugTime = 0, plugFrom = 0, drilled = false, seen = null, feedAt = 0, feedTexture = null, lastTravel = 0;
  const goal = new Float32Array(STRATA * 4), skyGoal = new THREE.Vector3(1, 1, 1), roomGoal = new THREE.Vector3(.9, .87, .84);
  const tiny = Object.assign(document.createElement('canvas'), { width: 4, height: 4 }).getContext('2d', { willReadFrequently: true });
  const DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0), FLIP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
  const q = new THREE.Quaternion(), inv = new THREE.Quaternion(), m4 = new THREE.Matrix4(), fwd = new THREE.Vector3();

  function currentScene() {
    const when = altitude > 9 ? 0 : altitude > -6 ? 1 : 2, [name, gain] = SCENES[biome][when], low = when === 1 && !/sunrise|sunset/.test(name);
    const dusk = low ? clamp((altitude + 6) / 15) : 1, iceNight = biome === 'ice' && when === 2;
    return { name, gain: Math.round(gain * (low ? .55 + .6 * dusk : 1) * 20) / 20 || gain, low, water: biome === 'sea' ? 1 : biome === 'ice' ? 2 : 0, when, tint: low ? [1.3, .88, .66] : iceNight ? [.7, .85, 1.25] : when === 2 && name !== 'shanghai_bund' ? [.8, .92, 1.2] : [1, 1, 1] };
  }
  function changeSky(full = false) {
    const s = currentScene(), p = photos[s.name], c = s.water === 1 && s.when === 2 ? [.6, .7, .9] : p.sky.map(v => Math.min(v, 1.6));
    skyGoal.set(c[0] * s.gain, c[1] * s.gain, c[2] * s.gain).multiplyScalar(1 - cloudGoal * .3); show(s, full);
    nightGoal = s.when === 2 ? 1 : 0; lowGoal = s.low && biome !== 'city' ? 1 : 0; u.murk.value = biome === 'city' || biome === 'forest' ? 0 : 1; // windows and leaves are too easily taken for sky
  }

  const api = {
    renderer, camera, fade: null,
    async load(onProgress) {
      const jobs = [['room', 'brown_photostudio_01'], ['wood', 'wood_floor', 1], ['woodRelief', 'wood_floor-relief', 1], ['soil', 'brown_mud_dry', 1], ['soilRelief', 'brown_mud_dry-relief', 1], ['rock', 'rock_face_03', 1], ['rockRelief', 'rock_face_03-relief', 1], ['crackRelief', 'mud_cracked_dry_03-relief', 1]];
      const small = [...new Set(Object.values(SCENES).flat().map(s => s[0]))]; let done = 0; const step = () => onProgress?.(++done / (jobs.length + small.length));
      const tryLoad = (name, tile) => load(name, tile).catch(() => load(name, tile)).catch(() => null); // one lost picture must not keep the window shut
      await Promise.all([...jobs.map(([slot, name, tile]) => tryLoad(name, tile).then(t => { if (t) u[slot].value = t; step(); })), ...small.map(n => tryLoad(`${n}-small`).then(step))]);
    },
    /** Heat and matter along the line. Soil and crust are drawn thicker than life at both ends, or they could not be seen. */
    setLayers(layers) {
      const total = layers.length ? layers.at(-1).endKm : 1;
      for (let i = 0; i < STRATA; i++) {
        const s = i / (STRATA - 1), end = Math.min(s, 1 - s), id = layers.find(l => s * total <= l.endKm + 1e-6)?.id ?? 'crust';
        const cool = smooth(.03, .17, end), h = id === 'crust' ? .02 : HEAT[id] * cool + .02;
        goal.set([h, 0, id === 'outer-core' || id === 'inner-core' ? 1 : 0, 1], i * 4);
      }
    },
    setPlace(kind) { biome = SCENES[kind] ? kind : 'grass'; changeSky(); },
    setSky(sun, weather) {
      altitude = sun.altitude; cloudGoal = weather ? clamp((weather.cloud - .45) / .55) : 0;
      wetGoal = Math.max(weather?.rain ?? 0, weather?.snow ?? 0); rainKind = (weather?.snow ?? 0) > (weather?.rain ?? 0) ? 'snow' : 'rain'; changeSky();
    },
    /** Turn the far side so that its best view lies ahead of someone landing with this yaw. Call it when the exit is only a speck. */
    face(yaw) { const r = yaw * Math.PI / 180, here = Math.atan2(-Math.cos(r), -Math.sin(r)), want = ((BEST[currentScene().name] ?? .5) - .5) * 2 * Math.PI, t = want - here; u.facing.value.set(Math.cos(t), Math.sin(t)); },
    /** Fetch the full-size photograph of where the line comes out. */
    settle() { changeSky(true); },
    /** What the picture of the far side really shows. */
    get photo() { return { ...photos[currentScene().name], sea: biome === 'sea' }; },
    setZoom(z) { zoom = clamp(z, .7, 1.8); return zoom; },
    /** Where the middle of the uncovered part of the screen is, from -1 to 1 (up is positive). */
    setMiddle(y) { middle = y; },
    resize(w, h, ratio) {
      view = { w, h }; renderer.setPixelRatio(1); const W = Math.round(w * ratio), H = Math.round(h * ratio);
      renderer.setSize(W, H, false); composer.setPixelRatio(1); composer.setSize(W, H); bloom.setSize(W / 2, H / 2);
    },
    /** A playing video element to use as the floor, or null for the photographed room. */
    setFloor(video) {
      feedTexture?.dispose(); feedTexture = video ? new THREE.VideoTexture(video) : null; if (feedTexture) feedTexture.generateMipmaps = false;
      seen = video; u.video.value = feedTexture ?? blank; u.isVideo.value = video ? 1 : 0; if (!video) roomGoal.set(.9, .87, .84);
    },

    /** Prepares the big shader without freezing the page, where the browser can. A lost graphics context never answers, hence the limit. */
    async warmUp() {
      renderer.setRenderTarget(composer.readBuffer); const ready = renderer.compileAsync(scene, flat); renderer.setRenderTarget(null);
      await Promise.race([ready, new Promise(done => setTimeout(done, 30000))]);
    },
    /**
     * world: the phone's or mouse's camera pose, y up, -z north. axis: unit vector the bore follows.
     * open: 0 floor untouched, 1 drilled. fall: 0 at home, 1 standing on the other side. there: pose over there (y is their up).
     */
    draw(dt, { world, axis, open, fall, there }) {
      const now = performance.now(), slow = 1 - Math.exp(-dt * 2.4), ease = 1 - Math.exp(-dt * 6);
      api.fade?.(now); u.time.value = (u.time.value + dt) % 3600;
      const travel = smooth(.08, .92, fall), up = smooth(.83, 1, fall), len = lerp(SHORT, LONG, smooth(0, .16, fall));
      u.len.value = len; u.fish.value = smooth(.55, .9, fall); u.hSoil.value = lerp(.42, 1.6, smooth(0, .16, fall));

      let hottest = 0;
      for (let i = 0; i < strataNow.length; i++) { strataNow[i] += (goal[i] - strataNow[i]) * ease; strataData[i] = clamp(strataNow[i]) * 255; }
      for (let i = 0; i < STRATA; i++) hottest = Math.max(hottest, strataNow[i * 4]);
      strata.needsUpdate = true;
      const h = smooth(.3, 1, hottest); u.glow.value = h; u.hot.value.set(1, .2 + .5 * h * h, .03 + .3 * h * h * h).multiplyScalar(.35 + h * 1.1);

      // The cut disc of floor drops away, or comes back up and seats itself.
      const want = open > .5; u.open.value = open > .02 || plug > .002 ? 1 : 0;
      // Timed to the sound: the cut disc breaks free, or seats again, 0.52 s after the change.
      if (want !== drilled) { drilled = want; plugTime = want && plug > .05 ? .52 : 0; plugFrom = Math.min(plug, SHORT); plugSpeed = 0; }
      plugTime += dt;
      if (!want) plug = plugFrom * Math.max(0, 1 - (plugTime / .52) ** 2);
      else if (plugTime < .52) plug = .012 * smooth(0, .4, plugTime);
      else { plugSpeed += dt * 7; plug = Math.min(plug + plugSpeed * dt, LONG + 1); }
      u.plug.value = fall > .02 ? LONG + 1 : plug;

      if (seen && now - feedAt > 400 && seen.videoWidth) { // the shaft is lit by whatever light the camera sees
        feedAt = now; tiny.drawImage(seen, 0, 0, 4, 4); const px = tiny.getImageData(0, 0, 4, 4).data, s = [0, 0, 0];
        for (let i = 0; i < 64; i += 4) for (let c = 0; c < 3; c++) s[c] += (px[i + c] / 255) ** 2.2 / 16; roomGoal.fromArray(s).multiplyScalar(2.2).addScalar(.06);
        const va = seen.videoWidth / seen.videoHeight, sa = view.w / view.h; u.videoFit.value.set(va > sa ? sa / va : 1, va > sa ? 1 : va / sa);
      }
      u.roomLight.value.lerp(roomGoal, slow); u.skyLight.value.lerp(skyGoal, slow); u.cloud.value = lerp(u.cloud.value, cloudGoal, slow); u.night.value = lerp(u.night.value, nightGoal, ease); u.lowSun.value = lerp(u.lowSun.value, lowGoal * clamp((9 - altitude) / 6), ease);

      // Camera
      q.setFromUnitVectors(DOWN, axis).multiply(FLIP); inv.copy(q).invert(); camera.quaternion.copy(inv).multiply(world);
      fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
      camera.position.copy(fwd).multiplyScalar(-EYE * (1 - smooth(0, .12, fall))); // pivots around the hole, so its walls slide past each other
      camera.position.y += travel * (len + .1) + up * 1.6;
      if (up > 0) camera.quaternion.slerp(there, up);
      const half = 27 * Math.PI / 180 / zoom, tan = Math.tan(half), aspect = view.w / view.h, rest = 2 * Math.atan(aspect < 1 ? tan / aspect : tan) * 180 / Math.PI;
      camera.fov = lerp(Math.min(rest, 104), clamp(66 / zoom, 35, 90), smooth(.08, .3, fall)); camera.aspect = aspect;
      const ty = Math.tan(camera.fov * Math.PI / 360); u.tanFov.value.set(ty * aspect, ty); u.pixel.value = 2 * ty / view.h;
      u.eye.value.copy(camera.position); u.look.value.setFromMatrix4(m4.makeRotationFromQuaternion(camera.quaternion)); u.toWorld.value.setFromMatrix4(m4.makeRotationFromQuaternion(q));
      // Your floor's own "up" seen from the bore; near the horizon it leans back so the hole keeps its shape.
      const n = u.floorUp.value.copy(UP).applyQuaternion(inv); if (n.y > -.55) { const s = Math.sqrt(1 - .55 * .55) / Math.max(Math.hypot(n.x, n.z), 1e-6); n.set(n.x * s, -.55, n.z * s); }
      u.through.value = fall > 0 && camera.position.dot(n) < .45 ? 1 : 0;

      const speed = Math.abs(travel - lastTravel) / Math.max(dt, .001); lastTravel = travel;
      u.shift.value.y = lerp(u.shift.value.y, middle ?? 0, Math.min(1, dt * 5));
      const F = finish.uniforms; F.shift.value.copy(u.shift.value); F.time.value = u.time.value; F.speed.value = lerp(F.speed.value, clamp(speed * 1.6), .3); F.aspect.value = aspect; F.dark.value = altitude < -6 ? 1 : 0;
      F.rain.value = lerp(F.rain.value, rainKind === 'rain' ? wetGoal * up : 0, slow); F.snow.value = lerp(F.snow.value, rainKind === 'snow' ? wetGoal * up : 0, slow);
      composer.render(dt);
    },
  };
  return api;
}
