import * as THREE from 'three';
import './style.css';
import { createTunnel, smooth } from './tunnel.js';
import { exitPoint, aimAt, layersAlong, sun, aimToQuaternion } from './earth.js';
import { loadPlaces, search, whatIsAt, localTime, subtitle } from './places.js';
import { weatherAt } from './weather.js';
import { startSensors, stopSensors, setLocation, locate } from './sensors.js';
import { sound } from './sound.js';
import { createUI } from './ui.js';

const SEATTLE = { name: 'Seattle', country: 'United States', lat: 47.606, lon: -122.332 };
// The first view should be a real city through the hot core, so aim at whichever of these is steepest without being the antipode.
const SHOWPIECES = [['Cape Town', -33.92, 18.42], ['Perth', -31.95, 115.86], ['Honolulu', 21.31, -157.86], ['Madrid', 40.42, -3.7],
  ['Auckland', -36.85, 174.76], ['Tokyo', 35.68, 139.69], ['Buenos Aires', -34.6, -58.38], ['Nairobi', -1.29, 36.82]].map(([name, lat, lon]) => ({ name, lat, lon }));
const OPENS_AT = 3; // degrees below the horizon; shallower lines barely scratch the crust
const DEPTHS = ['crust', 'upper-mantle', 'lower-mantle', 'outer-core', 'inner-core'];

const canvas = document.getElementById('scene'), tunnel = openTunnel();
function openTunnel() {
  try { return createTunnel(canvas); } catch (error) {
    const box = document.getElementById('loading'); box.style.animation = 'none';
    box.querySelector('div').innerHTML = '<strong>This window needs 3D graphics</strong><p>Your browser has them turned off or does not support them. Try an up-to-date Chrome, Safari, Firefox or Edge.</p>';
    throw error;
  }
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const turn = d => ((d + 540) % 360 + 360) % 360 - 180; // shortest way round, in degrees
const rad = Math.PI / 180;

const saved = () => { try { const h = JSON.parse(localStorage.getItem('home')); return Number.isFinite(h?.lat) && Number.isFinite(h?.lon) ? h : SEATTLE; } catch { return SEATTLE; } };
let home = saved(), ui;
let aim = firstAim(), sensing = false, compassOffset = 0, sensorAim = null, zoom = 1;
let mode = 'looking', fall = 0, open = 0, wasOpen = false, spin = { x: 0, y: 0 }, glide = null, goal = null;
let look = { yaw: 0, pitch: 8 }, landed = null; // the pose on the far side, and how the phone was held on landing
let place = null, exit = null, weather = null, weatherAtPoint = null, weatherAsked = null, weatherJob = null, weatherTimer = 0;

function firstAim() {
  const options = SHOWPIECES.map(p => aimAt(home, p)).filter(a => a.dip < 80);
  return { ...options.reduce((a, b) => (b.dip > a.dip ? b : a)), roll: 0 };
}

const world = new THREE.Quaternion(), there = new THREE.Quaternion(), axis = new THREE.Vector3(0, -1, 0), ahead = new THREE.Vector3(), turned = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
function pointCamera() {
  if (sensing && sensorAim && mode === 'looking') aim = { ...sensorAim, heading: (sensorAim.heading + compassOffset + 360) % 360 };
  aimToQuaternion(aim, world); ahead.set(0, 0, -1).applyQuaternion(world);
}
pointCamera(); axis.copy(ahead);

// --- Falling through and coming back
function startFall() {
  if (mode !== 'looking' || !exit || open < .5) return;
  glide = goal = null; spin = { x: 0, y: 0 }; ui.setGuide(null); setMode('falling'); sound.fall(duration()); tunnel.settle();
  // Tip the view down from straight up without turning it, so you land facing the way the screen's top pointed.
  const top = new THREE.Vector3(0, 1, 0).applyQuaternion(tunnel.camera.quaternion);
  look = { yaw: Math.atan2(top.x, top.z) / rad, pitch: 8 }; landed = sensorAim && heldAs(sensorAim);
}
function startReturn() { if (mode === 'there') { setMode('returning'); sound.fall(duration()); } }
const gentle = () => ui.settings.motion === 'gentle';
const duration = () => gentle() ? 1.2 : mode === 'returning' ? 3.6 : 5.6; // the fall's sound peaks halfway and comes out at 0.87
function setMode(m) { mode = m; read(true); }

function moveFall(dt) {
  if (mode !== 'falling' && mode !== 'returning') return;
  const way = mode === 'falling' ? 1 : -1, before = fall; fall = clamp(fall + way * dt / duration(), 0, 1);
  if (before < .4 && fall >= .4) tunnel.face(look.yaw);
  canvas.style.opacity = gentle() ? smooth(0, .45, Math.abs(fall - .5)) : 1;
  if (fall === 1) { setMode('there'); sound.land(place.biome); }
  if (fall === 0) setMode('looking');
}

// --- What is on the other side
function read(force) {
  if (!loaded) return;
  if (mode === 'looking' || force) {
    const next = aim.dip > OPENS_AT ? exitPoint(home, aim.heading, aim.dip) : null;
    if (mode === 'looking') {
      exit = next;
      if (exit) {
        const found = whatIsAt(exit.lat, exit.lon), changed = found.title !== place?.title;
        place = found;
        if (changed) { sound.tick(); tunnel.setPlace(place.biome); }
        askWeather();
      }
      tunnel.setLayers(layersAlong(Math.max(aim.dip, OPENS_AT)));
    }
  }
  if (goal && sensing && mode === 'looking') {
    const want = aimAt(home, goal), done = !!exit && aimAt(exit, goal).dip * 2 * 111.2 < 200;
    ui.setGuide({ turn: turn(want.heading - aim.heading), tilt: want.dip - aim.dip, done, name: goal.name });
    if (done) { const g = goal; setTimeout(() => { if (goal === g) { goal = null; ui.setGuide(null); } }, 2500); }
  }
  if (!exit) { ui.setReading({ place: null, time: null, weather: null, aim, exit: null, layers: [], from: home, mode: 'closed' }); setAir(null); return; }
  const now = new Date(), light = sun(exit.lat, exit.lon, now), layers = layersAlong(aim.dip);
  tunnel.setSky(light, weather); setAir(light, layers);
  ui.setReading({ place: { ...place, subtitle: subtitle(place, ui.settings.units) }, time: { ...localTime(place.tz, exit.lon, now), sun: light }, weather, aim, exit, layers, from: home, mode, depth: depthNow(layers), scene: mode === 'there' ? { label: photoLabel(), credit: 'Poly Haven' } : null });
}
// How far along the real line the fall has come. The picture is densest with rock halfway, and so is this.
function depthNow(layers) {
  if (mode !== 'falling' && mode !== 'returning') return null;
  const progress = smooth(.08, .92, fall), along = progress * exit.chordKm, half = exit.chordKm / 2, center = 6371 - exit.deepestKm;
  const layer = layers.find(l => along <= l.endKm) ?? layers.at(-1);
  return { km: Math.max(0, 6371 - Math.hypot(along - half, center)), tempC: layer.tempC, layer: layer.id, progress };
}
function photoLabel() {
  const { at, sea } = tunnel.photo; if (sea) return 'A simulated sea under a photographed sky';
  if (!at) return 'A similar landscape, photographed elsewhere';
  const near = whatIsAt(at[0], at[1]).nearest; return `A similar landscape, photographed near ${near.name}, ${near.country}`;
}
// On upright screens the plates cover the top and bottom, so the hole is centered in what they leave free.
function findMiddle() {
  const above = document.querySelector('.here')?.getBoundingClientRect(), below = document.querySelector('.depth')?.getBoundingClientRect();
  tunnel.setMiddle(innerHeight > innerWidth && above?.height && below?.height ? 1 - (above.bottom + below.top - 44) / innerHeight : 0); // 44: a tip line
}
function setAir(light, layers) {
  sound.setView({ dip: aim.dip, layer: layers ? DEPTHS[Math.max(...layers.map(l => DEPTHS.indexOf(l.id)))] : 'crust', biome: place?.biome ?? 'grass',
    night: light ? smooth(-3, -10, light.altitude) : 0, rain: weather?.rain ?? 0, wind: clamp((weather?.wind ?? 8) / 50, 0, 1), open: mode === 'there' ? 1 : light ? open * .6 : 0 });
}
// Only asked once the view has rested, so sweeping across the globe does not send a trail of requests.
function askWeather() {
  const point = `${Math.round(exit.lat * 2)},${Math.round(exit.lon * 2)}`, key = `${point},${Math.floor(Date.now() / 18e5)}`; // again every half hour
  if (key === weatherAsked) return;
  if (point !== weatherAtPoint) weather = null;
  weatherAsked = key; weatherAtPoint = point; weatherJob?.abort(); clearTimeout(weatherTimer);
  const { lat, lon } = exit;
  weatherTimer = setTimeout(async () => {
    tunnel.settle();
    const job = weatherJob = new AbortController(), w = await weatherAt(lat, lon, job.signal);
    if (!job.signal.aborted) { weather = w ?? weather; if (mode !== 'looking') read(true); }
  }, 600);
}

// --- Pointing: drag, touch, wheel, arrow keys
const fingers = new Map(); let pinch = 0;
const degreesPerPixel = () => tunnel.camera.fov / innerHeight;
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); spin = { x: 0, y: 0 }; glide = null; pinch = 0; canvas.classList.add('held'); });
canvas.addEventListener('pointermove', e => {
  const f = fingers.get(e.pointerId); if (!f) return;
  const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY;
  if (fingers.size > 1) {
    const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) zoom = tunnel.setZoom(zoom * d / pinch); pinch = d; return;
  }
  const k = degreesPerPixel(), move = { x: -dx * k, y: -dy * k }; drag(move.x, move.y);
  spin = { x: spin.x * .6 + move.x * 24, y: spin.y * .6 + move.y * 24 }; spin.at = performance.now();
});
const release = e => { fingers.delete(e.pointerId); pinch = 0; if (!fingers.size) canvas.classList.remove('held'); if (performance.now() - (spin.at ?? 0) > 90) spin = { x: 0, y: 0 }; };
canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom = tunnel.setZoom(zoom * Math.exp(-clamp(e.deltaY, -200, 200) * .0012)); }, { passive: false });

/** Turn right by x and down by y degrees. */
function drag(x, y) {
  if (mode === 'there') { look.yaw -= x; look.pitch = clamp(look.pitch - y, -89, 89); return; }
  if (mode !== 'looking') return;
  if (sensing) { compassOffset += x; return; } // the phone sets the tilt; dragging corrects its compass
  const across = Math.max(Math.cos(aim.dip * rad), .25); // near straight down, a small sideways drag is a large turn
  aim = { heading: (aim.heading + x / across + 360) % 360, dip: clamp(aim.dip + y, -30, 90), roll: 0 };
}
const keys = new Set();
const typing = e => document.querySelector('dialog[open]') || e.target.closest?.('input, textarea, select');
addEventListener('keydown', e => {
  if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key.startsWith('Arrow')) { keys.add(e.key); glide = null; e.preventDefault(); }
  if (e.key === '+' || e.key === '=') zoom = tunnel.setZoom(zoom * 1.12);
  if (e.key === '-') zoom = tunnel.setZoom(zoom / 1.12);
});
addEventListener('keyup', e => keys.delete(e.key)); addEventListener('blur', () => keys.clear());

// --- Your own floor through the camera
const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, id: 'floor' });
canvas.before(video);
let floorAsk = 0;
async function setFloor(kind) {
  const mine = ++floorAsk;
  video.srcObject?.getTracks().forEach(t => t.stop()); video.srcObject = null; tunnel.setFloor(null);
  if (kind !== 'camera') return;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    if (mine !== floorAsk) { stream.getTracks().forEach(t => t.stop()); return; }
    stream.getTracks().forEach(t => { t.onended = checkFloor; }); video.srcObject = stream; await video.play(); if (mine === floorAsk) tunnel.setFloor(video);
  } catch {
    stream?.getTracks().forEach(t => t.stop()); if (mine !== floorAsk) return;
    ui.setSetting('floor', 'photo'); ui.toast('No camera, so here is a photographed floor instead.'); }
}

// Phones pause or take back the camera while the page is away.
function checkFloor() {
  if (document.hidden || !video.srcObject) return;
  if (video.srcObject.getTracks().some(t => t.readyState === 'ended')) setFloor('camera'); else video.play().catch(() => {});
}
document.addEventListener('visibilitychange', checkFloor);

// --- What the interface asks for
function leave() { if (mode !== 'looking') { mode = 'looking'; fall = 0; canvas.style.opacity = 1; } } // a new window: no way back through the old one
function setHome(p, quiet) {
  leave();
  home = { name: p.name, country: p.country, lat: p.lat, lon: p.lon };
  try { localStorage.setItem('home', JSON.stringify(home)); } catch { /* private window: forgotten next time */ }
  setLocation(home); if (!sensing) aim = firstAim(); read(true); if (!quiet) ui.toast(`Your window is now in ${home.name}.`);
}
function applySetting(key, value) {
  if (key === 'volume') sound.setVolume(value);
  if (key === 'muted') sound.setMuted(value);
  if (key === 'floor') setFloor(value);
  if (key === 'units') read(true);
}
// Which way the person faces, steady even when the phone passes through straight down.
const pose = new THREE.Quaternion(), out = new THREE.Vector3(), top = new THREE.Vector3();
function facing(a) {
  aimToQuaternion(a, pose); out.set(0, 0, -1).applyQuaternion(pose).add(top.set(0, 1, 0).applyQuaternion(pose));
  return Math.atan2(out.x, -out.z) / rad;
}
const heldAs = a => ({ facing: facing(a), dip: Math.max(a.dip, 20) });
// You arrive with the phone still aimed at the floor, so the horizon stays in view until it is raised above level.
function followPhone(a) {
  const now = facing(a); look.yaw -= turn(now - landed.facing); landed.facing = now;
  look.pitch = a.dip > 0 ? 8 * Math.min(a.dip / landed.dip, 1) : -a.dip;
}
async function useSensors() {
  compassOffset = 0; glide = landed = null;
  const motion = startSensors(a => { sensorAim = a; sensing = true; if (mode === 'there' || mode === 'falling') { landed ??= heldAs(a); followPhone(a); } }, status => {
    if (status === 'no-compass') ui.toast('This phone has no compass, so north is a guess. Drag sideways to correct it.');
  });
  if (ui.settings.floor === 'camera') motion.then(() => setFloor('camera')); // iOS shows one permission question at a time
  return motion;
}
function dragMode() { stopSensors(); sensing = false; sensorAim = null; aim = { ...aim, dip: clamp(aim.dip, -30, 90), roll: 0 }; if (goal) { glide = goal; goal = null; ui.setGuide(null); } }
let undo = null, loaded = false;
const progress = [0, 0], step = i => p => { progress[i] = p; ui?.setProgress(progress[0] * .3 + progress[1] * .62); };
const places = loadPlaces(step(0)).catch(() => loadPlaces(step(0)));

ui = createUI(document.getElementById('ui'), {
  onStart() { sound.unlock(); started = true; },
  onUseSensors: useSensors, onDragMode: dragMode, onFall: startFall, onReturn: startReturn, onHome: p => setHome(p),
  async onLocate() {
    const here = await locate(); if (!here) return null; await places;
    setHome({ name: whatIsAt(here.lat, here.lon).nearest.name, ...here }, true); return home;
  },
  onFind(p) {
    if (p && aimAt(home, p).dip < 3.5) { ui.toast(`${p.name} is too close: the line would barely leave the ground. Pick a place farther away.`); return; }
    goal = p; if (!p) { ui.setGuide(null); return; }
    if (mode === 'there') startReturn();
    if (!sensing) { glide = p; goal = null; }
  },
  onReset() {
    if (mode === 'falling' || mode === 'returning') return;
    if (!undo || performance.now() - undo.at > 1000) undo = { home, aim: { ...aim }, zoom, compassOffset, at: performance.now() }; leave(); // a double tap must not overwrite it
    home = SEATTLE; try { localStorage.removeItem('home'); } catch { /* nothing stored */ }
    setLocation(home); compassOffset = 0; zoom = tunnel.setZoom(1); goal = glide = null; ui.setGuide(null); if (!sensing) aim = firstAim(); read(true);
  },
  onUndoReset() { if (!undo) return; setHome(undo.home, true); aim = undo.aim; zoom = tunnel.setZoom(undo.zoom); compassOffset = undo.compassOffset; undo = null; read(true); },
  onSetting: applySetting, onSearch: text => places.then(() => search(text), () => []),
});

// --- Every frame
let last = performance.now(), sinceRead = 0, times = [], timed = '', trial = null, held = 0, ratio = Math.min(devicePixelRatio, 2), started = false;
function frame(now) {
  requestAnimationFrame(frame);
  const real = (now - last) / 1000, dt = Math.min(real, .05); last = now;
  const kx = keys.has('ArrowRight') - keys.has('ArrowLeft'), ky = keys.has('ArrowDown') - keys.has('ArrowUp');
  if (kx || ky) drag(kx * 38 * dt, ky * 30 * dt);
  if (!fingers.size && (Math.abs(spin.x) > .05 || Math.abs(spin.y) > .05)) { drag(spin.x * dt, spin.y * dt); const k = Math.exp(-dt * 4); spin.x *= k; spin.y *= k; }
  if (glide && mode === 'looking') {
    const want = aimAt(home, glide), t = turn(want.heading - aim.heading), d = want.dip - aim.dip, k = 1 - Math.exp(-dt * 2.6);
    if (Math.abs(t) * Math.cos(aim.dip * rad) + Math.abs(d) < .03) { aim = { ...want, roll: 0 }; glide = null; } else aim = { heading: (aim.heading + t * k + 360) % 360, dip: aim.dip + d * k, roll: 0 };
  }
  pointCamera();
  if (mode === 'looking') axis.lerp(ahead, 1 - Math.exp(-dt * 6.5)).normalize(); else axis.lerp(ahead, 1 - Math.exp(-dt * 12)).normalize();
  const want = started && aim.dip > OPENS_AT ? 1 : 0;
  if (started && want !== +wasOpen) { wasOpen = !!want; if (want) sound.open(); else sound.shut(); }
  open += (want - open) * (1 - Math.exp(-dt * (want ? 3.2 : 7)));
  moveFall(dt);
  there.setFromAxisAngle(UP, look.yaw * rad).multiply(turned.setFromAxisAngle(ahead.set(1, 0, 0), look.pitch * rad)); 
  if ((sinceRead += dt) > .1) { sinceRead = 0; read(); findMiddle(); }
  const covered = document.querySelector('dialog.big[open]');
  if (!covered) tunnel.draw(dt, { world, axis, open, fall, there });
  // Slow phones get fewer pixels rather than fewer frames. Compared only within one kind of view: another costs more or less by itself.
  const view = covered || mode === 'falling' || mode === 'returning' ? '' : mode + wasOpen;
  if (view !== timed) { timed = view; times = []; if (trial) { ratio = trial.ratio; trial = null; resize(); } }
  else if (view && real < 2) { times.push(real); if (times.length > 90 || (times.length > 5 && times.reduce((a, b) => a + b) > 2)) checkPace(); }
}
// If fewer pixels do not make it faster, the phone itself is holding the pace (a battery saver, say): keep the sharp picture.
function checkPace() {
  const pace = times.sort((a, b) => a - b)[times.length >> 1], tried = trial; times = []; trial = null; // the median ignores hiccups
  if (tried && pace > tried.pace * .9) { ratio = tried.ratio; held = tried.pace; resize(); return; }
  const least = devicePixelRatio > 1 && pace < .045 ? 1 : .6; // a phone goes below its plain pixels only when it really crawls
  if (pace < .024 || pace < held * 1.3 || ratio <= least) return;
  trial = { ratio, pace }; ratio = Math.max(least, ratio * (pace > .1 ? .5 : .72)); resize();
}
const resize = () => tunnel.resize(innerWidth, innerHeight, ratio);
addEventListener('resize', resize);

const fonts = document.fonts.load('600 32px "Archivo Variable"').catch(() => {}); // Arial will do
Promise.all([places, tunnel.load(step(1)), fonts]).then(async () => {
  loaded = true;
  search('a'); // the first search builds the index
  ui.setProgress(.95); setLocation(home); resize();
  for (const key of ['volume', 'muted']) applySetting(key, ui.settings[key]);
  await tunnel.warmUp(); last = performance.now();
  read(true); tunnel.draw(.016, { world, axis, open: 0, fall: 0, there }); // the small shaders compile here, before the curtain lifts
  requestAnimationFrame(frame); ui.setProgress(1); ui.ready();
}).catch(error => { console.error(error); ui.toast('The map of the world did not load. Check your connection.', { action: 'Reload', onAction: () => location.reload(), stay: true }); ui.ready(); });
if (import.meta.env.DEV) window.toy = { tunnel, get state() { return { aim, mode, fall, open, exit, place, weather, home, zoom, sensing }; }, set aim(a) { aim = { roll: 0, ...a }; } };
