// The paper tunnel book. Everything lives in "tunnel space": the hole in your floor is at y = 0, the line
// of sight runs along +y, and the far exit is at y = length, where +y is the other side's own "up".
import * as THREE from 'three';

THREE.ColorManagement.enabled = false; // colors are picked by eye in sRGB and written straight out

const RINGS = 38, EYE = 2.9, SHORT = 4.1, LONG = 95, LAYERS = 4;
const COLORS = {
  turf: '#5f8f4e', soil: '#6b4230', crust: '#8a5a44', 'upper-mantle': '#b8452f', 'lower-mantle': '#e0662b',
  'outer-core': '#f6a821', 'inner-core': '#fff0b8',
};
// How each layer's paper is cut: 0 grass blades, 1 rough rock, 2 slow rolling mantle, 3 liquid waves.
const CUTS = { turf: 0, soil: 1, crust: 1, 'upper-mantle': 2, 'lower-mantle': 2, 'outer-core': 3, 'inner-core': 3 };
const BIOMES = ['city', 'forest', 'desert', 'grass', 'ice', 'sea', 'mountain'];
// Four cut-out layers from the nearest to the farthest, then the ground they stand on.
const SCENERY = {
  city: ['#2c4a57', '#47697a', '#6f93a0', '#9db8bf', '#7d8a86'],
  forest: ['#1f4a3a', '#33684c', '#5b8a66', '#94b39a', '#4a7550'],
  desert: ['#b0603a', '#cd8248', '#e0a566', '#ecc692', '#d99a5b'],
  grass: ['#4d7d3f', '#6f9c4e', '#94b566', '#b9cc92', '#79a352'],
  ice: ['#7fb0c4', '#a4cad6', '#c6e0e6', '#dfeff1', '#e4f1f2'],
  sea: ['#14586b', '#1f7488', '#3f96a3', '#7dbabd', '#17667a'],
  mountain: ['#3b4a55', '#56697a', '#7d91a0', '#a9b9c2', '#66786a'],
};

const NOISE = /* glsl */`
  float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  float hash2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + 1.), f.x), f.y);
  }
  float fbm(vec2 p) { return noise(p) * .55 + noise(p * 2.1 + 7.) * .3 + noise(p * 4.3 + 3.) * .15; }
  float grain(vec2 p) { return (noise(p * 90.) - .5) * .05 + (noise(vec2(p.x * 14., p.y * 160.)) - .5) * .045; }
`;

const EDGE = /* glsl */`
  uniform float time;
  // Radius of the cut edge of one ring. Whole-number frequencies keep it seamless around the circle.
  float edge(float a, float seed, float cut) {
    float s = seed * 6.283, r;
    if (cut < .5) r = .03 * sin(a * 3. + s) - .06 * abs(fract(a * 14.0056 + seed) - .5) * (1. + hash(floor(a * 14.0056 + seed)));
    else if (cut < 1.5) r = .035 * sin(a * 5. + s) + .024 * sin(a * 13. + s * 2.) + .014 * sin(a * 29. + s * 3.);
    else if (cut < 2.5) r = .05 * sin(a * 4. + s + time * .1) + .032 * sin(a * 9. - s + time * .07);
    else r = .034 * sin(a * 7. + s + time * .45) + .02 * sin(a * 12. - s * 2. - time * .6);
    return 1. + r;
  }
`;

const mod = (a, n) => ((a % n) + n) % n;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** What the sky looks like for a sun altitude in degrees. */
function skyColors(alt, cloud) {
  const stops = [
    [-18, '#0b1626', '#13263a', .26], [-8, '#152b45', '#3a4a68', .36], [-2, '#33507a', '#d9785a', .6],
    [4, '#5b8fb0', '#f3b27a', .85], [14, '#4f9cc0', '#bfe0de', 1], [90, '#3488b8', '#a9d8e2', 1.06]];
  let i = 0; while (i < stops.length - 2 && alt > stops[i + 1][0]) i++;
  const a = stops[i], b = stops[i + 1], t = clamp((alt - a[0]) / (b[0] - a[0]));
  const mix = k => new THREE.Color(a[k]).lerp(new THREE.Color(b[k]), t);
  const top = mix(1), low = mix(2), light = lerp(a[3], b[3], t), gray = new THREE.Color('#9fb0b5').multiplyScalar(light);
  return { top: top.lerp(gray, cloud * .6), low: low.lerp(gray, cloud * .55), light: light * (1 - cloud * .16) };
}

export function createTunnel(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0, 0);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, .02, 400);
  const shared = {
    time: { value: 0 }, len: { value: SHORT }, open: { value: 0 }, skyTop: { value: new THREE.Color() }, skyLow: { value: new THREE.Color() },
    light: { value: 1 }, night: { value: 0 }, pop: { value: 0 }, cloud: { value: .2 }, sunDir: { value: new THREE.Vector3(0, 1, 0) },
  };
  const material = (o, uniforms = {}) => new THREE.ShaderMaterial({ ...o, uniforms: { ...shared, ...uniforms } });
  const inHole = { stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: 1, stencilZPass: THREE.KeepStencilOp };
  const masked = [];
  const hidden = m => { masked.push(m); return m; };

  // --- Your floor: paper boards that slide by as you turn
  const floorMat = material({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: `uniform mat3 toWorld; varying vec3 d; void main() { d = toWorld * position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); }`,
    fragmentShader: /* glsl */`varying vec3 d; ${NOISE}
      void main() {
        vec3 v = normalize(d), col; float down = -v.y;
        vec2 p = v.xz / max(down, .03) * 2.2;
        float row = floor(p.x), plank = floor(p.y * .28 + hash(row) * 7.), id = hash(row * 3.7 + plank * 11.3);
        vec2 f = vec2(fract(p.x), fract(p.y * .28 + hash(row) * 7.));
        col = mix(vec3(.105, .235, .262), vec3(.15, .315, .335), id);
        float g = noise(vec2(p.x * 16. + noise(p * vec2(1.5, .5)) * 5., p.y * .7 + id * 40.));
        col += (g - .5) * .045 + grain(p * .25);
        float gap = min(f.x, 1. - f.x), end = min(f.y, 1. - f.y) * 3.5, w = fwidth(p.x) + .012;
        float seam = min(smoothstep(0., w * 2., gap), smoothstep(0., w * 2., end));
        col *= mix(.5, 1., seam); col += .05 * smoothstep(.09, .02, f.x) * seam;
        float far = smoothstep(.34, .04, down);
        // Above the skirting board: striped wallpaper
        float a = atan(v.x, v.z) * 11.459, stripe = smoothstep(.47, .5, abs(fract(a) - .5)) + step(.0, sin(a * 3.14159)) * .35;
        vec3 wall = mix(vec3(.12, .26, .29), vec3(.155, .32, .345), stripe) + grain(v.xy * 3.);
        wall = mix(vec3(.09, .19, .21), wall, smoothstep(-.02, -.012, v.y));
        col = mix(col * mix(1., .72, far), wall, smoothstep(-.105, -.1, v.y));
        gl_FragColor = vec4(col, 1.);
      }`,
  }, { toWorld: { value: new THREE.Matrix3() } });
  const floor = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), floorMat);
  floor.renderOrder = -10; floor.frustumCulled = false; scene.add(floor);

  // --- The hole: a stencil the size of the opening, and the torn paper lip around it
  // The disc's middle point has no angle: atan(0, 0) is garbage on some phones and erased the whole hole, hence the 1e-6.
  const rimVertex = /* glsl */`${NOISE}${EDGE} uniform float open; attribute float lip; varying float vLip; varying vec2 vP;
    void main() {
      float a = atan(position.z, position.x + 1e-6), torn = .022 * sin(a * 11.) + .016 * sin(a * 23. + 1.) + .01 * sin(a * 47.);
      float r = length(position.xz) * (1.04 + torn * (1. - lip)) * open + lip * (.075 + .03 * sin(a * 5. + 2.) + .02 * sin(a * 17.)) * smoothstep(0., .3, open);
      vLip = lip; vP = vec2(cos(a), sin(a)) * r;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(vP.x, position.y, vP.y, 1.);
    }`;
  const disc = new THREE.CircleGeometry(1, 220).rotateX(Math.PI / 2);
  disc.setAttribute('lip', new THREE.Float32BufferAttribute(new Float32Array(disc.attributes.position.count), 1));
  const mask = new THREE.Mesh(disc, material({
    side: THREE.DoubleSide, colorWrite: false, depthWrite: false, depthTest: false, vertexShader: rimVertex, fragmentShader: 'void main() { gl_FragColor = vec4(1.); }',
    stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp,
  }));
  mask.renderOrder = -9; scene.add(mask);

  const band = (lift, width) => {
    const n = 220, pos = [], lip = [], index = [];
    for (let i = 0; i <= n; i++) {
      const a = i / n * Math.PI * 2, x = Math.cos(a), z = Math.sin(a);
      pos.push(x, 0, z, x * width, lift, z * width); lip.push(0, 1);
      if (i < n) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry(); g.setIndex(index);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('lip', new THREE.Float32BufferAttribute(lip, 1));
    return g;
  };
  const shade = new THREE.Mesh(band(0, 1.34), material({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, depthTest: false, vertexShader: rimVertex,
    fragmentShader: 'varying float vLip; void main() { gl_FragColor = vec4(.01, .05, .06, .55 * pow(1. - vLip, 1.6)); }',
  }));
  const lip = new THREE.Mesh(band(0, 1), material({
    side: THREE.DoubleSide, transparent: true, // drawn after its shadow, which is transparent too
    depthWrite: false, depthTest: false, vertexShader: rimVertex,
    fragmentShader: `${NOISE} varying float vLip; varying vec2 vP; void main() {
      float curl = sin(vLip * 3.14159);
      vec3 c = mix(vec3(.74, .83, .81), vec3(.95, .99, .97), curl) + grain(vP * 2.) * 1.6; c *= 1. - .22 * smoothstep(.75, 1., vLip);
      c *= .88 + .12 * dot(normalize(vP), vec2(-.6, -.8)); gl_FragColor = vec4(c, 1.); }`,
  }));
  shade.renderOrder = 20; lip.renderOrder = 21; scene.add(shade, lip);
  const front = [mask, shade, lip];

  // --- The rings of rock
  const ringGeo = new THREE.InstancedBufferGeometry(), SEG = 300, rp = [], ri = [];
  for (let i = 0; i <= SEG; i++) {
    const a = i / SEG * Math.PI * 2; rp.push(a, 0, 0, a, 1, 0);
    if (i < SEG) ri.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  ringGeo.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); ringGeo.setIndex(ri); ringGeo.instanceCount = RINGS;
  const own = new Float32Array(RINGS * 4), before = new Float32Array(RINGS * 3), tint = new Float32Array(RINGS * 3);
  const attr = (name, array, size) => { const b = new THREE.InstancedBufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage); ringGeo.setAttribute(name, b); return b; };
  const ownA = attr('own', own, 4), beforeA = attr('before', before, 3), tintA = attr('tint', tint, 3); // own: s, seed, cut, glow
  const rings = new THREE.Mesh(ringGeo, hidden(material({
    side: THREE.DoubleSide, ...inHole,
    vertexShader: /* glsl */`${NOISE}${EDGE} uniform float len; attribute vec4 own; attribute vec3 before, tint;
      varying vec3 vP, vTint; varying vec4 vOwn; varying vec3 vBefore;
      void main() {
        float a = position.x, r = position.y < .5 ? edge(a, own.y, own.z) : 14.;
        vP = vec3(cos(a) * r, own.x * len, sin(a) * r); vTint = tint; vOwn = own; vBefore = before;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.);
      }`,
    fragmentShader: /* glsl */`${NOISE}${EDGE} uniform float len, light; uniform vec3 skyLow;
      varying vec3 vP, vTint; varying vec4 vOwn; varying vec3 vBefore;
      void main() {
        float r = length(vP.xz), a = atan(vP.z, vP.x), inner = r - edge(a, vOwn.y, vOwn.z);
        // Follow the sight line back to the ring in front: near its edge, this ring lies in its shadow.
        vec3 c = cameraPosition; float y0 = vBefore.x * len, k = (y0 - c.y) / (vP.y - c.y);
        float shadow = 0.;
        if (c.y < y0 && vBefore.x >= 0.) {
          vec2 q = mix(c.xz, vP.xz, k) + vec2(-.012, -.02);
          shadow = exp(-max(0., edge(atan(q.y, q.x), vBefore.y, vBefore.z) - length(q)) * 17.);
        }
        vec3 col = vTint * (1. + grain(vP.xz * .5 + vOwn.y * 9.) * 2.2);
        col *= mix(1., .4 + .28 * vOwn.w, shadow);
        col += (vTint * .3 + .1) * smoothstep(.02, .004, inner);
        col *= 1. - .5 * smoothstep(.4, 3., inner);
        col += vTint * vOwn.w * .16;
        col = mix(col, col * (.5 + skyLow * .75), smoothstep(.72, 1., vOwn.x));
        gl_FragColor = vec4(col, 1.);
      }`,
  })));
  rings.frustumCulled = false; scene.add(rings);

  // --- The far side: sky, ground and pop-up scenery
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 48, 32), hidden(material({
    side: THREE.BackSide, depthWrite: false, ...inHole,
    vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`uniform vec3 skyTop, skyLow, sunDir; uniform float time, cloud, night, fish, light; varying vec3 d; ${NOISE}
      void main() {
        // Down the hole the whole sky is squeezed into the opening, like a fisheye; it relaxes as you arrive.
        vec3 v = normalize(d); float polar = min(acos(clamp(v.y, -1., 1.)) * fish, 3.1), a = atan(v.z, v.x + 1e-6);
        v = vec3(cos(a) * sin(polar), cos(polar), sin(a) * sin(polar));
        float up = clamp(1. - polar / 1.62, 0., 1.), wob = (noise(vec2(a * 0. + v.x * 3., v.z * 3.)) - .5) * .05;
        float s = (up + wob) * 7., band = floor(s), f = fract(s);
        vec3 col = mix(skyLow, skyTop, clamp(pow(band / 6., .8), 0., 1.));
        col *= 1. - .1 * smoothstep(.16, 0., f) ;
        vec2 plane = v.xz / (.35 + max(v.y, 0.));
        float fine = 13. / (1. + .13 * (fish - 1.)); vec2 cell = floor(plane * fine), at = fract(plane * fine) - .5 - (vec2(hash2(cell), hash2(cell + 9.)) - .5) * .7;
        float star = smoothstep(.09, .05, (abs(at.x) + abs(at.y)) * (1. + 2. * hash2(cell + 3.))) * step(.72, hash2(cell + 5.));
        col += star * night * (.6 + .4 * sin(time * 1.4 + hash2(cell) * 40.)) * vec3(.95, .93, .78) * smoothstep(.02, .2, v.y);
        float sd = acos(clamp(dot(v, normalize(sunDir)), -1., 1.)), ray = .165 + .022 * cos(atan(dot(v, normalize(cross(sunDir, vec3(.1, 1, .2)))), v.y - sunDir.y) * 16.);
        float e = fwidth(sd) + .002, sunny = smoothstep(-.1, .02, sunDir.y);
        col = mix(col, vec3(.98, .75, .36), smoothstep(ray + e, ray, sd) * sunny * (1. - cloud * .5));
        col = mix(col, vec3(1., .93, .7), smoothstep(.115 + e, .115, sd) * sunny * (1. - cloud * .4));
        for (int i = 0; i < 3; i++) {
          float n = fbm(plane * (1.7 + float(i) * .8) + vec2(time * (.012 + float(i) * .006), float(i) * 9.)), cut = mix(.95, .4, pow(cloud, .7)) + float(i) * .035;
          float w = fwidth(n) + .004, m = smoothstep(cut, cut + w, n), under = smoothstep(cut - .05, cut + .02, n) * (1. - m);
          vec3 paper = mix(vec3(.97, .99, .97), vec3(.7, .77, .79), cloud * (.35 + .25 * float(i))) * (.14 + .88 * light) * (1. - .09 * float(2 - i) * cloud);
          col *= 1. - .18 * under; col = mix(col, paper + grain(plane * 2.), m * smoothstep(-.02, .1, v.y));
        }
        gl_FragColor = vec4(col + grain(plane * 1.3) * .8, 1.);
      }`,
  }, { fish: { value: 8 } })));
  sky.renderOrder = -5; scene.add(sky);

  const groundMat = hidden(material({
    side: THREE.DoubleSide, ...inHole,
    vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`uniform vec3 ground, skyLow; uniform float light, time, water; varying vec3 p; ${NOISE}
      void main() {
        float r = length(p.xz), a = atan(p.z, p.x);
        float s = r * 1.3 - water * time * .25 + .25 * sin(a * 6.) + .15 * sin(a * 11. + 2.), f = fract(s);
        vec3 c = ground * (.93 + .1 * hash(floor(s))) * (1. - .16 * smoothstep(.2, 0., f)) + .05 * smoothstep(.93, 1., f);
        c += grain(p.xz * .4); c = mix(c * light, skyLow, smoothstep(14., 90., r) * .8);
        c *= mix(.55, 1., smoothstep(1., 1.5, r)); gl_FragColor = vec4(c, 1.);
      }`,
  }, { ground: { value: new THREE.Color() }, water: { value: 0 } }));
  const ground = new THREE.Mesh(new THREE.RingGeometry(1.0, 140, 160, 24).rotateX(-Math.PI / 2), groundMat);
  scene.add(ground);

  const sceneryGeo = new THREE.InstancedBufferGeometry(), sp = [], si = [];
  const AROUND = 200, TALL = 8;
  for (let i = 0; i <= AROUND; i++) for (let j = 0; j <= TALL; j++) {
    sp.push(i / AROUND, j / TALL, 0);
    if (i < AROUND && j < TALL) { const a = i * (TALL + 1) + j, b = a + TALL + 1; si.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  sceneryGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sceneryGeo.setIndex(si); sceneryGeo.instanceCount = LAYERS;
  sceneryGeo.setAttribute('which', new THREE.InstancedBufferAttribute(new Float32Array([3, 2, 1, 0]), 1));
  const paints = { value: Array.from({ length: LAYERS }, () => new THREE.Color()) };
  const biomeU = { value: 5 }, growU = { value: 1 }, seedU = { value: 0 }, townU = { value: 1 };
  const scenery = new THREE.Mesh(sceneryGeo, hidden(material({
    side: THREE.DoubleSide, alphaToCoverage: true, ...inHole,
    // pop = 0: cut-outs lie flat, leaning in over the hole's rim. pop = 1: they stand up around you.
    vertexShader: /* glsl */`uniform float pop, grow, len; attribute float which; varying vec2 q; varying float vWhich;
      void main() {
        float a = position.x * 6.2831853, near = 1.03 + which * .012, wide = 6. + which * 4.2;
        float size = mix(.62 - which * .02, 2.6 + which * 1.5, pop) * grow, h = position.y * size, tilt = pop * 1.5707963;
        float r = mix(near, wide, pop) - h * cos(tilt), y = len + .012 + (LIFT - which) * .02 * (1. - pop) + h * sin(tilt) + pop * .28;
        q = vec2(position.x, position.y); vWhich = which;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(cos(a) * r, y, sin(a) * r, 1.);
      }`.replace('LIFT', `${LAYERS}.`),
    fragmentShader: /* glsl */`uniform vec3 paints[${LAYERS}]; uniform vec3 skyLow; uniform float time, light, night, biome, seed, town, pop; varying vec2 q; varying float vWhich; ${NOISE}
      float tri(float x) { return 1. - abs(fract(x) * 2. - 1.); }
      void main() {
        float w = floor(vWhich + .5), u = q.x, y = q.y, h = 0., s = seed + w * 17., far = w / 3.; vec3 add = vec3(0.); float shade = 1., lit = 0.;
        if (biome < .5) {                                     // city
          float n = 46. + w * 22., x = u * n, id = floor(x), f = fract(x), k = hash(id + s);
          h = (.16 + .5 * k * k * town + .12 * hash(id * 3. + s)) * (.8 + far * .35);
          if (k > .8) h += .07 * step(abs(f - .5), .22) + .05 * step(abs(f - .5), .035);
          else if (k < .22) h += .05 * tri(f);
          vec2 win = vec2(f * 5., y * 44.); vec2 wf = fract(win), wi = floor(win);
          float pane = step(.28, wf.x) * step(wf.x, .72) * step(.3, wf.y) * step(wf.y, .72) * step(.1, f) * step(f, .9) * step(y, h - .03);
          lit = pane * step(.42, hash2(wi + id * 7. + s)); shade = 1. - .13 * pane - .16 * smoothstep(.12, 0., f);
        } else if (biome < 1.5) {                             // forest
          float n = 60. + w * 26., x = u * n, id = floor(x), f = fract(x), k = hash(id + s), t = 1. - abs(f - .5) * 2.;
          float tall = .2 + .26 * k; h = .1 + tall * t; float saw = fract(y * 15. + k); h -= .05 * saw * step(.12, y) * (1. - t);
          shade = 1. - .15 * step(.5, f) - .1 * smoothstep(.2, 0., saw);
        } else if (biome < 2.5) {                             // desert
          h = .13 + .06 * w * .5 + .07 * sin(u * 6.2832 * (4. + w) + s) + .035 * sin(u * 6.2832 * (9. + w * 2.) + s * 2.);
          shade = 1. - .12 * smoothstep(.0, .1, fract((h - y) * 9.) * .1);
          if (w < 1.5) { float x = u * 14., id = floor(x), f = (fract(x) - .3 - .4 * hash(id + s)) * 1.3, base = h;
            float arm = step(abs(abs(f) - .085), .017) * step(base + .07, y) + step(abs(f), .1) * step(abs(y - base - .08), .013);
            float cactus = step(.45, hash(id * 5. + s)) * max(step(abs(f), .026) * step(y, base + .22), min(arm, 1.) * step(y, base + .15));
            if (cactus > .5) { h = 1.; add = vec3(-.42, -.12, -.12); } }
        } else if (biome < 3.5) {                             // grassland
          h = .12 + .05 * w * .6 + .05 * sin(u * 6.2832 * (3. + w) + s) + .02 * sin(u * 6.2832 * (11. + w) + s);
          float x = u * (22. + w * 8.), id = floor(x), f = fract(x) - .5, k = hash(id + s);
          vec2 c = vec2(f * (7. / (1. + w * .3)), (y - h - .13) * 13.); float crown = step(length(c), .9 + .12 * sin(atan(c.y, c.x) * 7.));
          if (k > .6 && (crown > .5 || (abs(f) < .012 && y < h + .1))) { h = 1.; shade = .78; }
          shade *= 1. + .04 * sin(u * 900.);
        } else if (biome < 4.5) {                             // ice
          float x = u * (16. + w * 7.), id = floor(x), f = fract(x);
          h = .08 + mix(hash(id + s), hash(id + 1. + s), smoothstep(.35, .5, f)) * .3; shade = 1. - .12 * step(.45, f) - .06 * step(h - .05, y);
        } else if (biome < 5.5) {                             // sea
          float dir = mod(w, 2.) < .5 ? 1. : -1., n = 30. + w * 8., x = u * n + dir * time * (.22 + .05 * w);
          h = .13 + .055 * w + .075 * pow(abs(sin(x * 3.14159)), 1.5) + .012 * sin(time * .8 + w);
          float crest = smoothstep(.035, .028, h - y); add += .16 * crest;
          shade = 1. - .09 * step(.5, fract((h - y) * 11.));
          if (w > .5 && w < 1.5) { float k = floor(u * 3. + time * .004), f = (fract(u * 3. + time * .004) - .5) * 16.; float bob = .225 + .008 * sin(time + k * 2.), v = (y - bob) * 7.;
            float hull = step(0., v) * step(v, .42) * step(abs(f), .62 + v * .7), mast = step(abs(f), .025) * step(v, 2.1) * step(.4, v);
            float sail = step(.55, v) * step(v, 2.) * step(.05, f) * step(f, (2. - v) * .62) + step(.55, v) * step(v, 1.75) * step(f, -.05) * step((v - 1.75) * .5, f);
            if (hull + mast + sail > .5 && y > h) { h = 1.; add = sail > .5 ? vec3(.66, .45, .4) : vec3(.3, -.12, -.2); shade = 1.; } }
        } else {                                              // mountain
          float x = u * (9. + w * 4.), id = floor(x), f = fract(x), k = hash(id + s), t = tri(x);
          float rough = .05 * noise(vec2(u * 260., w)); h = .1 + .06 * w + t * (.16 + .34 * k) + rough;
          shade = 1. - .17 * step(.5, f); add += .42 * step(.36 + .05 * sin(u * 700.) , y) * step(.5, w);
        }
        float a = smoothstep(0., 1., (h - y) / max(fwidth(h - y), .0001) + .5);
        if (y > .995 || a < .04) discard;
        float lift = smoothstep(.05, 0., h - y);
        vec3 c = paints[int(w)] * shade + add; c += .07 * lift + grain(vec2(u * 60., y * 3.)); c *= .82 + .18 * smoothstep(0., .4, y);
        c = mix(c * light, skyLow, far * mix(.1, .34, pop));
        c = mix(c, vec3(1., .8, .42), lit * night);
        gl_FragColor = vec4(c, a);
      }`,
  }, { paints, biome: biomeU, grow: growU, seed: seedU, town: townU })));
  scenery.frustumCulled = false; scenery.renderOrder = 2; scene.add(scenery);

  // --- Rain and snow: strips and flakes of paper
  const DROPS = 420, dropGeo = new THREE.InstancedBufferGeometry();
  dropGeo.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); dropGeo.setIndex([0, 1, 2, 0, 2, 3]);
  dropGeo.setAttribute('at', new THREE.InstancedBufferAttribute(Float32Array.from({ length: DROPS * 3 }, Math.random), 3)); dropGeo.instanceCount = DROPS;
  const wet = { value: 0 }, snow = { value: 0 }, wind = { value: 0 };
  const drops = new THREE.Mesh(dropGeo, hidden(material({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, ...inHole,
    vertexShader: /* glsl */`uniform float time, len, pop, wet, snow, wind; attribute vec3 at; varying float fade;
      void main() {
        float tall = 9., speed = mix(9., 1.1, snow), y = mod(at.y * tall - time * speed * (.8 + at.x * .4), tall), wide = mix(1.5, 9., pop);
        vec2 p = (at.xz * 2. - 1.) * wide; p += vec2(wind * .06 * (tall - y), 0.) + snow * .25 * vec2(sin(time + at.x * 50.), cos(time * .8 + at.z * 50.));
        vec3 base = vec3(p.x, len + y, p.y); vec4 v = modelViewMatrix * vec4(base, 1.), v2 = modelViewMatrix * vec4(base + vec3(-wind * .01, mix(.34, .05, snow), 0.), 1.);
        vec2 along = v2.xy - v.xy; vec2 side = normalize(vec2(-along.y, along.x) + 1e-5) * mix(.014, .05, snow);
        v.xyz = mix(v.xyz, v2.xyz, position.y); v.xy += side * position.x; fade = step(at.x * .98 + .01, wet);
        gl_Position = fade < .5 ? vec4(2., 2., 2., 1.) : projectionMatrix * v;
      }`,
    fragmentShader: 'uniform float light, snow; varying float fade; void main() { gl_FragColor = vec4(mix(vec3(.62, .8, .87), vec3(.97), snow) * (.4 + .6 * light), .8); }',
  }, { wet, snow, wind })));
  drops.frustumCulled = false; drops.renderOrder = 5; scene.add(drops);

  // --- State
  const color = new THREE.Color(), current = Array.from({ length: RINGS }, () => new THREE.Color(COLORS['lower-mantle']));
  const cuts = new Float32Array(RINGS).fill(2);
  let shownBiome = '', nextBiome = 'sea', grow = 0, growSpeed = 0, skyNow = skyColors(20, .2), nextSky = skyNow, zoom = 1, view = { w: 1, h: 1 };
  let wetGoal = 0, cloudGoal = .2;
  const sunGoal = new THREE.Vector3(0, 1, 0);
  const DOWN = new THREE.Vector3(0, -1, 0), FLIP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
  const q = new THREE.Quaternion(), inv = new THREE.Quaternion(), m4 = new THREE.Matrix4(), fwd = new THREE.Vector3();

  const api = {
    renderer, camera, scene,
    /** Which rock each ring is made of. The top three rings at both ends are turf, soil and crust, drawn thicker than life. */
    setLayers(layers) {
      const total = layers.length ? layers.at(-1).endKm : 1;
      for (let i = 0; i < RINGS; i++) {
        const k = Math.min(i, RINGS - 1 - i), km = i / (RINGS - 1) * total;
        const id = k === 0 ? 'turf' : k === 1 ? 'soil' : k === 2 ? 'crust' : layers.find(l => km <= l.endKm)?.id ?? 'crust';
        api.goal[i] = id;
      }
    },
    goal: Array(RINGS).fill('crust'),
    setPlace(biome, seed, pop = 0) {
      nextBiome = biome; seedU.value = seed % 97; api.town = clamp(Math.log10(Math.max(pop, 1e3) / 1e4) / 3, .12, 1);
    },
    town: .5,
    setSky(sun, weather) {
      const cloud = weather?.cloud ?? .2; nextSky = skyColors(sun.altitude, cloud); cloudGoal = cloud;
      const alt = sun.altitude * Math.PI / 180, az = sun.azimuth * Math.PI / 180;
      sunGoal.set(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt));
      api.night = smooth(-3, -10, sun.altitude) || (sun.altitude < -10 ? 1 : 0);
      wetGoal = Math.max(weather?.rain ?? 0, weather?.snow ?? 0); snow.value = (weather?.snow ?? 0) > (weather?.rain ?? 0) ? 1 : 0; wind.value = clamp((weather?.wind ?? 0) / 40);
    },
    night: 0,
    setZoom(z) { zoom = clamp(z, .7, 1.8); return zoom; },
    resize(w, h, ratio) { view = { w, h }; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); },
    showFloor(on) { floor.userData.on = on; },

    /**
     * world: the phone's or mouse's camera pose, y up, -z north. axis: unit vector the tunnel follows.
     * fall: 0 at home, 1 standing on the other side. there: pose over there (y is their up).
     */
    draw(dt, { world, axis, open, fall, there }) {
      const ease = 1 - Math.exp(-dt * 5), slow = 1 - Math.exp(-dt * 2.4);
      shared.time.value = (shared.time.value + dt) % 3600;
      shared.open.value = open;
      const travel = smooth(.08, .92, fall), up = smooth(.83, 1, fall), len = lerp(SHORT, LONG, smooth(0, .16, fall));
      shared.len.value = len; shared.pop.value = up;
      sky.position.y = len; ground.position.y = len + .02 + up * .3; // clear of the last ring, which reaches just as far out
      sky.material.uniforms.fish.value = lerp(8.4, 1, smooth(.5, .9, fall));

      // Rings: closer together near both ends of the short book, even during the fall
      for (let i = 0; i < RINGS; i++) {
        const id = api.goal[i], exitRim = i === RINGS - 1, c = current[i].lerp(exitRim ? groundMat.uniforms.ground.value : color.set(COLORS[id]), ease), s = i / (RINGS - 1);
        cuts[i] = exitRim && !['grass', 'forest', 'city'].includes(shownBiome) ? 1 : CUTS[id];
        const v = 1 + (mod(i * .618, 1) - .5) * .14, hot = id === 'inner-core' ? 1 : id === 'outer-core' ? .8 : id === 'lower-mantle' ? .35 : .08;
        tint[i * 3] = c.r * v; tint[i * 3 + 1] = c.g * v; tint[i * 3 + 2] = c.b * v;
        own.set([s, mod(i * .618, 1), cuts[i], lerp(own[i * 4 + 3], hot, ease)], i * 4);
        if (i) before.set([own[i * 4 - 4], own[i * 4 - 3], own[i * 4 - 2]], i * 3); else before.set([-1, 0, 0], 0);
      }
      ownA.needsUpdate = beforeA.needsUpdate = tintA.needsUpdate = true;

      // Scenery folds away, changes, and springs up again
      const want = shownBiome === nextBiome ? 1 : 0;
      growSpeed += ((want - grow) * 130 - growSpeed * 13) * Math.min(dt, .03); grow = clamp(grow + growSpeed * Math.min(dt, .03), 0, 1.25);
      if (!want && grow < .06) {
        shownBiome = nextBiome; growSpeed = 0; biomeU.value = BIOMES.indexOf(shownBiome); groundMat.uniforms.water.value = shownBiome === 'sea' ? 1 : 0;
        SCENERY[shownBiome].forEach((hex, i) => (i < LAYERS ? paints.value[i] : groundMat.uniforms.ground.value).set(hex));
      }
      growU.value = Math.max(grow, .001); townU.value += (api.town - townU.value) * ease;
      skyNow.top.lerp(nextSky.top, slow); skyNow.low.lerp(nextSky.low, slow); skyNow.light = lerp(skyNow.light, nextSky.light, slow);
      shared.skyTop.value.copy(skyNow.top); shared.skyLow.value.copy(skyNow.low); shared.light.value = skyNow.light;
      shared.cloud.value = lerp(shared.cloud.value, cloudGoal, slow); shared.night.value = lerp(shared.night.value, api.night, slow);
      shared.sunDir.value.lerp(sunGoal, slow).normalize(); wet.value = lerp(wet.value, wetGoal, slow);

      // Camera
      q.setFromUnitVectors(DOWN, axis).multiply(FLIP); inv.copy(q).invert();
      camera.quaternion.copy(inv).multiply(world);
      fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
      const back = EYE * (1 - smooth(0, .12, fall));
      camera.position.copy(fwd).multiplyScalar(-back); // pivots around the hole, so the rings slide past each other
      camera.position.y += travel * (len + .1) + up * 1.5;
      if (up > 0) camera.quaternion.slerp(there, up);
      const min = 54 * Math.PI / 360 / zoom, tan = Math.tan(min), aspect = view.w / view.h;
      const rest = 2 * Math.atan(aspect < 1 ? tan / aspect : tan) * 180 / Math.PI;
      camera.fov = lerp(Math.min(rest, 100), clamp(62 / zoom, 35, 85), smooth(.08, .3, fall)); camera.aspect = aspect; camera.updateProjectionMatrix();

      const through = camera.position.y > -.4 || fall > .5;
      for (const f of front) f.visible = !through && open > .002;
      floor.visible = !through && floor.userData.on !== false;
      for (const m of masked) m.stencilFunc = through ? THREE.AlwaysStencilFunc : THREE.EqualStencilFunc;
      floorMat.uniforms.toWorld.value.setFromMatrix4(m4.makeRotationFromQuaternion(q));
      renderer.render(scene, camera);
    },
  };
  return api;
}
