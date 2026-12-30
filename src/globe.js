import * as THREE from 'three';
import { sun } from './earth.js';

/** The temperature ramp, surface to center. Every part of the interface that shows a layer takes its color from here. */
export const RAMP = { crust: '#86685a', 'upper-mantle': '#a8321c', 'lower-mantle': '#dd5716', 'outer-core': '#ffbe3d', 'inner-core': '#fff3d2' };

const rad = Math.PI / 180, TILT = 57 * rad;
const Y = new THREE.Vector3(0, 1, 0);

// The tunnel turns three's color management off for the whole page, so decode here whichever way it is set.
const linear = (css) => { const c = new THREE.Color(css); return THREE.ColorManagement.enabled ? c : c.convertSRGBToLinear(); };

/** Unit vector of a place, matching three's sphere mapping. */
export const toVector = (lat, lon, v = new THREE.Vector3()) =>
  v.set(Math.cos(lat * rad) * Math.cos(lon * rad), Math.sin(lat * rad), -Math.cos(lat * rad) * Math.sin(lon * rad));
export const toPlace = (v) => ({ lat: Math.asin(THREE.MathUtils.clamp(v.y, -1, 1)) / rad, lon: Math.atan2(-v.z, v.x) / rad });

const VERTEX = `varying vec3 p; varying vec3 seen; varying vec2 u;
void main() { p = position; u = uv; seen = normalize(mat3(modelViewMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const GROUND = `uniform sampler2D map; uniform float loaded, cut; uniform vec3 sun, face; varying vec3 p; varying vec3 seen; varying vec2 u;
void main() {
  if (cut > .5 && dot(p, face) > 0.) discard;
  vec3 day = mix(vec3(.05, .09, .14), pow(texture2D(map, u).rgb, vec3(.82)) * 1.3, loaded);
  float height = dot(normalize(p), sun), lit = smoothstep(-.1, .2, height);
  vec3 c = day * (.2 * vec3(.7, .88, 1.25) + lit * (.35 + .75 * max(height, 0.)));
  c += day * vec3(1.1, .38, .12) * smoothstep(-.12, 0., height) * (1. - smoothstep(0., .16, height)) * .5;
  float edge = 1. - max(seen.z, 0.);
  c += vec3(.2, .45, .85) * pow(edge, 3.) * (.1 + .7 * lit);
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;
const AIR = `uniform float cut; uniform vec3 sun, face; varying vec3 p; varying vec3 seen;
void main() {
  if (cut > .5 && dot(p, face) > .0) discard;
  float glow = smoothstep(.97, 1., length(seen.xy) * 1.075) * pow(clamp(-seen.z * 2.6, 0., 1.), 2.2) * (.12 + .88 * smoothstep(-.25, .3, dot(normalize(p), sun)));
  gl_FragColor = vec4(vec3(.32, .6, 1.) * glow, glow);
  #include <colorspace_fragment>
}`;
// The cut face: PREM radii, each layer hotter and brighter toward its base.
const INSIDE = `uniform vec3 ramp[5]; varying vec3 p;
void main() {
  float r = length(p), w = fwidth(r); vec3 c = ramp[0]; float top = 1.;
  float edge[4]; edge[0] = .985; edge[1] = .895; edge[2] = .546; edge[3] = .192;
  for (int i = 0; i < 4; i++) { float k = 1. - smoothstep(edge[i] - w, edge[i] + w, r); c = mix(c, ramp[i + 1], k); top = mix(top, edge[i], k); }
  c *= .8 + .32 * smoothstep(0., .36, top - r) + .24 * (1. - smoothstep(0., .24, r));
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;

/**
 * One Earth, moved between the readout, the welcome window and the enlarged view.
 * Cut open, it keeps you at the top and the exit on the rim of the cut, with the line on the face between them.
 */
export function createGlobe(canvas, { labels, small, onPick }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene(), earth = new THREE.Group(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10);
  scene.add(earth); camera.position.z = 5;

  const shared = { sun: { value: new THREE.Vector3(1, 0, 0) }, face: { value: new THREE.Vector3(0, 0, 1) }, cut: { value: 1 }, loaded: { value: 0 }, map: { value: null } };
  const shell = new THREE.SphereGeometry(1, 96, 64);
  const ground = new THREE.Mesh(shell, new THREE.ShaderMaterial({ uniforms: shared, vertexShader: VERTEX, fragmentShader: GROUND }));
  const air = new THREE.Mesh(shell, new THREE.ShaderMaterial({ uniforms: shared, vertexShader: VERTEX, fragmentShader: AIR, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  air.scale.setScalar(1.075);
  const inside = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.ShaderMaterial({ uniforms: { ramp: { value: Object.values(RAMP).map(linear) } }, vertexShader: VERTEX, fragmentShader: INSIDE, side: THREE.DoubleSide }));
  earth.add(ground, air, inside);

  // Drawn over the ground on purpose: in the whole globe the line is seen through the rock.
  const paint = (color, order, geometry, opacity = 1) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: linear(color), depthTest: false, transparent: true, opacity }));
    mesh.renderOrder = order; earth.add(mesh); return mesh;
  };
  const rod = new THREE.CylinderGeometry(1, 1, 1, 12), ball = new THREE.SphereGeometry(1, 20, 14);
  const INK = '#14110f', BONE = '#fffaf0';
  const casing = paint(INK, 2, rod, .8), line = paint(BONE, 3, rod);
  const dots = [0, 1, 2].map(() => [paint(INK, 4, ball), paint(BONE, 5, ball)]);
  const hollow = paint(INK, 6, ball);

  let whole = false, free = 0, size = 0, half = 1.16, state = null, queued = false, last = 0, settled = false;
  const you = new THREE.Vector3(0, 1, 0), there = new THREE.Vector3(), rider = new THREE.Vector3();
  const spin = new THREE.Quaternion(), want = new THREE.Quaternion(), basis = new THREE.Matrix4(), nudge = new THREE.Quaternion();
  const X = new THREE.Vector3(), top = new THREE.Vector3(), front = new THREE.Vector3(), tangent = new THREE.Vector3(), v = new THREE.Vector3();

  function aimView() {
    if (whole) { front.copy(state?.exit ? there : you); top.set(0, 1, 0); if (Math.abs(front.y) > .98) top.set(1, 0, 0); }
    else {
      const { lat, lon } = state.from, h = state.aim.heading * rad, dip = Math.min(Math.max(state.aim.dip, 0), 90) * rad;
      const north = v.set(-Math.sin(lat * rad) * Math.cos(lon * rad), Math.cos(lat * rad), Math.sin(lat * rad) * Math.sin(lon * rad));
      tangent.set(-Math.sin(lon * rad), 0, -Math.cos(lon * rad)).multiplyScalar(Math.sin(h)).addScaledVector(north, Math.cos(h));
      shared.face.value.crossVectors(tangent, you).normalize();
      inside.quaternion.setFromUnitVectors(X.set(0, 0, 1), shared.face.value);
      // Lean toward the middle of the arc between the two ends, so both stand on the near rim with their ground in view.
      front.copy(you).multiplyScalar(Math.cos(dip)).addScaledVector(tangent, Math.sin(dip)).multiplyScalar(Math.sin(TILT)).addScaledVector(shared.face.value, Math.cos(TILT));
      top.copy(you);
    }
    front.normalize(); X.crossVectors(top, front).normalize(); top.crossVectors(front, X);
    want.setFromRotationMatrix(basis.makeBasis(X, top, front)).invert();
  }

  function layout() {
    const unit = half * 2 / size; // globe radii per CSS pixel, so the line and dots keep their weight at any size
    const scale = Math.min(1.6, Math.max(.8, size / 260)) * unit, looking = !!state?.exit;
    line.visible = casing.visible = looking;
    if (looking) {
      v.subVectors(there, you); const length = v.length(); v.normalize();
      for (const [mesh, r] of [[casing, 3], [line, 1.35]]) { mesh.position.addVectors(you, there).multiplyScalar(.5); mesh.quaternion.setFromUnitVectors(Y, v); mesh.scale.set(r * scale, length, r * scale); }
    }
    const riding = looking && state.depth;
    if (riding) rider.lerpVectors(you, there, state.depth.progress);
    [[you, true, 4.6], [there, looking, 5.4], [rider, riding, 6]].forEach(([at, on, r], i) => dots[i].forEach((d, n) => { d.visible = !!on; d.position.copy(at); d.scale.setScalar((r + (n ? 0 : 1.8)) * scale); }));
    hollow.visible = looking; hollow.position.copy(there); hollow.scale.setScalar(2.8 * scale);
  }
  function placeLabels() {
    [[labels.you, you, true], [labels.there, there, !!state?.exit]].forEach(([el, at, on]) => {
      v.copy(at).applyQuaternion(spin); el.hidden = !on || (whole && v.z < .05);
      const out = Math.hypot(v.x, v.y), px = size / 2 / half, central = out < .3, edge = size / 2;
      const x = (v.x + earth.position.x) * px + (central ? 0 : v.x / out * 24), y = -(v.y + earth.position.y) * px - (central ? 24 : v.y / out * 15);
      el.style.transform = `translate(-50%,-50%) translate(${Math.max(-edge, Math.min(edge - 8, x)).toFixed(1)}px,${Math.max(-edge, Math.min(edge, y)).toFixed(1)}px)`;
    });
  }

  function draw(now) {
    queued = false;
    if (!state || !size || document.hidden || renderer.getContext().isContextLost()) return;
    if (now - last < 32) return ask(); // 30 frames a second is plenty for a turning globe
    const dt = Math.min((now - last) / 1000, .1); last = now;
    if (!held && !whole && free && now > free) free = 0;
    let moving = false;
    if (!free) {
      aimView();
      const still = calm.matches || !settled;
      if (still) spin.copy(want); else spin.slerp(want, 1 - Math.exp(-dt * 7));
      settled = true; moving = spin.angleTo(want) > .002;
    } else moving = !whole;
    earth.quaternion.copy(spin); earth.position.set(0, 0, 0);
    if (!whole) { // half the ball is cut away, so center what is left of it
      v.copy(shared.face.value).applyQuaternion(spin); const across = Math.hypot(v.x, v.y);
      if (v.z > 0 && across > .01) earth.position.set(v.x, v.y, 0).multiplyScalar((1 - v.z) / 2 / across);
    }
    layout(); placeLabels(); renderer.render(scene, camera);
    if (moving) ask();
  }
  const ask = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  // --- Turning it by hand, and picking a spot on the whole globe
  let held = null, travel = 0;
  const turnBy = (dx, dy) => {
    const k = 2 * half / size;
    spin.premultiply(nudge.setFromEuler(new THREE.Euler(dy * k, dx * k, 0))).normalize(); free = performance.now() + 3500; ask();
  };
  const placeAt = (x, y) => {
    const box = canvas.getBoundingClientRect(), px = ((x - box.left) / box.width * 2 - 1) * half, py = (1 - (y - box.top) / box.height * 2) * half, d = px * px + py * py;
    return d > 1 ? null : toPlace(v.set(px, py, Math.sqrt(1 - d)).applyQuaternion(nudge.copy(spin).invert()));
  };
  canvas.addEventListener('pointerdown', (e) => { if (e.button) return; canvas.setPointerCapture(e.pointerId); held = { id: e.pointerId, x: e.clientX, y: e.clientY }; travel = 0; });
  canvas.addEventListener('pointermove', (e) => {
    if (held?.id !== e.pointerId) return;
    const dx = e.clientX - held.x, dy = e.clientY - held.y; travel += Math.hypot(dx, dy); held.x = e.clientX; held.y = e.clientY;
    if (travel > 6) turnBy(dx, dy);
  });
  canvas.addEventListener('pointerup', (e) => { if (held?.id !== e.pointerId) return; held = null; ask(); if (travel <= 6) onPick(whole ? placeAt(e.clientX, e.clientY) : null); });
  canvas.addEventListener('pointercancel', () => { held = null; ask(); });
  canvas.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: [24, 0], ArrowRight: [-24, 0], ArrowUp: [0, 24], ArrowDown: [0, -24] }[e.key];
    if (step) { e.preventDefault(); e.stopPropagation(); turnBy(...step); }
    else if (whole && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); const box = canvas.getBoundingClientRect(); onPick(placeAt(box.left + box.width / 2, box.top + box.height / 2)); }
  });
  canvas.addEventListener('webglcontextrestored', ask);
  document.addEventListener('visibilitychange', ask);

  let loading = false;
  /** The photograph is fetched only once the globe is first wanted. */
  function load() {
    if (loading) return; loading = true;
    new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}earth/${small ? 'day-small' : 'day'}.webp`, (t) => {
      t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      shared.map.value = t; shared.loaded.value = 1; ask();
    }, undefined, () => { loading = false; }); // offline: keep the plain globe, try again next time it is shown
  }

  let minute = 0;
  return {
    canvas, load,
    /** { from, exit, aim, depth }: called up to 10 times a second, redraws only if one of them really moved. */
    set(next) {
      const now = Math.floor(Date.now() / 60000), was = state;
      const same = was && now === minute && was.from.lat === next.from.lat && was.from.lon === next.from.lon && was.exit?.lat === next.exit?.lat && was.exit?.lon === next.exit?.lon
        && was.aim.heading === next.aim.heading && was.aim.dip === next.aim.dip && was.depth?.progress === next.depth?.progress;
      if (same) return;
      state = { from: next.from, exit: next.exit, aim: { ...next.aim }, depth: next.depth };
      toVector(next.from.lat, next.from.lon, you); if (next.exit) toVector(next.exit.lat, next.exit.lon, there);
      if (now !== minute) {
        minute = now; const date = new Date(), up = (lat, lon) => Math.sin(sun(lat, lon, date).altitude * rad);
        shared.sun.value.set(up(0, 0), up(90, 0), up(0, -90)).normalize();
      }
      ask();
    },
    /** Cut open to show the line, or whole so that any spot can be picked. */
    setWhole(on) { whole = on; shared.cut.value = on ? 0 : 1; inside.visible = !on; free = 0; settled = false; ask(); },
    /** Call after the canvas moves to another place in the page or its box changes. */
    resize() {
      const next = Math.round(canvas.clientWidth); if (!next) return;
      size = next; half = whole ? 1.1 : 1.13;
      camera.left = camera.bottom = -half; camera.right = camera.top = half; camera.updateProjectionMatrix();
      renderer.setSize(size, size, false); ask();
    },
  };
}
