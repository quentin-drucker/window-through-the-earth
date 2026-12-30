import './ui.css';
import { sun } from './earth.js';

const STORE = 'window-through-the-earth';
const CUT = '<i class="cut" aria-hidden="true"></i>';
const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
const round = Math.round;
const icon = (d) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICONS = {
  find: icon('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>'),
  reset: icon('<path d="M5 12a7.5 7.5 0 1 0 2.4-5.5M7.8 2.6 7 7l4.4.8"/>'),
  settings: icon('<path d="M3 7h9m5 0h4M3 17h4m5 0h9"/><circle cx="14.5" cy="7" r="2.5"/><circle cx="9.5" cy="17" r="2.5"/>'),
  help: icon('<path d="M8 8.6C8 6 9.8 4.5 12.1 4.5S16.2 6 16.2 8.3c0 3-4.1 3.2-4.1 6.4"/><circle class="dot" cx="12.1" cy="19" r="1.3"/>'),
  sun: icon('<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v3m0 13v3M2.5 12h3m13 0h3M5.3 5.3l2.1 2.1m9.2 9.2 2.1 2.1m0-13.4-2.1 2.1m-9.2 9.2-2.1 2.1"/>'),
  low: icon('<path d="M2.5 17.5h19M7 17.5a5 5 0 0 1 10 0M12 6v3M4.2 10l2 1.7M19.8 10l-2 1.7M7 21h10"/>'),
  moon: icon('<path d="M19.5 14.8A8 8 0 1 1 10 4.2a6.5 6.5 0 0 0 9.5 10.6Z"/>'),
};
const CLOSE = `<button class="x" type="button" aria-label="Close">${CUT}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>`;

// ---- The peephole picture: five cut rings, each named along its own arc.
const RINGS = [
  ['crust', 'Crust', 196, '#8a5a44', '#fff'],
  ['upper', 'Upper mantle', 168, '#b8452f', '#fff'],
  ['lower', 'Lower mantle', 138, '#e0662b', '#0b1a1f'],
  ['outer', 'Outer core', 108, '#f6a821', '#17323a'],
  ['inner', 'Inner core', 79, '#fff0b8', '#17323a'],
];
function peephole() {
  const wobble = (r, n, seed) => {
    let d = '';
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const q = r + Math.sin(a * n + seed) * 1.5 + Math.sin(a * (n * 2 + 1) + seed * 3) * 0.9;
      d += `${i ? 'L' : 'M'}${(q * Math.cos(a)).toFixed(1)} ${(q * Math.sin(a)).toFixed(1)}`;
    }
    return d + 'Z';
  };
  const roofs = [-38, -26, -15, -5, 7, 17, 29, 42].map((a, i) => {
    const h = [9, 16, 12, 24, 14, 19, 10, 13][i];
    return `<path transform="rotate(${a})" d="M-4.5 56V${52 - h}${i % 3 === 0 ? 'l4.5-6 4.5 6' : 'h9'}V56Z"/>`;
  }).join('');
  const rings = RINGS.slice().reverse().map(([id, name, r, fill, ink], i) => {
    const hole = r - (id === 'inner' ? 27 : 28.5);
    const mid = r - 18;
    return `<path class="ring" fill="${fill}" fill-rule="evenodd" d="M-215 0a215 215 0 1 0 430 0a215 215 0 1 0-430 0Z${wobble(hole, 7 + i * 2, i + 1)}"/>
      <path id="arc-${id}" fill="none" d="M${-mid} 0A${mid} ${mid} 0 0 1 ${mid} 0"/>
      <text fill="${ink}"><textPath href="#arc-${id}" startOffset="50%" text-anchor="middle">${name}</textPath></text>`;
  }).join('');
  return `<svg class="peep" viewBox="-200 -200 400 400" role="img" aria-label="A tunnel of five paper rings, from the outside in: crust, upper mantle, lower mantle, outer core and inner core. At the end, a small city under an open sky.">
    <circle r="60" fill="#a9ccd4"/><circle cx="17" cy="-20" r="9" fill="#fff"/>
    <path fill="#dfe9e4" d="M-40-8c2-8 12-9 15-3 6-3 11 1 10 6h-26z"/>
    <g fill="#17323a">${roofs}</g>${rings}</svg>`;
}

// ---- The dial: "you" at the top, "there" at twice the dip around the circle.
const DIAL_R = 40;
const DIAL = `<svg class="dial" viewBox="-46 -56 118 112" aria-hidden="true">
  <circle r="40" fill="#8a5a44"/><circle r="38" fill="#b8452f"/><circle r="33.5" fill="#e0662b"/>
  <circle r="21.9" fill="#f6a821"/><circle r="7.7" fill="#fff0b8"/>
  <g class="chord"><line class="halo" y1="-40"/><line class="line" y1="-40"/><circle class="there" r="4.5"/><text class="there-label">there</text></g>
  <circle class="you" cy="-40" r="4.5"/><text y="-47" text-anchor="middle">you</text></svg>`;

export function layerPhrase(layers) {
  const ids = new Set(layers.map((l) => l.id));
  const names = [];
  if (ids.has('lower-mantle')) names.push('mantle');
  else if (ids.has('upper-mantle')) names.push('upper mantle');
  if (ids.has('outer-core')) names.push('outer core');
  if (ids.has('inner-core')) names.push('inner core');
  if (!names.length) names.push('crust');
  const last = names.pop();
  return 'the ' + (names.length ? `${names.join(', ')} and ${last}` : last);
}

const homeBlock = (id) => `<div class="home">
  <p>Looking from <strong class="home-name">Seattle</strong></p>
  <div class="home-row"><button class="plain locate" type="button">Use my location</button>
  <div class="field"><label for="${id}">or type a city</label><input id="${id}"></div></div>
  <p class="home-status" role="status"></p></div>`;

const choice = (name, legend, options) => `<fieldset><legend>${legend}</legend><div class="choice">${options.map(([v, t]) =>
  `<label><input type="radio" name="${name}" value="${v}"><span>${t}</span></label>`).join('')}</div></fieldset>`;

const TEMPLATE = `
<header class="top">${CUT}
  <section class="card place" aria-label="On the other side" hidden>${CUT}
    <h2 class="title"></h2><p class="subtitle"></p>
    <p class="clock"><span class="time"></span> <span class="day"></span></p>
    <p class="sky"><span class="sky-icon"></span><span class="sky-text"></span></p>
  </section>
  <section class="card section" aria-label="Your line through the Earth" hidden>${CUT}${DIAL}<p class="line-text"></p></section>
</header>
<div class="arrow" aria-hidden="true" hidden><svg viewBox="-30 -30 60 60"><path d="M-20-9H2v-13L26 0 2 22V9h-22l7-9z"/></svg></div>
<footer class="lower">
  <div class="toast" hidden>${CUT}<span class="toast-text" role="status"></span><button class="plain toast-action" type="button" hidden></button></div>
  <div class="note" hidden>${CUT}<span class="note-text"></span><button class="plain note-stop" type="button" aria-label="Stop guiding">Stop</button></div>
  <button class="fall" type="button" disabled>${CUT}<span>Fall through</span></button>
  <nav class="tools" aria-label="Tools">${CUT}
    <button type="button" data-do="find">${ICONS.find}<span>Find a place</span></button>
    <button type="button" data-do="reset">${ICONS.reset}<span>Reset</span></button>
    <button type="button" data-do="settings">${ICONS.settings}<span>Settings</span></button>
    <button type="button" data-do="help">${ICONS.help}<span>Help</span></button>
  </nav>
</footer>
<p class="sr live" aria-live="polite"></p>

<dialog class="welcome" aria-labelledby="w-title">${CUT}<div class="scroll">
  <div class="hero">${peephole()}</div>
  <div class="lead">
    <h1 id="w-title" tabindex="-1" autofocus>Window Through the Earth</h1>
    <p class="intro">${touch ? 'Point your phone at the floor' : 'Look down at the floor'} and a hole opens straight through the planet. At the far end is the real place where that line comes out, with its own time and weather, right now. Then you can fall through.</p>
    <button class="go" type="button">${CUT}<span>Open the window</span></button>
    ${homeBlock('w-city')}
  </div>
  <div class="more">
    <section><h2>What the rings mean</h2><p>Each ring is a layer of rock or metal that your line crosses. Look straight down and you pass through all five. Look toward the horizon and you only skim the crust.</p></section>
    <section class="${touch ? 'first' : ''}"><h2>On a phone or tablet</h2><p>Hold it like a camera and point it at the floor. Turn around or tilt to move the far end. You can drag with a finger instead; switch in Settings.</p></section>
    <section class="computer"><h2>On a computer</h2><p>Drag to look around, or use the arrow keys.</p>
      <dl class="keys"><div><dt><kbd>Enter</kbd> or <kbd>Space</kbd></dt><dd>Fall through, fall back</dd></div><div><dt><kbd>F</kbd></dt><dd>Find a place</dd></div><div><dt><kbd>R</kbd></dt><dd>Reset the view</dd></div><div><dt><kbd>S</kbd></dt><dd>Settings</dd></div><div><dt><kbd>M</kbd></dt><dd>Sound on or off</dd></div><div><dt><kbd>H</kbd> or <kbd>?</kbd></dt><dd>This window</dd></div><div><dt><kbd>Esc</kbd></dt><dd>Close a window</dd></div></dl></section>
    <section><h2>Your location stays with you</h2><p>It never leaves this device. Only a rounded point on the far side is sent, to the weather service.</p></section>
    <section><h2>Credits</h2><p>Cities from <a href="https://www.geonames.org/" target="_blank" rel="noopener">GeoNames</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>). Coastlines from <a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener">Natural Earth</a>. Weather from <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>).</p></section>
  </div></div>${CLOSE}</dialog>

<dialog class="find" aria-labelledby="f-title">${CUT}<div class="scroll">
  <h2 id="f-title">Find a place</h2>
  <p>Pick a city and an arrow will show you where to point.</p>
  <div class="field"><label for="f-city">City</label><input id="f-city" autofocus></div>
  </div>${CLOSE}</dialog>

<dialog class="settings" aria-labelledby="s-title">${CUT}<div class="scroll">
  <h2 id="s-title" tabindex="-1" autofocus>Settings</h2>
  ${homeBlock('s-city')}
  <fieldset class="sound"><legend>Sound</legend><label class="check"><input type="checkbox" name="sound"><span>On</span></label>
    <label class="range"><span class="sr">Volume</span><input type="range" name="volume" min="0" max="100" step="5"></label></fieldset>
  ${touch ? choice('aim', 'Aim by', [['phone', 'Moving the phone'], ['drag', 'Dragging']]) : ''}
  ${choice('units', 'Distance and temperature', [['metric', 'Kilometers, °C'], ['imperial', 'Miles, °F']])}
  ${choice('floor', 'Floor around the hole', [['paper', 'Paper'], ['camera', 'My camera']])}
  ${choice('motion', 'Motion', [['full', 'Full'], ['gentle', 'Gentle']])}
  </div>${CLOSE}</dialog>`;

export function createUI(root, handlers) {
  root.innerHTML = TEMPLATE;
  const $ = (s, el = root) => el.querySelector(s);
  const $$ = (s, el = root) => [...el.querySelectorAll(s)];
  const call = (name, ...args) => handlers[name]?.(...args);

  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE)) || {}; } catch { /* storage blocked or damaged: use defaults */ }
  const settings = {
    volume: 0.6, muted: false, units: 'metric', floor: 'paper',
    motion: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'gentle' : 'full', ...saved,
  };
  const setSetting = (key, value) => {
    settings[key] = saved[key] = value;
    try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch { /* private mode: lasts for this visit */ }
    showSettings();
    if (reading) setReading(reading);
    call('onSetting', key, value);
  };

  let reading = null, guide = null, aimBy = 'drag', started = false;

  // Writes to the page only when a value differs from the last one written.
  const last = new Map();
  const put = (key, value, write) => { if (last.get(key) !== value) { last.set(key, value); write(value); } };
  const text = (sel, value) => put(sel, value, (v) => { $(sel).textContent = v; });
  const show = (sel, on) => put(sel + ':shown', on, (v) => { $(sel).toggleAttribute('hidden', !v); });

  // ---- Dialogs
  const dialogs = { welcome: $('.welcome'), find: $('.find'), settings: $('.settings') };
  const anyOpen = () => $('dialog[open]');
  const open = (name) => {
    if (anyOpen() || document.getElementById('loading')) return;
    dialogs[name].returnValue = '';
    dialogs[name].showModal();
    $('.scroll', dialogs[name]).scrollTop = 0;
  };
  for (const d of Object.values(dialogs)) {
    let pressedOutside = false;
    d.addEventListener('pointerdown', (e) => { pressedOutside = e.target === d; });
    d.addEventListener('click', (e) => { if (pressedOutside && e.target === d) d.close(); });
    $('.x', d).addEventListener('click', () => d.close());
  }

  const go = $('.go');
  async function aimWithPhone() {
    let ok = false;
    try { ok = await call('onUseSensors'); } catch { /* treated as a refusal */ }
    aimBy = ok === false ? 'drag' : 'phone';
    if (ok === false) { call('onDragMode'); toast('This device is not sharing its motion. Drag to look around instead.'); }
    showSettings(); showNote();
  }
  function aimByDragging() { aimBy = 'drag'; call('onDragMode'); showSettings(); showNote(); }
  function start(withPhone) {
    if (started) return;
    started = true;
    // iOS shows its motion prompt only when asked inside the tap itself, so this comes first.
    if (withPhone) aimWithPhone(); else aimByDragging();
    call('onStart');
    $('span', go).textContent = 'Back to the window';
    if (touch && !withPhone) toast('Drag to look around, or aim by moving the phone.', { action: 'Use the phone', onAction: aimWithPhone });
  }
  go.addEventListener('click', () => { start(touch); dialogs.welcome.close(); });
  dialogs.welcome.addEventListener('close', () => start(false));
  dialogs.welcome.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.id === 'w-title') { e.preventDefault(); go.click(); }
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
        name.textContent = p.name; country.textContent = [p.state, p.country].filter(Boolean).join(', ');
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
      const places = q ? (await call('onSearch', q)) || [] : [];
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
    cityField($('input', block), (p) => { setHomeName(p.name); homeStatus(`Now looking from ${p.name}, ${p.country}.`); call('onHome', p); });
    const locate = $('.locate', block);
    locate.addEventListener('click', async () => {
      locate.disabled = true; homeStatus('Finding you');
      let place = null;
      try { place = await call('onLocate'); } catch { /* same as not found */ }
      locate.disabled = false;
      if (place) setHomeName(place.name || 'your location');
      homeStatus(place ? 'Now looking from where you are.' : 'Your location is not available. Type a city instead.');
    });
  }
  const clearFind = cityField($('#f-city'), (p) => { dialogs.find.close(); call('onFind', p); });
  dialogs.find.addEventListener('close', clearFind);

  // ---- Settings
  function showSettings() {
    root.dataset.motion = settings.motion;
    for (const key of ['units', 'floor', 'motion']) { const r = $(`[name=${key}][value=${settings[key]}]`); if (r) r.checked = true; }
    if (touch) $(`[name=aim][value=${aimBy}]`).checked = true;
    $('[name=sound]').checked = !settings.muted;
    $('[name=volume]').value = settings.volume * 100;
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
    reset: () => {
      if ($('[data-do=reset]').disabled) return;
      call('onReset');
      toast('View reset.', { action: 'Undo', onAction: () => call('onUndoReset') });
    },
    settings: () => open('settings'),
    help: () => open('welcome'),
    mute: () => { setSetting('muted', !settings.muted); toast(settings.muted ? 'Sound off.' : 'Sound on.'); },
  };
  // After a mouse click, drop focus so the next Space or Enter means "fall", not "press that button again".
  const pressed = (button, run) => button.addEventListener('click', (e) => { if (e.detail) button.blur(); run(); });
  pressed(fallButton, fall);
  $$('[data-do]').forEach((b) => pressed(b, actions[b.dataset.do]));
  $('.note-stop').addEventListener('click', () => call('onFind', null));

  const KEYS = { f: 'find', r: 'reset', s: 'settings', h: 'help', '?': 'help', m: 'mute' };
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (anyOpen() || document.getElementById('loading') || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (e.key === 'Enter' || e.key === ' ') {
      if (e.target.closest?.('button, a')) return;
      e.preventDefault(); fall();
    } else {
      const action = KEYS[e.key.toLowerCase()];
      if (action) { e.preventDefault(); actions[action](); }
    }
  });

  // ---- Toast
  let toastTimer, toastRun;
  const hideToast = () => { $('.toast').hidden = true; $('.toast-text').textContent = ''; };
  function toast(message, { action, onAction } = {}) {
    clearTimeout(toastTimer);
    $('.toast').hidden = false;
    $('.toast-text').textContent = message;
    const b = $('.toast-action');
    b.hidden = !action; b.textContent = action || '';
    toastRun = onAction;
    toastTimer = setTimeout(hideToast, action ? 8000 : 5000);
  }
  $('.toast-action').addEventListener('click', () => { const run = toastRun; hideToast(); run?.(); });

  // ---- The line above the main button: guidance first, else how to open the hole
  function showNote() {
    const closed = reading?.mode === 'closed';
    let line = '';
    if (guide) {
      const { turn, tilt, done, name } = guide, parts = [];
      if (Math.abs(turn) >= 1) parts.push(`turn ${turn > 0 ? 'right' : 'left'} ${round(Math.abs(turn))}°`);
      if (Math.abs(tilt) >= 1) parts.push(`tilt ${tilt > 0 ? 'down' : 'up'} ${round(Math.abs(tilt))}°`);
      line = done ? `You are looking at ${name}.` : `${name}: ${parts.join(', ') || 'almost there'}`;
      put('arrow', round(Math.atan2(tilt, turn) * 180 / Math.PI), (a) => $('.arrow').style.setProperty('--a', `${a}deg`));
    } else if (closed) {
      line = aimBy === 'phone' ? 'That way is only sky. Tip the phone down toward the floor.' : 'That way is only sky. Look down toward the floor to open the hole.';
    }
    show('.note', !!line);
    show('.note-stop', !!guide);
    show('.arrow', !!guide && !guide.done);
    put('found', !!guide?.done, (v) => $('.note').classList.toggle('found', v));
    text('.note-text', line);
  }

  // ---- Readings
  let liveTimer, sunKey, altitude = 0;
  const num = (n) => round(n).toLocaleString('en-US');
  function setReading(r) {
    reading = r;
    const { place, time, weather, aim, exit, layers, from, mode } = r;
    const imperial = settings.units === 'imperial';
    if (from?.name) setHomeName(from.name);

    const closed = mode === 'closed' || !place || !exit;
    show('.place', true); show('.section', true);
    text('.title', closed ? 'Only sky' : place.title);
    text('.subtitle', closed ? 'Your line misses the planet' : place.subtitle || '');
    show('.clock', !closed && !!time); show('.sky', !closed);
    if (!closed) {
      if (time) {
        text('.time', time.clock);
        text('.day', time.day + ({ tomorrow: ', already tomorrow', yesterday: ', still yesterday' }[time.note] || ''));
      }
      // The sun moves a quarter degree a minute: recompute only when the place or the minute changes.
      const key = `${exit.lat.toFixed(1)},${exit.lon.toFixed(1)},${Math.floor(Date.now() / 60000)}`;
      if (key !== sunKey) { sunKey = key; altitude = sun(exit.lat, exit.lon, new Date()).altitude; }
      const [state, pic] = altitude > 6 ? ['Sun is up', 'sun'] : altitude > -0.8 ? ['Sun is low', 'low'] : altitude > -8 ? ['Twilight', 'low'] : ['Night', 'moon'];
      put('sky-icon', pic, (p) => { $('.sky-icon').innerHTML = ICONS[p]; });
      const temp = weather && Number.isFinite(weather.tempC) ? `${round(imperial ? weather.tempC * 1.8 + 32 : weather.tempC)}°${imperial ? 'F' : 'C'}` : '';
      text('.sky-text', [state, weather?.label?.toLowerCase(), temp].filter(Boolean).join(', '));
    }

    const km = exit ? (imperial ? `${num(exit.chordKm * 0.621371)} miles` : `${num(exit.chordKm)} km`) : '';
    text('.line-text', closed ? 'Point below the horizon' : mode === 'there' ? `Home is ${km} away, through ${layerPhrase(layers)}` : `${km} through ${layerPhrase(layers)}`);
    show('.chord', !closed);
    if (!closed) put('dip', round(aim.dip * 4) / 4, (dip) => {
      const a = dip * 2 * Math.PI / 180, x = Math.sin(a) * DIAL_R, y = -Math.cos(a) * DIAL_R;
      for (const l of $$('.chord line')) { l.setAttribute('x2', x); l.setAttribute('y2', y); }
      $('.there').setAttribute('cx', x); $('.there').setAttribute('cy', y);
      const label = $('.there-label');
      const under = Math.abs(x) < 16 && y > 0;
      label.setAttribute('x', under ? x : x + 7); label.setAttribute('y', under ? y + 14 : y + 3);
      label.setAttribute('text-anchor', under ? 'middle' : 'start');
    });

    text('.fall > span', { falling: 'Falling', returning: 'Falling home', there: 'Fall back home' }[mode] || 'Fall through');
    put('fall-off', mode !== 'there' && (mode !== 'looking' || closed), (v) => { fallButton.disabled = v; });
    put('tools-off', !['closed', 'looking'].includes(mode), (v) => { $('[data-do=find]').disabled = v; });
    put('reset-off', ['falling', 'returning'].includes(mode), (v) => { $('[data-do=reset]').disabled = v; });
    put('mode', mode, (v) => { root.dataset.mode = v; });
    showNote();

    // Speak a place only once the aim has rested on it.
    put('live', closed ? 'Only sky' : `${place.title}, ${place.subtitle || ''}`, (v) => {
      clearTimeout(liveTimer);
      liveTimer = setTimeout(() => { $('.live').textContent = v; }, 1200);
    });
  }

  // ---- Loading
  const loading = document.getElementById('loading');
  let isReady = !loading;
  const setProgress = (p) => {
    if (isReady) return;
    loading.style.setProperty('--p', p);
    $('[role=progressbar]', loading).setAttribute('aria-valuenow', round(p * 100));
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
    setGuide: (g) => { guide = g; showNote(); },
  };
}
