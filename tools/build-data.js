// Builds public/data/places.bin and land.bin (both gzipped; .bin so that no server adds or strips an encoding).
//   places.bin  JSON columns, grouped by country and then south to north: countries [[code, towns]...], names (newlines between),
//               lat (hundredths of a degree, each relative to the one before), lon (hundredths), pop, states (US towns only)
//   land.bin    3600 x 1800 bytes from 90N 180W: 0 = sea, n = the nth country; each row is XORed with the row above
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { feature } from 'topojson-client';

const require = createRequire(import.meta.url);
const MIN_POP = 5000; // smaller places are kept where no kept town is within SPACING km
const SPACING = 20;
const W = 3600, H = 1800;

const RENAME = {
  'DE:Köln': 'Cologne', 'DE:Nürnberg': 'Nuremberg', 'DE:Hannover': 'Hanover', 'BE:Antwerpen': 'Antwerp', 'BE:Gent': 'Ghent',
  'BE:Brugge': 'Bruges', 'CH:Genève': 'Geneva', 'CH:Zürich': 'Zurich', 'CH:Luzern': 'Lucerne', 'CH:Biel/Bienne': 'Biel',
  'DK:Århus': 'Aarhus', 'ES:Sevilla': 'Seville', 'GR:Irákleion': 'Heraklion', 'GR:Pátra': 'Patras', 'IT:Padova': 'Padua',
  'SE:Göteborg': 'Gothenburg', 'NL:Almere Stad': 'Almere', "BY:Homyel'": 'Gomel', 'MA:Sale': 'Salé', 'MA:Oujda-Angad': 'Oujda',
  'KZ:Nur-Sultan': 'Astana', 'MN:Ulan Bator': 'Ulaanbaatar', 'PA:Panamá': 'Panama City', 'MV:Male': 'Malé', 'UA:Odessa': 'Odesa',
  'FM:Palikir - National Government Center': 'Palikir', 'MM:Nay Pyi Taw': 'Naypyidaw', 'YE:Al Ḩudaydah': 'Hodeidah',
  'YE:Ta‘izz': 'Taiz', 'MX:León de los Aldama': 'León', 'MX:Juárez': 'Ciudad Juárez', 'VN:Qui Nhon': 'Quy Nhon',
  'TH:Mueang Nonthaburi': 'Nonthaburi', 'IQ:As Sulaymānīyah': 'Sulaymaniyah', 'SY:Ḩamāh': 'Hama', 'SY:Ar Raqqah': 'Raqqa',
  'EG:Asyūţ': 'Asyut', 'RU:Nizhniy Novgorod': 'Nizhny Novgorod', 'MU:Port Mathurin': 'Port-Mathurin', 'RU:Tol’yatti': 'Tolyatti',
};
// GeoNames marks these languages with scholarly accents that English spelling leaves out (Al Faḩāḩīl, Thessaloníki).
const NO_ACCENTS = new Set('AE AF AM BD BG BH BT BY CY EG ER ET GE GR IL IN IQ IR JO JP KG KH KP KR KW KZ LA LB LK LY MK MM MN NP OM PK PS QA RU SA SD SY TH TJ UA YE'.split(' '));
const SKIP_TYPES = new Set(['PPLX', 'PPLQ', 'PPLH', 'PPLW', 'PPLCH']); // city districts, and places that no longer exist

const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[‘’ʻʼ`']/g, '').normalize('NFC');
const twoDigits = (n) => (n < 100 ? n : Number(n.toPrecision(2)));

const countryOf = (c) => (c.country === 'SH' ? { '01': 'AC', '03': 'TA' }[c.adminCode] ?? 'SH' : c.country);
const towns = require('all-the-cities')
  .filter((c) => !SKIP_TYPES.has(c.featureCode) && !(c.country === 'MS' && c.name === 'Plymouth')) // buried by a volcano
  .map((c) => ({
    cc: countryOf(c), pop: c.population, capital: c.featureCode === 'PPLC',
    name: RENAME[`${c.country}:${c.name}`] ?? (NO_ACCENTS.has(c.country) ? plain(c.name) : c.name.normalize('NFC')),
    lon: c.loc.coordinates[0], lat: c.loc.coordinates[1], state: c.country === 'US' ? c.adminCode : '',
  }))
  .sort((a, b) => b.capital - a.capital || b.pop - a.pop);

// Keep every town over MIN_POP and every capital; then the biggest place in each otherwise empty neighborhood.
const buckets = new Map();
const near = (t) => {
  const reach = Math.min(180, Math.ceil(SPACING / 111 / Math.max(0.01, Math.cos(t.lat * Math.PI / 180))));
  for (let y = -1; y <= 1; y++) for (let x = -reach; x <= reach; x++) {
    const lon = ((Math.floor(t.lon) + x + 540) % 360) - 180;
    for (const o of buckets.get(`${Math.floor(t.lat) + y},${lon}`) ?? []) {
      const dx = (((t.lon - o.lon + 540) % 360) - 180) * Math.cos(t.lat * Math.PI / 180);
      if (Math.hypot(dx, t.lat - o.lat) * 111.2 < SPACING) return true;
    }
  }
  return false;
};
const kept = towns.filter((t) => {
  if (t.pop < MIN_POP && !t.capital && near(t)) return false;
  const key = `${Math.floor(t.lat)},${Math.floor(t.lon)}`;
  buckets.set(key, [...(buckets.get(key) ?? []), t]);
  return true;
});

const codes = [...new Set(kept.map((t) => t.cc))].sort();
const ordered = codes.flatMap((cc) => kept.filter((t) => t.cc === cc).sort((a, b) => a.lat - b.lat));
const hundredths = (deg) => Math.round(deg * 100);
const places = {
  countries: codes.map((cc) => [cc, kept.filter((t) => t.cc === cc).length]),
  names: ordered.map((t) => t.name).join('\n'),
  lat: ordered.map((t, i) => hundredths(t.lat) - (i ? hundredths(ordered[i - 1].lat) : 0)),
  lon: ordered.map((t) => hundredths(t.lon)),
  pop: ordered.map((t) => twoDigits(t.pop)),
  states: ordered.filter((t) => t.state).map((t) => t.state).join(' '),
};

const world = require('world-atlas/countries-10m.json');
const shapes = feature(world, world.objects.countries).features;
const grid = new Uint8Array(W * H);
const cell = (lat, lon) => Math.min(H - 1, Math.floor((90 - lat) * 10)) * W + (Math.floor((lon + 180) * 10) + W) % W;

// Rings that cross the date line jump from 180 to -180: carry on past 180 instead.
// One that ends a full turn away goes around the South Pole, so close it along the pole.
function unroll(ring) {
  let turn = 0;
  const out = ring.map(([lon, lat], i) => {
    const step = i ? lon - ring[i - 1][0] : 0;
    if (Math.abs(step) > 180) turn -= Math.sign(step) * 360;
    return [lon + turn, lat];
  });
  return turn ? [...out, [out.at(-1)[0], -90], [out[0][0], -90], out[0]] : out;
}

function fill(rawRings, put) {
  const rings = rawRings.map(unroll);
  for (let row = 0; row < H; row++) {
    const lat = 89.95 - row / 10;
    const cuts = [];
    for (const ring of rings) for (let i = 1; i < ring.length; i++) {
      const [x1, y1] = ring[i - 1], [x2, y2] = ring[i];
      if ((y1 > lat) !== (y2 > lat)) cuts.push(x1 + (lat - y1) / (y2 - y1) * (x2 - x1));
    }
    cuts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i += 2) {
      const from = Math.ceil((cuts[i] + 180) * 10 - 0.5), to = Math.floor((cuts[i + 1] + 180) * 10 - 0.5);
      for (let col = from; col <= to; col++) put(row * W + (col + W) % W);
    }
  }
  // An islet can slip between cell centers: its outline always counts.
  const xs = rings[0].map((p) => p[0]), ys = rings[0].map((p) => p[1]);
  if (Math.max(...xs) - Math.min(...xs) < 0.3 && Math.max(...ys) - Math.min(...ys) < 0.3)
    for (const [lon, lat] of rings[0]) put(cell(lat, lon));
}

// The shapes carry no usable country code, so each takes the code of most towns inside it.
const FALLBACK = { Antarctica: 'AQ', 'Br. Indian Ocean Ter.': 'IO', 'Heard I. and McDonald Is.': 'HM', 'U.S. Minor Outlying Is.': 'UM', 'Clipperton I.': 'CP',
  'Siachen Glacier': 'IN', 'Coral Sea Is.': 'AU', 'Ashmore and Cartier Is.': 'AU', Akrotiri: 'CY', Dhekelia: 'CY', 'USNB Guantanamo Bay': 'CU', 'Indian Ocean Ter.': 'CX',
  'W. Sahara': 'EH', 'Isle of Man': 'IM', Singapore: 'SG', Liechtenstein: 'LI', Monaco: 'MC', 'St-Martin': 'MF', 'Saint Helena': 'SH' };
const townsByCell = new Map();
for (const t of kept) { const k = cell(t.lat, t.lon); townsByCell.set(k, [...(townsByCell.get(k) ?? []), t.cc]); }
for (const s of shapes) {
  const cells = new Set();
  for (const rings of s.geometry.type === 'Polygon' ? [s.geometry.coordinates] : s.geometry.coordinates) fill(rings, (k) => cells.add(k));
  const votes = {};
  for (const k of cells) for (const cc of townsByCell.get(k) ?? []) votes[cc] = (votes[cc] ?? 0) + 1;
  const cc = FALLBACK[s.properties.name] ?? Object.keys(votes).sort((a, b) => votes[b] - votes[a])[0];
  if (process.argv.includes('--verbose')) console.log(s.properties.name, '->', cc ?? '(skipped)');
  if (!cc) continue; // disputed reefs that are under water at high tide
  if (!codes.includes(cc)) { codes.push(cc); places.countries.push([cc, 0]); }
  for (const k of cells) grid[k] = codes.indexOf(cc) + 1;
}
// Bouvet Island comes as part of Norway.
codes.push('BV'); places.countries.push(['BV', 0]);
// The shapes draw Crimea and Western Sahara differently from the town list; the town list wins, so that the two never disagree.
for (const [from, to, north, south, west, east] of [['NO', 'BV', -54, -55, 3, 4], ['RU', 'UA', 46.3, 43.7, 32.3, 36.6], ['MA', 'EH', 27.6, 20.7, -17.2, -8.7]])
  for (let lat = south + 0.05; lat < north; lat += 0.1) for (let lon = west + 0.05; lon < east; lon += 0.1) // cell centers
    if (grid[cell(lat, lon)] === codes.indexOf(from) + 1) grid[cell(lat, lon)] = codes.indexOf(to) + 1;
// Atolls too small for the shapes still have towns.
for (const t of kept) if (!grid[cell(t.lat, t.lon)]) grid[cell(t.lat, t.lon)] = codes.indexOf(t.cc) + 1;

for (let i = grid.length - 1; i >= W; i--) grid[i] ^= grid[i - W];

mkdirSync(new URL('../public/data/', import.meta.url), { recursive: true });
for (const [name, bytes] of [['places.bin', Buffer.from(JSON.stringify(places))], ['land.bin', grid]]) {
  const packed = gzipSync(bytes, { level: 9 });
  writeFileSync(new URL('../public/data/' + name, import.meta.url), packed);
  console.log(name, bytes.length, 'bytes,', packed.length, 'gzipped');
}
console.log(kept.length, 'towns,', codes.length, 'countries and territories');
