import './ui.css';
import { sun, aimAt, layersAlong } from './earth.js';
import { whatIsAt } from './places.js';
import { createGlobe, RAMP } from './globe.js';
import { label } from './weather.js';

const STORE = 'window-through-the-earth';
const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
const FLOORS = ['camera', 'photo'];
const MILE = 0.621371;
const round = Math.round, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const CLOSE = '<button class="x" type="button" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>';
const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];

const many = (n, html) => Array(n).fill(html).join('');
const homeBlock = (id) => `<div class="home">
  <p>Starting from <strong class="home-name">Seattle</strong></p>
  <button class="plain locate" type="button">Use my location</button>
  <div class="field"><label for="${id}">Or type a city</label><input id="${id}"></div>
  <p class="home-status" role="status"></p></div>`;
const choice = (name, legend, options) => `<fieldset><legend>${legend}</legend><div class="choice">${options.map(([v, t]) =>
  `<label><input type="radio" name="${name}" value="${v}"><span>${t}</span></label>`).join('')}</div></fieldset>`;
const link = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
const BY = link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0');

const TEMPLATE = `
<section class="here" aria-label="On the other side" hidden>
  <div class="globe-host" data-host="small">
    <div class="globe"><canvas></canvas><span class="pin pin-you" hidden>You</span><span class="pin pin-there" hidden>Exit</span></div>
    <button class="enlarge" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg><span>Open the globe</span></button>
  </div>
  <div class="facts">
    <h2 class="name"><span></span></h2>
    <p class="where"></p>
    <p class="when"><span class="time"></span> <span class="day"></span></p>
    <p class="air"></p>
    <p class="aim"></p>
    <p class="photo" hidden></p>
  </div>
</section>

<section class="depth" role="img" aria-label="Your line through the Earth" hidden>
  <p class="end from"><b></b><span>0</span></p>
  <div class="scale"><div class="core">${many(9, '<i class="seg" hidden><span><b></b><em></em></span></i>')}</div>
    <div class="ticks">${many(14, '<i class="tick" hidden><span></span></i>')}</div>
    <div class="flag" hidden><b></b><span></span><span></span></div></div>
  <p class="end to"><b></b><span></span></p>
</section>

<div class="slot">
  <div class="note" hidden><span class="note-text"></span><button class="plain note-stop" type="button" aria-label="Stop guiding">Stop</button></div>
  <div class="coach" hidden><span class="coach-text" role="status"></span><button class="plain coach-ok" type="button">Got it</button></div>
  <div class="toast" hidden><span class="toast-text" role="status"></span><button class="plain toast-action" type="button" hidden></button></div>
</div>
<div class="pointer" aria-hidden="true" hidden><svg viewBox="0 0 34 40"><path d="M2 2 32 20 2 38 9 20Z"/></svg></div>

<nav class="rail" aria-label="Controls">
  <button type="button" data-do="find">Find a place</button>
  <button type="button" data-do="reset">Reset</button>
  <button class="fall" type="button" disabled>Fall through</button>
  <button type="button" data-do="settings">Settings</button>
  <button type="button" data-do="help">Help</button>
</nav>
<p class="sr live" aria-live="polite"></p>

<dialog class="welcome" aria-labelledby="w-title"><div class="scroll">
  <div class="globe-host" data-host="welcome"></div>
  <div class="lead">
    <h1 id="w-title" tabindex="-1" autofocus>Window Through the Earth</h1>
    <p class="pitch">${touch ? 'Point your phone at the floor' : 'Look down through your floor'} and see straight through the planet, to the real place on the other side.</p>
    <button class="go" type="button">Open the window</button>
    ${touch ? '<p class="asks"></p>' : ''}
    <div class="aside"><button class="plain start-from" type="button" aria-expanded="false" aria-controls="w-home">Starting from <strong class="home-name">Seattle</strong></button>
      <button class="plain how" type="button">How it works</button></div>
    <div id="w-home" hidden>${homeBlock('w-city')}</div>
  </div></div>${CLOSE}</dialog>

<dialog class="help" aria-labelledby="h-title"><div class="scroll">
  <h2 id="h-title" tabindex="-1" autofocus>How it works</h2>
  <p class="wide">A straight line leaves your floor in the direction you point and comes out somewhere else on Earth. You are looking along that line. Steeper goes deeper; straight down passes through the center.</p>
  <section><h3>What the rings mean</h3><p>The wall of the shaft shows the layers your line crosses, in their real order. Soil and crust are drawn thicker than they are, or you could not see them.</p>
    <table><thead><tr><th scope="col">Layer</th><th scope="col">Begins at</th><th scope="col">About</th></tr></thead><tbody class="layers"></tbody></table></section>
  <section><h3>On a phone or tablet</h3><p>Hold it like a camera and point it at the floor. Turn around or tilt to move the exit. To drag with a finger instead, change “Aim by” in Settings.</p>
    <h3>On a computer</h3><p>Drag, or use the arrow keys. Scroll to zoom.</p>
    <dl><div><dt><kbd>Enter</kbd> <kbd>Space</kbd></dt><dd>Fall through, fall back home</dd></div><div><dt><kbd>F</kbd></dt><dd>Find a place</dd></div><div><dt><kbd>G</kbd></dt><dd>Open the globe</dd></div><div><dt><kbd>R</kbd></dt><dd>Reset</dd></div><div><dt><kbd>S</kbd></dt><dd>Settings</dd></div><div><dt><kbd>M</kbd></dt><dd>Sound on or off</dd></div><div><dt><kbd>H</kbd> <kbd>?</kbd></dt><dd>Help</dd></div><div><dt><kbd>Esc</kbd></dt><dd>Close a window</dd></div></dl></section>
  <section><h3>Privacy</h3><p>Your location, camera and motion stay on this device. Nothing is recorded. Only a rounded point on the far side is sent, to the weather service.</p></section>
  <section><h3>Credits</h3><p>Photographs and textures: ${link('https://polyhaven.com/', 'Poly Haven')} (CC0). Earth: ${link('https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api', 'NASA Blue Marble, GIBS')}. Towns: ${link('https://www.geonames.org/', 'GeoNames')} (${BY}). Weather: ${link('https://open-meteo.com/', 'Open-Meteo')} (${BY}). Coastlines: ${link('https://www.naturalearthdata.com/', 'Natural Earth')}.</p></section>
  </div>${CLOSE}</dialog>

<dialog class="big" aria-labelledby="g-title"><div class="scroll">
  <h2 id="g-title" tabindex="-1" autofocus>${touch ? 'Tap' : 'Click'} any spot to look there</h2>
  <p class="big-status" role="status">Drag to turn the globe. The line is yours, seen through the rock.</p>
  <div class="globe-host" data-host="big"></div></div>${CLOSE}</dialog>

<dialog class="find" aria-labelledby="f-title"><div class="scroll">
  <h2 id="f-title">Find a place</h2>
  <div class="field"><label for="f-city">${touch ? 'Pick a city, then follow the pointer to it.' : 'Pick a city and the view turns to it.'}</label><input id="f-city" autofocus></div>
  </div>${CLOSE}</dialog>

<dialog class="settings" aria-labelledby="s-title"><div class="scroll">
  <h2 id="s-title" tabindex="-1" autofocus>Settings</h2>
  ${homeBlock('s-city')}
  <fieldset class="sound"><legend>Sound</legend><label class="check"><input type="checkbox" name="sound"><span>On</span></label>
    <label class="range"><span class="sr">Volume</span><input type="range" name="volume" min="0" max="100" step="5"></label></fieldset>
  ${touch ? choice('aim', 'Aim by', [['phone', 'Moving the phone'], ['drag', 'Dragging']]) : ''}
  ${choice('floor', 'Floor around the shaft', [['camera', 'My camera'], ['photo', 'Photographed floor']])}
  ${choice('units', 'Units', [['metric', 'Kilometers, °C'], ['imperial', 'Miles, °F']])}
  ${choice('motion', 'Motion', [['full', 'Full'], ['gentle', 'Gentle']])}
  </div>${CLOSE}</dialog>`;

export function createUI(root, handlers) {
  root.innerHTML = TEMPLATE;
  const $ = (s, el = root) => el.querySelector(s);
  const $$ = (s, el = root) => [...el.querySelectorAll(s)];
  const call = (name, ...args) => handlers[name]?.(...args);

  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE)) || {}; } catch { /* storage blocked or damaged: use defaults */ }
  if (!FLOORS.includes(saved.floor)) delete saved.floor; // the paper floor of the first version
  const { taught: known = [], ...kept } = saved;
  const settings = {
    volume: 0.6, muted: false, units: 'metric', floor: touch ? 'camera' : 'photo',
    motion: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'gentle' : 'full', ...kept,
  };
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch { /* private mode: lasts for this visit */ } };
  const setSetting = (key, value) => {
    settings[key] = saved[key] = value; save(); showSettings();
    if (reading) setReading(reading);
    call('onSetting', key, value);
  };

  let reading = null, guide = null, aimBy = 'drag', started = false;
  const imperial = () => settings.units === 'imperial';
  const count = (n) => round(n).toLocaleString('en-US');
  const distance = (km) => imperial() ? `${count(km * MILE)} mi` : `${count(km)} km`;
  const degrees = (c, step = 1) => imperial() ? `${count(round((c * 1.8 + 32) / step) * step)}°F` : `${count(round(c / step) * step)}°C`;

  // Writes to the page only when a value differs from the last one written.
  const last = new Map();
  const put = (key, value, write) => { if (last.get(key) !== value) { last.set(key, value); write(value); } };
  const text = (sel, value) => put(sel, value, (v) => { $(sel).textContent = v; });
  const show = (sel, on) => put(sel + ':shown', on, (v) => { $(sel).hidden = !v; });

  // ---- The globe: one canvas that moves between three hosts
  let globe = null;
  const globeBox = $('.globe'), hosts = Object.fromEntries($$('.globe-host').map((h) => [h.dataset.host, h]));
  try {
    globe = createGlobe($('canvas', globeBox), { labels: { you: $('.pin-you'), there: $('.pin-there') }, small: touch, onPick: pickSpot });
    new ResizeObserver(() => globe.resize()).observe(globeBox);
  } catch { root.classList.add('no-globe'); }
  function moveGlobe(where) {
    if (!globe) return;
    hosts[where].prepend(globeBox);
    globe.canvas.tabIndex = where === 'big' ? 0 : -1;
    globe.canvas.setAttribute('aria-label', where === 'big' ? 'Globe. Arrow keys turn it, Enter looks at the spot in the middle.' : 'The Earth cut open along your line');
    globe.canvas.setAttribute('role', where === 'big' ? 'application' : 'img');
    globe.setWhole(where === 'big'); globe.resize(); if (reading) setReading(reading); globe.load();
  }
  function pickSpot(at) {
    if (!dialogs.big.open) { if (!dialogs.welcome.open) actions.globe(); return; }
    if (!at) return;
    if (reading?.from && aimAt(reading.from, at).dip < 3.5) { $('.big-status').textContent = 'That is too close to where you are. Pick a spot farther away.'; return; }
    let name = 'that spot';
    try { name = whatIsAt(at.lat, at.lon).title; } catch { /* the place list is still loading */ }
    learned('find'); dialogs.big.close(); call('onFind', { name, ...at });
  }

  // ---- Dialogs
  const dialogs = Object.fromEntries(['welcome', 'help', 'big', 'find', 'settings'].map((n) => [n, $('dialog.' + n)]));
  const anyOpen = () => $('dialog[open]');
  function open(name, over = false) {
    if ((anyOpen() && !over) || document.getElementById('loading') || dialogs[name].open) return;
    if (name === 'big') { if (!globe) return; $('.big-status').textContent = 'Drag to turn the globe. The line is yours, seen through the rock.'; }
    dialogs[name].showModal();
    if (name === 'big' || name === 'welcome') moveGlobe(name);
    $('.scroll', dialogs[name]).scrollTop = 0;
  }
  for (const [name, d] of Object.entries(dialogs)) {
    let pressedOutside = false;
    d.addEventListener('pointerdown', (e) => { pressedOutside = e.target === d; });
    d.addEventListener('click', (e) => { if (pressedOutside && e.target === d) d.close(); });
    $('.x', d).addEventListener('click', () => d.close());
    if (name === 'big' || name === 'welcome') d.addEventListener('close', () => moveGlobe('small'));
  }

  // ---- Starting
  const go = $('.go');
  async function aimWithPhone() {
    let ok = false;
    try { ok = await call('onUseSensors'); } catch { /* treated as a refusal */ }
    aimBy = ok === false ? 'drag' : 'phone';
    if (ok === false) { call('onDragMode'); toast('This device is not sharing its motion. Drag to look around instead.'); }
    showSettings(); showSlot();
  }
  function aimByDragging() { aimBy = 'drag'; call('onDragMode'); showSettings(); showSlot(); }
  async function start(accepted) {
    if (started) return;
    started = true;
    // iOS shows its motion prompt only when asked inside the tap itself, so it comes first and the camera waits for the answer.
    const motion = accepted && touch ? aimWithPhone() : aimByDragging();
    // Closing without the button is not a yes to the camera, so this visit begins on the photographed floor.
    if (!accepted && touch) settings.floor = 'photo';
    call('onStart');
    if (!accepted && touch) toast('Drag to look around, or aim by moving the phone.', { action: 'Use the phone', onAction: aimWithPhone });
    await motion;
    // On a phone onUseSensors opens the camera itself; asking here too would start it twice.
    if (!(accepted && touch)) call('onSetting', 'floor', settings.floor);
    showSettings(); showSlot();
  }
  go.addEventListener('click', () => { start(true); dialogs.welcome.close(); });
  dialogs.welcome.addEventListener('close', () => start(false));
  dialogs.welcome.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.id === 'w-title') { e.preventDefault(); go.click(); }
  });
  $('.how').addEventListener('click', () => open('help', true));
  $('.start-from').addEventListener('click', (e) => {
    const box = $('#w-home'), on = box.hidden; box.hidden = !on; e.currentTarget.setAttribute('aria-expanded', on);
    if (on) box.scrollIntoView({ block: 'nearest' });
  });

  // ---- City search (an ARIA combobox), used three times
  function cityField(input, onPick) {
    const list = document.createElement('ul');
    list.id = input.id + '-list';
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', 'Matching cities');
    list.hidden = true;
    const status = document.createElement('p');
    status.className = 'none';
    status.setAttribute('role', 'status');
    input.after(list, status);
    for (const [k, v] of Object.entries({ type: 'text', role: 'combobox', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: 'search', 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': list.id })) input.setAttribute(k, v);
    let found = [], at = -1, asked = 0;
    const mark = (i) => {
      at = i;
      [...list.children].forEach((li, n) => li.setAttribute('aria-selected', n === i));
      if (i >= 0) { input.setAttribute('aria-activedescendant', `${list.id}-${i}`); list.children[i].scrollIntoView({ block: 'nearest' }); }
      else input.removeAttribute('aria-activedescendant');
    };
    const fill = (places, message = '') => {
      found = places;
      list.replaceChildren(...places.map((p, i) => {
        const li = document.createElement('li');
        li.id = `${list.id}-${i}`;
        li.setAttribute('role', 'option');
        const name = document.createElement('strong'), country = document.createElement('span');
        name.textContent = p.name; country.textContent = p.country;
        li.append(name, ' ', country);
        li.addEventListener('pointerdown', (e) => e.preventDefault());
        li.addEventListener('click', () => pick(i));
        return li;
      }));
      list.hidden = !places.length;
      input.setAttribute('aria-expanded', !!places.length);
      status.textContent = message;
      mark(places.length ? 0 : -1);
    };
    const pick = (i) => { const p = found[i]; if (!p) return; input.value = ''; fill([]); onPick(p); };
    input.addEventListener('input', async () => {
      const q = input.value.trim(), mine = ++asked;
      const wait = setTimeout(() => { if (mine === asked) fill([], 'Still loading the list of towns.'); }, 300);
      const places = q ? (await call('onSearch', q)) || [] : []; clearTimeout(wait);
      if (mine === asked) fill(places, q && !places.length ? 'No city by that name. Check the spelling, or try a larger city nearby.' : '');
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (found.length) mark((at + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length);
      } else if (e.key === 'Enter') { e.preventDefault(); pick(at); }
      else if (e.key === 'Escape' && !list.hidden) { e.preventDefault(); input.value = ''; fill([]); }
    });
    return () => { asked++; input.value = ''; fill([]); };
  }

  const setHomeName = (name) => put('home', name, (v) => $$('.home-name').forEach((n) => { n.textContent = v; }));
  const homeStatus = (t) => $$('.home-status').forEach((n) => { n.textContent = t; });
  for (const block of $$('.home')) {
    cityField($('input', block), (p) => { setHomeName(p.name); homeStatus(`Now starting from ${p.name}, ${p.country}.`); call('onHome', p); });
    const locate = $('.locate', block);
    locate.addEventListener('click', async () => {
      locate.disabled = true; homeStatus('Finding you');
      let place = null;
      try { place = await call('onLocate'); } catch { /* same as not found */ }
      locate.disabled = false;
      if (place) setHomeName(place.name || 'your location');
      homeStatus(place ? 'Now starting from where you are.' : 'Your location is not available. Type a city instead.');
    });
  }
  const clearFind = cityField($('#f-city'), (p) => { learned('find'); dialogs.find.close(); call('onFind', p); });
  dialogs.find.addEventListener('close', clearFind);

  visualViewport?.addEventListener('resize', () => root.style.setProperty('--seen', `${visualViewport.height}px`));

  // ---- Settings
  function showSettings() {
    root.dataset.motion = settings.motion;
    for (const key of ['units', 'floor', 'motion']) { const r = $(`[name=${key}][value=${settings[key]}]`); if (r) r.checked = true; }
    if (touch) {
      $(`[name=aim][value=${aimBy}]`).checked = true;
      const camera = settings.floor === 'camera';
      $('.asks').textContent = `Your phone will ask to share its motion${camera ? ', then its camera. Motion shows where you point, and the camera shows your own floor' : ', to know where you point'}. Nothing is recorded or sent.`;
    }
    $('[name=sound]').checked = !settings.muted;
    $('[name=volume]').value = settings.volume * 100;
    $('.layers').innerHTML = layersAlong(90).slice(0, 5).map((l) => `<tr><th scope="row"><i style="background:${RAMP[l.id]}"></i>${l.name}</th><td>${l.startKm ? distance(l.startKm) : distance(0)}</td><td>${degrees(l.tempC, 100)}</td></tr>`).join('');
  }
  dialogs.settings.addEventListener('input', ({ target: t }) => {
    if (t.name === 'sound') setSetting('muted', !t.checked);
    else if (t.name === 'volume') { setSetting('volume', t.value / 100); if (settings.muted) setSetting('muted', false); }
    else if (t.name === 'aim') { if (t.value === 'phone') aimWithPhone(); else aimByDragging(); }
    else if (['units', 'floor', 'motion'].includes(t.name)) setSetting(t.name, t.value);
  });

  // ---- Buttons and keys
  const fallButton = $('.fall');
  const fall = () => { if (!fallButton.disabled) call(reading?.mode === 'there' ? 'onReturn' : 'onFall'); };
  const actions = {
    find: () => { if (!$('[data-do=find]').disabled) open('find'); },
    globe: () => { if (!$('.enlarge').disabled) open('big'); },
    reset: () => {
      if ($('[data-do=reset]').disabled) return;
      call('onReset');
      toast('View reset.', { action: 'Undo', onAction: () => call('onUndoReset') });
    },
    settings: () => open('settings'),
    help: () => open('help'),
    mute: () => { setSetting('muted', !settings.muted); toast(settings.muted ? 'Sound off.' : 'Sound on.'); },
  };
  // After a mouse click, drop focus so the next Space or Enter means "fall", not "press that button again".
  const pressed = (button, run) => button.addEventListener('click', (e) => { if (e.detail) button.blur(); run(); });
  pressed(fallButton, fall);
  $$('[data-do]').forEach((b) => pressed(b, actions[b.dataset.do]));
  pressed($('.note-stop'), () => call('onFind', null));
  pressed($('.coach-ok'), () => learned(lesson));
  pressed($('.enlarge'), () => open('big'));
  pressed($('.toast-action'), () => { const run = toastRun; hideToast(); run?.(); });

  const KEYS = { f: 'find', g: 'globe', r: 'reset', s: 'settings', h: 'help', '?': 'help', m: 'mute' };
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (anyOpen() || document.getElementById('loading') || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (e.key === 'Enter' || e.key === ' ') {
      if (e.target.closest?.('button, a')) return;
      e.preventDefault(); fall();
    } else {
      if (e.key.startsWith('Arrow') && reading?.mode === 'there') looked(80);
      const action = KEYS[e.key.toLowerCase()];
      if (action) { e.preventDefault(); actions[action](); }
    }
  });

  // ---- Toast
  let toastTimer, toastRun, stays = false;
  const hideToast = () => { $('.toast').hidden = true; $('.toast-text').textContent = ''; };
  function toast(message, { action, onAction, stay = false } = {}) {
    if (stays) return;
    stays = stay;
    clearTimeout(toastTimer);
    $('.toast').hidden = false;
    $('.toast-text').textContent = message;
    const b = $('.toast-action');
    b.hidden = !action; b.textContent = action || '';
    toastRun = onAction;
    if (!stay) toastTimer = setTimeout(hideToast, action ? 8000 : 5000);
  }

  // ---- Coaching: one short line at a time, once ever, gone when the person has done the thing
  const LESSONS = [
    ['aim', ['looking', 'closed'], () => aimBy === 'phone' ? 'Turn around or tilt the phone to move the line.' : 'Drag anywhere to move the line.'],
    ['exit', ['looking'], () => 'That is the real place your line comes out.'],
    ['fall', ['looking'], () => 'Fall through to stand there.'],
    ['look', ['there'], () => aimBy === 'phone' ? 'You are there. Turn around, or raise the phone.' : 'You are there. Drag to look around.'],
    ['back', ['there'], () => 'Fall back home when you are ready.'],
    ['find', ['looking'], () => 'Somewhere in mind? Find a place, or open the globe.'],
  ];
  const taught = new Set(known);
  let lesson = null, moved = 0, names = 0, shownAt = 0, previous = null;
  function learned(...ids) {
    const fresh = ids.filter((id) => !taught.has(id)); if (!fresh.length) return;
    fresh.forEach((id) => taught.add(id)); saved.taught = [...taught]; save(); showSlot();
  }
  const looked = (amount) => { if (lesson === 'look' && (moved += amount) > 140) learned('look'); };
  let grip = null;
  addEventListener('pointerdown', (e) => { grip = e.target.id === 'scene' ? { x: e.clientX, y: e.clientY } : null; });
  addEventListener('pointerup', () => { grip = null; });
  addEventListener('pointermove', (e) => { if (grip && lesson === 'look') { looked(Math.hypot(e.clientX - grip.x, e.clientY - grip.y)); grip = { x: e.clientX, y: e.clientY }; } });
  let turned = null;
  addEventListener('deviceorientation', (e) => {
    if (lesson !== 'look' || e.alpha === null) { turned = null; return; }
    if (turned !== null) looked(Math.min(Math.abs(e.alpha - turned), 20) * 2); turned = e.alpha;
  });
  function follow(r) {
    if (r.mode === 'falling' && previous?.mode !== 'falling') { learned('aim', 'exit', 'fall'); hideToast(); }
    if (r.mode === 'returning') learned('look', 'back');
    if (previous && r.mode === previous.mode) {
      if (lesson === 'aim') {
        const t = Math.abs(((r.aim.heading - previous.aim.heading + 540) % 360) - 180) * Math.cos(r.aim.dip * Math.PI / 180);
        moved += t + Math.abs(r.aim.dip - previous.aim.dip); if (moved > 8) learned('aim');
      }
      if (lesson === 'exit' && r.place && r.place.title !== previous.place?.title) names++;
      if (lesson === 'exit' && names >= 3 && Date.now() - shownAt > 4000) learned('exit');
    }
    previous = { mode: r.mode, aim: { ...r.aim }, place: r.place };
  }

  // ---- The slot above the shaft: guidance first, then how to get a line at all, then the lesson
  function showSlot() {
    let line = '';
    const closed = started && reading?.mode === 'closed';
    if (guide) {
      const { turn, tilt, done, name } = guide, parts = [];
      if (Math.abs(turn) >= 1) parts.push(`turn ${turn > 0 ? 'right' : 'left'} ${round(Math.abs(turn))}°`);
      if (Math.abs(tilt) >= 1) parts.push(`tilt ${tilt > 0 ? 'down' : 'up'} ${round(Math.abs(tilt))}°`);
      line = done ? `You are looking at ${name}.` : `To ${name}: ${parts.join(', ') || 'almost there'}`;
      put('pointer', round(Math.atan2(tilt, turn) * 180 / Math.PI), (a) => $('.pointer').style.setProperty('--a', `${a}deg`));
    } else if (closed && reading?.aim.dip > 0) line = 'Almost. A little steeper and the window opens.';
    else if (closed) line = aimBy === 'phone' ? 'You are pointing at the sky. Tip the phone down toward the floor.' : 'You are looking at the sky. Look down toward the floor.';
    show('.note', !!line); show('.note-stop', !!guide); show('.pointer', !!guide && !guide.done);
    put('found', !!guide?.done, (v) => $('.note').classList.toggle('found', v));
    text('.note-text', line);
    const next = started && !line && reading ? LESSONS.find(([id, modes]) => !taught.has(id) && modes.includes(reading.mode) && (id !== 'find' || taught.has('back'))) : null;
    if ((next?.[0] ?? null) !== lesson) { lesson = next?.[0] ?? null; moved = names = 0; shownAt = Date.now(); }
    show('.coach', !!next); text('.coach-text', next ? next[2]() : '');
    put('lesson', lesson, (v) => { root.dataset.lesson = v ?? ''; });
  }

  // ---- The place name fills its measure exactly: short names run wide, long ones narrow
  const nameBox = $('.name'), nameText = $('.name span');
  function fitName() {
    const room = nameBox.clientWidth; if (!room) return;
    const css = getComputedStyle(nameBox), base = parseFloat(css.getPropertyValue('--size')), at = (stretch, size = base) => { nameText.style.fontStretch = `${stretch}%`; nameText.style.fontSize = `${size}px`; return nameText.offsetWidth; };
    nameBox.classList.remove('two');
    const wide = at(125);
    if (wide <= room) { at(125, Math.min(parseFloat(css.getPropertyValue('--cap')), base * room / wide * .99)); return; }
    const narrow = at(62);
    if (narrow <= room) at(Math.floor(62 + (room - narrow) / (wide - narrow) * 63));
    else { nameBox.classList.add('two'); at(78, base * .7); }
  }
  document.fonts?.ready.then(fitName); document.fonts?.addEventListener?.('loadingdone', fitName);
  new ResizeObserver(() => { fitName(); if (reading) { last.delete('scale'); setReading(reading); } }).observe(nameBox);

  // ---- The depth scale: the actual line, laid out straight, with its layers in proportion
  const segs = $$('.seg'), ticks = $$('.tick'), scale = $('.scale');
  function setScale(layers, km, from, to) {
    put('scale', `${km.toFixed(0)}|${from}|${to}|${settings.units}`, () => {
      const box = scale.getBoundingClientRect(), flat = box.width > box.height, length = Math.max(box.width, box.height) || 1;
      segs.forEach((s, i) => {
        const l = layers[i]; s.hidden = !l; if (!l) return;
        const part = (l.endKm - l.startKm) / km;
        // Real gradient: each layer runs hotter toward the deepest point of the line.
        const deep = (layers.length - 1) / 2, inner = layers[i < deep ? i + 1 : i > deep ? i - 1 : i], hot = `color-mix(in oklab, ${RAMP[l.id]}, ${i === deep ? '#fff3d2 30%' : RAMP[inner.id] + ' 50%'})`;
        s.style.cssText = `--a:${l.startKm / km};--s:${part};--g:${(i < deep ? [RAMP[l.id], hot] : i > deep ? [hot, RAMP[l.id]] : [RAMP[l.id], hot, RAMP[l.id]]).join()}`;
        s.firstChild.hidden = part * length < (flat ? 66 : 32);
        s.querySelector('b').textContent = l.name; s.querySelector('em').textContent = degrees(l.tempC, 100);
      });
      const unit = imperial() ? MILE : 1, total = km * unit, step = [50, 100, 200, 500, 1000].find((n) => total / n <= 13) ?? 1000;
      ticks.forEach((t, i) => {
        const at = (i + 1) * step / total; t.hidden = at > .985; if (t.hidden) return;
        t.style.cssText = `--a:${at}`; const major = i % 2 === 1; t.classList.toggle('major', major);
        t.firstChild.textContent = major && at < .95 ? count((i + 1) * step) : '';
      });
      $('.from b').textContent = from; $('.to b').textContent = to; $('.to span').textContent = distance(km);
      const crossed = [...new Set(layers.map((l) => l.name.toLowerCase()))];
      $('.depth').setAttribute('aria-label', `Your line: ${distance(km)} from ${from} to ${to}, crossing the ${crossed.join(', ')}.`);
    });
  }
  function setDepth(d) {
    show('.flag', !!d); if (!d) return;
    put('rider', d.progress.toFixed(3), (v) => $('.flag').style.setProperty('--a', v));
    text('.flag b', `${distance(d.km)} down`);
    text('.flag span', layersAlong(90).find((l) => l.id === d.layer)?.name ?? d.layer ?? '');
    text('.flag span + span', degrees(d.tempC, 50));
  }

  // ---- Readings
  let liveTimer, sunKey, altitude = 0;
  function setReading(r) {
    reading = r;
    const { place, time, weather, aim, exit, layers, from, mode, depth, scene } = r;
    if (from?.name) setHomeName(from.name);
    const closed = mode === 'closed' || !place || !exit;
    show('.here', true); show('.depth', true);

    put('name', closed ? (aim.dip > 0 ? 'Too shallow' : 'Open sky') : place.title, (v) => { nameText.textContent = v; fitName(); });
    text('.pin-there', dialogs.big.open && place ? place.title : 'Exit');
    text('.where', closed ? (aim.dip > 0 ? 'Look down a little more.' : 'Your line misses the Earth.') : place.subtitle || '');
    put('sky', closed, (v) => $('.here').classList.toggle('sky', v)); // keeps its height, so the plate does not jump
    text('.aim', aim.dip > 0 ? `Aimed ${round(aim.dip)}° down, ${COMPASS[round(aim.heading / 45) % 8]}` : `Aimed ${round(-aim.dip)}° up`);
    if (!closed) {
      if (time) {
        text('.time', time.clock);
        text('.day', time.day + ({ tomorrow: ', tomorrow for you', yesterday: ', yesterday for you' }[time.note] || ''));
      }
      // The sun moves a quarter degree a minute: recompute only when the place or the minute changes.
      const key = `${exit.lat.toFixed(1)},${exit.lon.toFixed(1)},${Math.floor(Date.now() / 60000)}`;
      if (key !== sunKey) { sunKey = key; altitude = sun(exit.lat, exit.lon, new Date()).altitude; }
      const state = altitude > 6 ? 'Daylight' : altitude > -0.8 ? 'Low sun' : altitude > -8 ? 'Twilight' : 'Night';
      text('.air', [state, weather && label(weather, altitude > -0.8).toLowerCase(), weather && Number.isFinite(weather.tempC) ? degrees(weather.tempC) : ''].filter(Boolean).join(', '));
      setScale(layers, exit.chordKm, from.name || 'You', place.title);
    }
    put('idle', closed, (v) => $('.depth').classList.toggle('idle', v));
    setDepth(closed ? null : depth);
    show('.photo', mode === 'there' && !!scene);
    if (mode === 'there' && scene) text('.photo', [scene.label, scene.credit].filter(Boolean).join('. '));
    if (from) globe?.set({ from, exit: closed ? null : exit, aim, depth: closed ? null : depth });

    text('.fall', { falling: 'Falling', returning: 'Falling home', there: 'Fall back home' }[mode] || 'Fall through');
    put('fall-off', mode !== 'there' && (mode !== 'looking' || closed), (v) => { fallButton.disabled = v; });
    put('tools-off', !['closed', 'looking'].includes(mode), (v) => { $('[data-do=find]').disabled = $('.enlarge').disabled = v; });
    put('reset-off', ['falling', 'returning'].includes(mode), (v) => { $('[data-do=reset]').disabled = v; });
    put('mode', mode, (v) => { root.dataset.mode = v; });
    follow(r); showSlot();

    // Speak a place only once the aim has rested on it.
    put('live', closed ? 'Open sky' : `${place.title}, ${place.subtitle || ''}`, (v) => {
      clearTimeout(liveTimer);
      liveTimer = setTimeout(() => { $('.live').textContent = v; }, 1200);
    });
  }

  // ---- Loading
  const loading = document.getElementById('loading');
  let isReady = !loading;
  const setProgress = (p) => {
    if (isReady) return;
    const bar = $('[role=progressbar]', loading), n = round(clamp(p, 0, 1) * 100);
    loading.style.setProperty('--p', p); bar.setAttribute('aria-valuenow', n); bar.textContent = `${n}%`;
  };
  function ready() {
    if (isReady) return;
    setProgress(1);
    isReady = true;
    const gentle = settings.motion === 'gentle';
    loading.classList.add(gentle ? 'fade' : 'open');
    setTimeout(() => { loading.remove(); open('welcome'); }, gentle ? 400 : 1100);
  }
  if (loading) {
    const skip = $('button', loading);
    skip.addEventListener('click', ready);
    setTimeout(() => { skip.hidden = false; }, 3000);
    setTimeout(ready, 20000);
  } else open('welcome');

  showSettings();
  return {
    setProgress, ready, setReading, toast, settings, setSetting,
    setGuide: (g) => { guide = g; showSlot(); },
  };
}
