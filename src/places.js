import tzlookup from '@photostructure/tz-lookup';

// ---- hand-written geography; every shape is "lon,lat lon,lat ..." and only its sea (or land) part counts ----

// Named waters, first match wins. Open edges stop short of the official limits: where unsure, the ocean's name is used.
const SEAS = shapes(`
Caspian Sea: 46,36 55,36 55,48 46,48
Sea of Azov: 34.5,47.5 39.7,47.5 38.5,45.8 37.3,45.35 36.6,45.35 35.4,45.25 34.8,46
Sea of Marmara: 26.7,40.35 27.2,40.2 30,40.2 30,41.05 29.05,41.08 27,41.1
Black Sea: 27.3,47 41.9,47 41.9,40.8 29.2,41.15 28,41.5 27.3,42.5
Aegean Sea: 22.5,41.2 26.2,41 26.7,40.3 28.3,37 27.9,36.2 26.3,35.2 23.6,35.5 22.9,36.4 23,37.4 23.2,38 22.8,38.9
Adriatic Sea: 12,46 14.5,46 19.6,42 19.4,40.4 18.5,40.1 16,41 13,43
Mediterranean Sea: -5.5,36.3 -2,37.5 -1,40 3,44 9,45.5 14,46 20,43 26,41.3 29,37.5 37,37.5 36,31 20,29.5 9,33 9,36 -5.5,34.5
Red Sea: 32.2,30.2 35.3,29.8 43.4,16 43.5,12.7 43.1,12.5 42,12.8 39,15 36.5,18 35,23 32,28
Gulf of Aden: 43.1,12.6 43.5,12.8 45,13.6 48,14.6 52.2,15.8 51.2,11.9 43,10.3 42.4,11.5
Persian Gulf: 47.3,30.8 50.7,30.6 55,27.5 56.7,27.3 56.5,26.4 56.1,26 55.8,25 54,23.5 50.5,24 47.3,28.5
Gulf of Oman: 56.5,26.4 57,27.3 61.5,25.6 59.8,22.5 58,23 56.2,24.5 56.1,26
Arabian Sea: 52.5,15 52.5,12 56,9 72,9 74.5,14 73,18 72.5,21 68,24.5 62,25.6 59.8,22.5 58,20
Strait of Malacca: 95.5,5.8 98.4,8 100.5,6.5 103.5,1.6 103.3,1 100,1.5 98,3.5
Andaman Sea: 93,13.7 94.3,16 97.5,17.5 99,12 98.4,8 95.5,5.8 93.8,7
Bay of Bengal: 80,15 80.2,10 82,7 92,7 92.5,12 94,16.5 91.5,23 87,23
Mozambique Channel: 32.5,-25.5 45,-25.5 45,-16 48.5,-12.8 40,-12.5 34,-19
Gulf of Thailand: 99,13.7 101,13.8 105,10.5 104.8,8.6 102.5,6.2 100,7 99,9
South China Sea: 103,6 104.9,8.6 107,11 109,15 105.5,19 107,22 114,23 117,23.3 120,22.3 120.5,18.5 119.7,15.5 119.8,13.5 117.3,8.5 116.3,7 113.5,3.4 111,1.8 104.5,1.6
Java Sea: 106.3,-5.8 106.5,-3.5 110.2,-2.9 114.5,-3.6 116,-4.2 117.5,-6.5 114.5,-7.6 111,-6.5
Makassar Strait: 117,-3.3 119,-3.3 119.8,0.6 117.8,0.8 116.5,-1
Flores Sea: 118.5,-6.8 120.5,-6.6 122.5,-6.8 122.8,-8 118.5,-8.1
Banda Sea: 123,-5.5 124,-4 130.5,-4 131,-6.5 128,-7.8 124.5,-7.5
Celebes Sea: 118.3,1.5 118.5,4.3 120,5.2 122.2,6.6 124.5,6.2 125,3.5 124.7,1.6 121,1.1
Sulu Sea: 117.3,6.3 117.4,8.2 119.7,10.7 121.8,11.7 122.9,9.5 122.3,7.2 120.5,5.9 119,5.4
Timor Sea: 124,-11 127.5,-8.7 130.5,-10.5 130.5,-12.8 128,-15 125.5,-14
Arafura Sea: 132,-8 138,-8 141.5,-9.5 141.5,-10.8 136.5,-11.8 131.5,-11
Gulf of Carpentaria: 136.8,-12.2 141.6,-11.2 142,-17 139,-18.2 135.3,-15
Great Australian Bight: 124,-33 124,-35 135.5,-35.5 135,-32 131,-31
Bass Strait: 145,-37.5 144,-39.5 144.8,-40.7 148,-40.8 147.5,-38.2
Tasman Sea: 150.5,-34 153,-30.5 163,-31 172.5,-35 172.8,-40 168,-44.5 166,-46.5 148,-43 149.8,-38
Coral Sea: 144.5,-11 152,-12 160,-12.5 165,-17 162,-22 154,-29 153,-27 150,-22 146,-18.5
Solomon Sea: 149,-8.5 149,-6 152,-5.6 155,-7 158,-9 156,-10 152,-9.5
Bismarck Sea: 146,-5 147.5,-2.5 150.5,-2.9 152,-4 150,-5.4 148,-5.4
Philippine Sea: 122.8,23.5 122.3,19 122.5,16 125.5,12 127,7 134,9 144,14.5 142,22 140.5,30 138,33 132,30.5 129,26.5 124.5,23.8
Taiwan Strait: 117,23.4 120.3,23.2 121.2,25.1 119.6,25.9
East China Sea: 119.5,25.8 122,25.6 124.5,25 127.3,27.2 129.5,30.5 128,32.8 126.5,33 122,32.3 120,28
Bohai Sea: 117,38.5 118.5,37 120.9,37.7 121.2,38.9 122.3,41 117.5,40
Yellow Sea: 119.5,34 121,32.4 126.2,33.4 127,37.8 124.5,40.2 121.3,39 121,37
Sea of Japan: 129.6,35.7 130.9,34.2 132.5,34.9 134.5,35.1 137,36 139.5,37.5 140.6,39.5 140.5,41.2 140.1,41.9 140.2,42.5 141,43 142.2,45.3 142.3,51 140.8,52 135,44 130,42.5 127.3,39.5 129,37
Sea of Okhotsk: 143,44.5 145.3,44.2 146.8,45 155.8,51 157,52.5 162,61 142,60 136,55 140.5,53.5 143,52 143.5,49 142.8,46.3
Bering Sea: 162.5,60 177,64.8 180,66 190.5,66 192,65.7 203,59 201,56 196.5,54.9 191,53.6 180,52.2 172,53.3 165,55.3 162.8,56.5
Gulf of Alaska: -153,58 -150,61 -144,61 -136,59 -136.5,57.5 -153,56.5
Chukchi Sea: 181,67.5 190,66.2 193,66.3 199,66 203.4,71.3 200,72.5 181,72
Beaufort Sea: -156,71.2 -154,73.5 -126,74.5 -125,70 -128,69 -141,69
East Siberian Sea: 150,71 150,75 178,73 178,69 160,68.5
Laptev Sea: 113,73 110,77 138,77 139,72.5 130,70.5
Kara Sea: 60,69.5 57.5,71 57,73 67,76.9 70,79 95,79 100,76.5 88,75 80,72 73,66 68,67
White Sea: 32,67.3 41,67 43,66.3 44.5,66 40.5,63.5 34,63.5
Barents Sea: 25.8,71.1 20,73 20,75 27,77 50,79.5 64,77 56.5,73.5 54,71 57,70 54,68 44.5,66.5 42,67.5 33,68.5
Norwegian Sea: 5.3,62 -5,63 -7,66 -5,70 5,73 16,73 25,71 20,69.3 17,68 13,65.5 9,63
Greenland Sea: -20,72 -12,71.5 -5,74 5,78 -5,80 -18,80 -22,75
Gulf of Bothnia: 17,60.6 21.5,60.7 26,65.5 22,66 17,62
Gulf of Finland: 23.3,59.2 23,59.95 30.5,60.7 30.3,59.3
Baltic Sea: 12.5,54.2 10.8,53.8 14,53.5 19,54 21.5,55 21.8,57 24.5,57 24.5,58.5 23.3,59.3 22.9,59.9 21,60.4 17.5,60.5 16,57 14.2,55.7 12.7,55.3
Danish Straits: 9.4,54 12.9,54 13,56.2 10,56.2
Kattegat: 10,56.2 13,56.2 12,57.7 10.7,57.7 9.8,57
Skagerrak: 8.1,57 10.6,57.7 11.6,58.3 10.7,59.3 7.2,58
North Sea: -4,58.3 -2.5,59 0,60.8 5,61 5.5,59 7,57.9 8.1,57 9.3,53.7 4,51 2.2,51.1 1.4,51.4 0.5,52 -0.5,53.5 -2,55.5 -4.3,57.4
English Channel: 1.5,51.05 1.9,50.9 1.7,50 -1.7,48.5 -4.5,48.4 -5.5,48.7 -5.6,50.15 -3.5,50.8 0.5,51.1
Irish Sea: -6.4,52.3 -5.3,51.95 -3.9,52.3 -4.2,53.1 -2.7,53.5 -3,54.9 -4.9,54.8 -5.6,54.7 -6.5,54
Bay of Biscay: -7.8,43.8 -4.7,48 -1,47.5 -0.8,43.3 -7.8,43.3
Baffin Bay: -68,70 -55,70 -57,75.5 -70,76.2 -79,75 -79,73.5
Davis Strait: -64,64 -52.5,64 -54,69.5 -66,69.5 -61,66.5
Labrador Sea: -55,53 -48,55 -44.5,59.9 -52,61 -63.5,60.3 -61,56.5
James Bay: -82.6,55 -79.4,54.7 -78.3,51 -81,50.8
Hudson Bay: -95,59 -94,62 -87,64 -79,62.5 -76.5,59 -77,55.2 -79.5,54.9 -82.5,55.2 -93,57
Hudson Strait: -78,62.5 -65,60.5 -65,61.8 -73,64.5 -78,64
Gulf of St. Lawrence: -66,50.3 -58,51.4 -57,51 -58.5,49 -59.2,47.7 -60.5,47 -61.5,45.8 -64.5,46 -66,48
Gulf of Mexico: -98,30 -84,30.5 -81.5,26 -81,25.1 -82,23 -84.9,21.9 -86.9,21.5 -90,20.5 -91,18 -98,18
Caribbean Sea: -86.8,21.3 -84.9,21.8 -80,22.3 -77,20.7 -74.3,20.2 -73,19 -71,18.9 -68.5,18.6 -67,18.2 -65,18.3 -62,17.3 -61.5,16 -61,14.5 -61.3,13 -61.8,12 -61.7,10.9 -62,10.4 -72,10.5 -75,10 -76.5,8 -77.5,8.2 -79.2,9.35 -80,9 -81.5,8.6 -83,9 -84,11 -84,15 -88.7,15.4 -89,16 -87.5,19
Gulf of California: -114.8,31.9 -112.5,31 -109.3,26.5 -108.5,25.2 -109.6,23.3 -110.5,24.5 -112,27 -114.5,30
Gulf of Guinea: -7,4.8 5,6.8 10,4.6 10,0 9,-0.5
Drake Passage: -67,-56.5 -63,-56 -58,-61 -63,-63
Scotia Sea: -55,-55 -40,-54.6 -30,-57 -46,-60 -55,-60.5
Weddell Sea: -55,-64.5 -15,-72 -20,-78 -40,-83 -85,-83 -62,-75 -62,-68
Ross Sea: 170,-72 202,-77.5 205,-86 160,-86 163,-77`);

// Floating ice that the land shapes leave out.
const ICE_SHELVES = shapes(`
Ross Ice Shelf: 167,-77.8 195,-78.4 202,-78 210,-87 155,-87
Ronne Ice Shelf: -62,-74.9 -49,-77.7 -36,-78.2 -35,-84 -90,-84 -80,-74`);
const GREENLAND_ICE = shapes('x: -60,76.5 -50,81 -30,81.5 -23,79 -26,74 -32,70 -38,66.5 -44,61.5 -47.5,61.8 -49.5,66 -50,70 -54,73.5 -57,75.5');

// Rough on purpose: this only picks an illustration. Never show it to people as a fact about the place.
const BIOMES = shapes(`
desert: -17,28 -15,16.5 35,17 37,22 33,30.5 10,33 -2,33 -10,28
desert: 35,30 47,31 56,23 52,16.5 44,17
desert: 52,35 60,34 61,28 56,29
desert: 69,24 74,29 72,30 68,27
desert: 53,44 66,45 66,38 57,38
desert: 76,37 92,37 108,39 112,44 96,44 78,41
desert: 115,-29 114,-22 124,-18 138,-20 142,-24 142,-31 130,-31.5 120,-30
desert: 12,-17 15,-29 22,-28 23,-22 17,-20
desert: -71,-18 -71.5,-29 -68.5,-27 -68,-20
desert: -118,39 -111,38 -109,32 -102,29 -103,26 -107,30 -112,29 -116,32
desert: -70,-40 -66,-39 -66,-47 -71,-50
desert: 43,8 51,11.5 48,4 42,3
mountain: 72,36 78,37 95,36 103,32 99,27 88,27 80,29 74,33
mountain: 68,37 80,43.5 82,42 74,37
mountain: 6,44 7,46.5 12,47.7 15.5,47.5 13,46 8,45.6
mountain: -74,8 -72,8 -76,0 -74,-12 -66,-17 -65,-26 -69,-33 -71,-46 -73,-50 -73.5,-45 -71,-33 -70,-18 -77,-9 -80,-3 -78,3
mountain: -125,60 -118,56 -113,49 -104.5,41 -105,35 -108,36 -112,42 -118,49 -130,57
mountain: -155,61 -150,64 -140,62 -138,59.5 -145,60.5
mountain: 40,44 48,42 46,41 41,42.8
mountain: 45,37 52,32 54,28.5 50,30 45,34
mountain: 36,14 40,13 40,7 36,6
mountain: 20,49.5 25,48 26.5,45.5 23,45.3 24,47.5 19,48.8
mountain: 7,60 9,62.5 16,68 19,69 15,65 12,61.5 9,59.5
mountain: 167.5,-45.5 172.8,-42 173,-42.5 169.5,-45
mountain: 84,49 88,52 102,52.5 98,50 90,48
mountain: 128,70 145,67 160,66 150,62 135,62
mountain: 137,-3.5 146,-6.5 145,-7.2 137,-4.7
mountain: -1.5,43.1 2.5,42.7 1,42.2 -1,42.6
forest: -76,3 -60,6 -51,2 -47,-3 -55,-11 -68,-13 -76,-8
forest: 9,4 28,4.5 29,-4 18,-5 10,-3
forest: 95,6 119,7 128,2 141,-2 155,-7 141,-6 132,-5 105,-7.5
forest: 92,26 108,22 109,12 98,8
forest: 119,19 127,19 127,6 120,6
forest: -135,64 -110,61 -95,58 -80,54 -57,53 -65,46 -90,46 -100,53 -118,54 -130,55
forest: -92,47 -70,47 -75,38 -83,31 -93,31
forest: -135,59 -122,50 -121,41 -124.5,40 -131,53
forest: 30,66 65,64.5 110,70 130,68 160,64 140,50 130,48 110,52 60,56 30,58
forest: 12,60 20,68 30,68 31,60 22,60 14,57
forest: 6,48 8,51.5 15,51 24,55 28,54 24,49 14,48.5
forest: -92,17.5 -83,15.5 -77.5,8.5 -83,8.5 -92,15
forest: -13,9 -8,8 -2,7 -3,5 -8,4.3 -13,8.5
forest: 145,-41 148.5,-41 147,-43.7 145.5,-43.5
forest: 147,-36.5 150,-33 152.5,-27 153.7,-30 150,-37.5
forest: 105,30 120,31 121,28 110,21.5 105,23
forest: 126,43 141,45.5 146,44 141,35 131,30.5 126,34
forest: -75,-37 -72,-37 -73,-48 -76,-48`);

function shapes(text) {
  return text.trim().split('\n').map((line) => {
    const [name, points] = line.split(': ');
    return { name, ring: points.split(' ').map((p) => p.split(',').map(Number)) };
  });
}
function inside(ring, lon, lat) {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[j];
    if ((y1 > lat) !== (y2 > lat) && lon < x1 + (lat - y1) / (y2 - y1) * (x2 - x1)) odd = !odd;
  }
  return odd;
}
// Shapes across the date line are written with longitudes beyond 180.
const lookUp = (list, lon, lat) => list.find((s) => inside(s.ring, lon, lat) || inside(s.ring, lon + 360, lat))?.name;

// Piecewise lines [x, y]...: the spine of the Americas (longitude by latitude) and the Indonesian arc (latitude by longitude).
const AMERICAS = [[-60, -67.3], [-55.5, -67.3], [-52.5, -71], [-45, -72.5], [-30, -70], [-18, -69], [-5, -79], [2, -77.5], [8, -77.3],
  [9.2, -79.5], [9.5, -83], [11, -84.8], [14, -87], [16.5, -94], [20, -102], [30, -112], [66, -130]];
const SUNDA_ARC = [[95, 30], [95.4, 5.5], [105.8, -6.2], [114.5, -8.2], [125, -8.8], [131, -8], [141.5, -9], [142.5, -11], [143, -37], [146.9, -43]];
function along(line, x) {
  const i = Math.max(1, line.findIndex((p) => p[0] >= x));
  const [x1, y1] = line[i - 1], [x2, y2] = line[i];
  return y1 + (y2 - y1) * Math.min(1, Math.max(0, (x - x1) / (x2 - x1)));
}
function ocean(lat, lon) {
  if (lat < -60) return 'Southern Ocean';
  if (lat > (lon > -45 && lon < 20 ? 72 : 66.5)) return 'Arctic Ocean';
  if (lon < 20 ? lon > along(AMERICAS, lat) : lat > 31 && lon < 45) return 'Atlantic Ocean';
  return lon >= 20 && (lon < 95 || (lon < 146.9 && lat < along(SUNDA_ARC, lon))) ? 'Indian Ocean' : 'Pacific Ocean';
}

// ---- names ----

const COUNTRY_NAMES = { HK: 'Hong Kong', MO: 'Macao', MM: 'Myanmar', TR: 'Turkey', CD: 'Democratic Republic of the Congo', CG: 'Republic of the Congo',
  PS: 'Palestine', UM: 'U.S. Pacific Islands', CP: 'Clipperton Island', AC: 'Ascension Island', TA: 'Tristan da Cunha', XK: 'Kosovo' };
const regionNames = new Intl.DisplayNames('en', { type: 'region' });
const countryName = (cc) => COUNTRY_NAMES[cc] ?? regionNames.of(cc).replace(' & ', ' and ');

// The land shapes file these territories under another flag than the town list does.
const FLAG = { RE: 'FR', GP: 'FR', MQ: 'FR', GF: 'FR', YT: 'FR', SJ: 'NO', BQ: 'NL', TK: 'NZ', CX: 'AU', CC: 'AU', NF: 'AU', TA: 'SH', AC: 'SH' };
const sameFlag = (a, b) => (FLAG[a] ?? a) === (FLAG[b] ?? b);

const STATES = Object.fromEntries(`AL Alabama,AK Alaska,AZ Arizona,AR Arkansas,CA California,CO Colorado,CT Connecticut,DE Delaware,DC District of Columbia,FL Florida,GA Georgia,HI Hawaii,ID Idaho,IL Illinois,IN Indiana,IA Iowa,KS Kansas,KY Kentucky,LA Louisiana,ME Maine,MD Maryland,MA Massachusetts,MI Michigan,MN Minnesota,MS Mississippi,MO Missouri,MT Montana,NE Nebraska,NV Nevada,NH New Hampshire,NJ New Jersey,NM New Mexico,NY New York,NC North Carolina,ND North Dakota,OH Ohio,OK Oklahoma,OR Oregon,PA Pennsylvania,RI Rhode Island,SC South Carolina,SD South Dakota,TN Tennessee,TX Texas,UT Utah,VT Vermont,VA Virginia,WA Washington,WV West Virginia,WI Wisconsin,WY Wyoming`
  .split(',').map((s) => [s.slice(0, 2), s.slice(3)]));

// Other names people type for big cities.
const ALIASES = { Cologne: 'koln', Munich: 'munchen', Nuremberg: 'nurnberg', Vienna: 'wien', Geneva: 'geneve', Antwerp: 'antwerpen anvers', Ghent: 'gent', Bruges: 'brugge',
  Seville: 'sevilla', Gothenburg: 'goteborg', Copenhagen: 'kobenhavn', Lisbon: 'lisboa', Rome: 'roma', Milan: 'milano', Naples: 'napoli', Turin: 'torino', Florence: 'firenze',
  Prague: 'praha', Warsaw: 'warszawa', Kraków: 'cracow', Moscow: 'moskva', Kyiv: 'kiev', Odesa: 'odessa', Athens: 'athina', Bucharest: 'bucuresti', Belgrade: 'beograd',
  Mumbai: 'bombay', Kolkata: 'calcutta', Chennai: 'madras', Bengaluru: 'bangalore', Yangon: 'rangoon', 'Ho Chi Minh City': 'saigon', Beijing: 'peking', Guangzhou: 'canton',
  Astana: 'nursultan', Marrakesh: 'marrakech', Fès: 'fez', 'New York City': 'nyc', 'Washington, D.C.': 'washington', Busan: 'pusan', 'Mexico City': 'cdmx', Cebu: 'cebu city' };

const LETTERS = { ß: 'ss', ø: 'o', ł: 'l', đ: 'd', ı: 'i', æ: 'ae', œ: 'oe', þ: 'th', ð: 'd', ə: 'e', ħ: 'h' };
const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[\p{M}‘’ʻʼ'`.]/gu, '').replace(/[ßøłđıæœþðəħ]/g, (c) => LETTERS[c])
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// ---- data ----

const RAD = Math.PI / 180, R = 6371;
let towns, land, loading, index;

async function fetchBytes(name, onProgress) {
  const res = await fetch((import.meta.env?.BASE_URL ?? '/') + 'data/' + name);
  if (!res.ok) throw new Error(`Could not load ${name} (${res.status})`);
  const total = Number(res.headers.get('content-length'));
  const chunks = [];
  let got = 0;
  for (const reader = res.body.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    if (total) onProgress(Math.min(1, got / total));
  }
  return new Blob(chunks);
}
const unzip = (blob) => new Response(new Blob([blob]).stream().pipeThrough(new DecompressionStream('gzip')));

// read(name, onProgress) -> bytes; tests pass one that reads the file.
export function loadPlaces(onProgress = () => {}, read = fetchBytes) {
  loading ??= load(onProgress, read).catch((err) => { loading = undefined; throw err; }); // so that a retry can work
  return loading;
}
async function load(onProgress, read) {
  const parts = [0, 0];
  const report = (i) => (f) => { parts[i] = f; onProgress(parts[0] * 0.85 + parts[1] * 0.15); };
  const [data, grid] = await Promise.all([
    read('places.bin', report(0)).then((b) => unzip(b).json()),
    read('land.bin', report(1)).then(async (b) => new Uint8Array(await unzip(b).arrayBuffer())),
  ]);
  for (let i = 3600; i < grid.length; i++) grid[i] ^= grid[i - 3600];

  const n = data.lat.length, states = data.states.split(' ');
  towns = { n, codes: data.countries.map((c) => c[0]), names: data.names.split('\n'), cc: new Uint8Array(n), pop: data.pop, state: new Map(),
    lat: new Float64Array(n), lon: Float64Array.from(data.lon, (v) => v / 100), xyz: new Float64Array(n * 3) };
  let i = 0, lat = 0;
  data.countries.forEach(([code, count], c) => {
    for (const end = i + count; i < end; i++) {
      lat += data.lat[i];
      towns.lat[i] = lat / 100;
      towns.cc[i] = c;
      towns.xyz.set(unit(towns.lat[i], towns.lon[i]), i * 3);
      if (code === 'US') towns.state.set(i, STATES[states[towns.state.size]]);
    }
  });
  land = grid;
  onProgress(1);
}

const unit = (lat, lon) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];
const code = (i) => towns.codes[towns.cc[i]];
const nautical = (lon) => { const h = Math.round(lon / 15); return h ? `Etc/GMT${h > 0 ? '-' : '+'}${Math.abs(h)}` : 'Etc/GMT'; }; // Etc signs run backward

// `state` is extra: only US towns have it, to tell the many Springfields apart.
const place = (i) => ({ name: towns.names[i], country: countryName(code(i)), ...(towns.state.has(i) && { state: towns.state.get(i) }),
  lat: towns.lat[i], lon: towns.lon[i], pop: towns.pop[i], tz: tzlookup(towns.lat[i], towns.lon[i]) });

// ---- questions the toy asks ----

export function search(text, limit = 8) {
  const q = fold(text);
  if (!q || !towns) return [];
  index ??= Array.from({ length: towns.n }, (_, i) => i).sort((a, b) => towns.pop[b] - towns.pop[a]).map((i) => {
    const name = fold(towns.names[i]);
    return { i, name, alias: towns.pop[i] > 100000 ? ALIASES[towns.names[i]] : undefined, key: `${name} ${fold(`${towns.state.get(i) ?? ''} ${countryName(code(i))}`)}` };
  });
  const words = q.split(' ');
  const tiers = [[], [], [], []];
  for (const t of index) {
    const tier = t.name === q || t.alias === q ? 0 : t.key.startsWith(q) || t.alias?.startsWith(q) ? 1 : ` ${t.name}`.includes(` ${q}`) ? 2
      : words.every((w) => ` ${t.key}`.includes(` ${w}`)) ? 3 : 4;
    if (tier < 4 && tiers[tier].length < limit) tiers[tier].push(t.i);
  }
  return tiers.flat().slice(0, limit).map(place);
}

const IN_REACH = Math.cos(40 / R);
const townRadius = (pop) => Math.min(30, 2 + Math.sqrt(pop) / 60); // km that still count as being in the town

export function whatIsAt(lat, lon) {
  lon = ((lon + 540) % 360) - 180;
  // ponytail: a plain scan of all towns takes well under a millisecond; add grid buckets if the list grows tenfold.
  const [x, y, z] = unit(lat, lon), { xyz } = towns;
  let best = -2, first = 0;
  const around = [];
  for (let i = 0, k = 0; i < towns.n; i++, k += 3) {
    const dot = x * xyz[k] + y * xyz[k + 1] + z * xyz[k + 2];
    if (dot > best) { best = dot; first = i; }
    if (dot > IN_REACH) around.push(i);
  }
  const km = (i) => {
    const a = Math.sin((towns.lat[i] - lat) * RAD / 2) ** 2 + Math.cos(lat * RAD) * Math.cos(towns.lat[i] * RAD) * Math.sin((towns.lon[i] - lon) * RAD / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  };
  const biggest = (list) => list.reduce((a, b) => (a === undefined || towns.pop[b] > towns.pop[a] ? b : a), undefined);

  const cell = land[Math.min(1799, Math.floor((90 - lat) * 10)) * 3600 + Math.floor((lon + 180) * 10) % 3600];
  const cc = towns.codes[cell - 1]; // undefined at sea
  const shelf = cc ? undefined : lookUp(ICE_SHELVES, lon, lat) ?? (lat < -78.6 ? 'Antarctica' : undefined);
  const mine = cc ? around.filter((i) => sameFlag(code(i), cc)) : [];

  // The town you are in: one right here, else the biggest one whose edge reaches this far. At sea only a waterfront counts.
  const inTown = km(first) < (cc ? 1 : 4) ? first : biggest(mine.filter((i) => km(i) < townRadius(towns.pop[i])));
  const cityNearby = biggest(mine.filter((i) => towns.pop[i] >= 15000));
  const near = inTown ?? cityNearby ?? (cc && km(first) < 100 && sameFlag(code(first), cc) ? first : undefined);
  const town = near ?? first;

  const iceSheet = cc === 'AQ' || shelf || (cc === 'GL' && lookUp(GREENLAND_ICE, lon, lat)) || (!cc && (lat > 82 || (lat > 80 && lon > -130 && lon < -10)));
  const kind = cc !== 'AQ' && (towns.pop[inTown] >= 1000 || cityNearby !== undefined) ? 'city'
    : iceSheet ? 'ice' : cc || inTown !== undefined ? 'land' : 'sea';
  const biome = kind !== 'land' ? kind : lat > 76 ? 'ice' : cc === 'GL' || cc === 'SJ' ? 'mountain' : lookUp(BIOMES, lon, lat) ?? 'grass';

  const what = { kind, biome, title: '', subtitle: '', nearest: { ...place(town), km: km(town) }, tz: '' };
  const pole = lat < -89.5 ? ['South Pole', 'Antarctica'] : lat > 89.5 ? ['North Pole', 'Arctic Ocean'] : undefined;
  if (pole) [what.title, what.region] = pole;
  else if (near !== undefined) {
    what.title = inTown !== undefined ? what.nearest.name : `Near ${what.nearest.name}`;
    what.region = [what.nearest.state, what.nearest.country].filter((s) => s && s !== what.title).join(', '); // empty for Singapore
  } else if (cc) what.title = sameFlag(code(first), cc) ? what.nearest.country : countryName(cc);
  else what.title = shelf ?? lookUp(SEAS, lon, lat) ?? ocean(lat, lon);
  what.subtitle = subtitle(what);

  const townTime = inTown !== undefined && !cc;
  what.tz = cc || shelf || townTime ? (townTime ? what.nearest.tz : tzlookup(lat, lon)) : nautical(lon);
  if (near !== undefined && what.tz.startsWith('Etc/')) what.tz = what.nearest.tz;
  return what;
}

// region (extra, set only when no distance is needed) holds the ready line; otherwise say how far the nearest town is.
export function subtitle({ title, region, nearest }, units = 'metric') {
  if (region !== undefined) return region;
  const n = units === 'imperial' ? nearest.km / 1.609344 : nearest.km;
  const far = Math.max(1, n >= 100 ? Math.round(n / 10) * 10 : Math.round(n));
  const unitName = units === 'imperial' ? (far === 1 ? 'mile' : 'miles') : 'km';
  const word = nearest.pop < 500 || nearest.name.endsWith('Station') ? 'settlement' : 'town';
  const where = [nearest.name, nearest.state ?? nearest.country].filter((s) => s !== title).join(', ');
  return `${far.toLocaleString('en-US')} ${unitName} from the nearest ${word}, ${where}`;
}

export function localTime(tz, lon, date = new Date()) {
  const options = { year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'long', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' };
  let format;
  try { format = new Intl.DateTimeFormat('en-US', { ...options, timeZone: tz || nautical(lon) }); }
  catch { format = new Intl.DateTimeFormat('en-US', { ...options, timeZone: nautical(lon) }); } // a zone newer than this browser
  const p = Object.fromEntries(format.formatToParts(date).map((x) => [x.type, x.value]));
  const h = Number(p.hour), days = (Date.UTC(p.year, p.month - 1, p.day) - Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())) / 864e5;
  return { clock: `${h % 12 || 12}:${p.minute} ${h < 12 ? 'AM' : 'PM'}`, day: p.weekday, hour: h + Number(p.minute) / 60,
    note: days > 0 ? 'tomorrow' : days < 0 ? 'yesterday' : '' };
}
