import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadPlaces, localTime, search, subtitle, whatIsAt } from '../src/places.js';

const progress = [];
before(() => loadPlaces((f) => progress.push(f), (name) => readFile(new URL('../public/data/' + name, import.meta.url))));

test('loading reports progress up to 1', () => assert.equal(progress.at(-1), 1));

test('names seas and oceans correctly', () => {
  for (const [lat, lon, name] of [
    [42, 51, 'Caspian Sea'], [46, 36.8, 'Sea of Azov'], [43, 34, 'Black Sea'], [40.7, 28.2, 'Sea of Marmara'], [38.6, 25, 'Aegean Sea'],
    [43, 15, 'Adriatic Sea'], [34, 25, 'Mediterranean Sea'], [38, 4, 'Mediterranean Sea'], [20, 38.5, 'Red Sea'], [12, 47, 'Gulf of Aden'],
    [27, 51, 'Persian Gulf'], [24.5, 58.7, 'Gulf of Oman'], [16, 64, 'Arabian Sea'], [14, 88, 'Bay of Bengal'], [10, 96, 'Andaman Sea'],
    [-19, 41, 'Mozambique Channel'], [10, 101, 'Gulf of Thailand'], [13, 114, 'South China Sea'], [-5, 111, 'Java Sea'], [-5.5, 127, 'Banda Sea'],
    [3.5, 122, 'Celebes Sea'], [8.5, 120, 'Sulu Sea'], [-10, 135, 'Arafura Sea'], [-14, 139, 'Gulf of Carpentaria'], [-40, 160, 'Tasman Sea'],
    [-18, 155, 'Coral Sea'], [18, 130, 'Philippine Sea'], [29, 125, 'East China Sea'], [35.5, 123.5, 'Yellow Sea'], [40, 135, 'Sea of Japan'],
    [53, 150, 'Sea of Okhotsk'], [58, -178, 'Bering Sea'], [58, 178, 'Bering Sea'], [58, -146, 'Gulf of Alaska'], [70, -170, 'Chukchi Sea'],
    [72, -140, 'Beaufort Sea'], [74, 40, 'Barents Sea'], [75, 75, 'Kara Sea'], [67, 3, 'Norwegian Sea'], [75, -5, 'Greenland Sea'],
    [57, 19.7, 'Baltic Sea'], [62.5, 19.5, 'Gulf of Bothnia'], [57, 11.6, 'Kattegat'], [56, 3, 'North Sea'], [50, -2, 'English Channel'],
    [53.7, -5, 'Irish Sea'], [45.5, -4, 'Bay of Biscay'], [73, -65, 'Baffin Bay'], [58, -53, 'Labrador Sea'], [59, -86, 'Hudson Bay'],
    [48.3, -62, 'Gulf of St. Lawrence'], [25, -90, 'Gulf of Mexico'], [15, -72, 'Caribbean Sea'], [10, -80.5, 'Caribbean Sea'], [28, -112, 'Gulf of California'],
    [2, 3, 'Gulf of Guinea'], [-72, -45, 'Weddell Sea'], [-76.5, -170, 'Ross Sea'], [-75, 175, 'Ross Sea'],
    [35, -40, 'Atlantic Ocean'], [-30, -20, 'Atlantic Ocean'], [30, -75, 'Atlantic Ocean'], [-45, -60, 'Atlantic Ocean'], [-35, 15, 'Atlantic Ocean'],
    [-29, 72, 'Indian Ocean'], [-35, 25, 'Indian Ocean'], [-20, 110, 'Indian Ocean'], [-9.5, 112, 'Indian Ocean'], [-45, 130, 'Indian Ocean'], [2, 90, 'Indian Ocean'],
    [0, -150, 'Pacific Ocean'], [7, -79.5, 'Pacific Ocean'], [-20, -75, 'Pacific Ocean'], [-50, -80, 'Pacific Ocean'], [-45, 175, 'Pacific Ocean'], [40, 150, 'Pacific Ocean'],
    [45, -130, 'Pacific Ocean'], [15, -100, 'Pacific Ocean'], [-63, 90, 'Southern Ocean'], [-65, -100, 'Southern Ocean'], [79, 170, 'Arctic Ocean'],
  ]) {
    const what = whatIsAt(lat, lon);
    assert.equal(what.title, name, `${lat},${lon}`);
    assert.equal(what.kind, 'sea', `${lat},${lon}`);
  }
});

test('knows land, small islands, ice, the poles and the date line', () => {
  for (const [lat, lon, kind, title, region] of [
    [-31.95, 115.86, 'city', 'Perth', 'Australia'], [51.507, -0.127, 'city', 'London', 'United Kingdom'], [45.52, -122.67, 'city', 'Portland', 'Oregon, United States'],
    [-19.68, 63.42, 'city', 'Port-Mathurin', 'Mauritius'], [-37.1, -12.28, 'land', 'Near Edinburgh of the Seven Seas', 'Tristan da Cunha'],
    [-27.12, -109.35, 'land', 'Near Hanga Roa', 'Chile'], [-54.42, 3.36, 'land', 'Bouvet Island'], [-24, 132, 'land', 'Australia'],
    [71.2, -179.5, 'land', 'Russia'], [67.5, -179.9, 'land', 'Russia'], [44.95, 34.1, 'city', 'Simferopol', 'Ukraine'],
    [1.29, 103.85, 'city', 'Singapore', ''], [72, -40, 'ice', 'Greenland'], [-75, 100, 'ice', 'Antarctica'], [-81, -175, 'ice', 'Ross Ice Shelf'],
    [86, 100, 'ice', 'Arctic Ocean'], [-90, 0, 'ice', 'South Pole', 'Antarctica'], [90, 0, 'ice', 'North Pole', 'Arctic Ocean'],
  ]) {
    const what = whatIsAt(lat, lon);
    assert.deepEqual([what.kind, what.title], [kind, title], `${lat},${lon}`);
    if (region !== undefined) assert.equal(what.subtitle, region);
  }
  assert.deepEqual(whatIsAt(-17, 180), whatIsAt(-17, -180));
});

test('picks a landscape', () => {
  for (const [lat, lon, biome] of [[24, 10, 'desert'], [-5, -65, 'forest'], [32, 88, 'mountain'], [48, 70, 'grass'], [65, 100, 'forest'], [-80, 0, 'ice'], [0, -150, 'sea'], [48.86, 2.35, 'city']])
    assert.equal(whatIsAt(lat, lon).biome, biome, `${lat},${lon}`);
});

test('says how far the nearest town is, in both units', () => {
  const what = whatIsAt(-29, 72);
  assert.equal(what.subtitle, '1,350 km from the nearest town, Port-Mathurin, Mauritius');
  assert.equal(subtitle(what, 'imperial'), '840 miles from the nearest town, Port-Mathurin, Mauritius');
  assert.ok(what.nearest.km > 1300 && what.nearest.km < 1400);
  assert.equal(subtitle(whatIsAt(-31.95, 115.86), 'imperial'), 'Australia');
});

test('time zones: towns by name, open sea by longitude', () => {
  assert.equal(whatIsAt(-31.95, 115.86).tz, 'Australia/Perth');
  assert.equal(whatIsAt(0, -150).tz, 'Etc/GMT+10');
  assert.equal(whatIsAt(-29, 72).tz, 'Etc/GMT-5');
});

test('search ignores accents, ranks by match and then size', () => {
  const first = (q) => search(q)[0]?.name;
  for (const [q, name] of [['sao paulo', 'São Paulo'], ['ZURICH', 'Zurich'], ['new york', 'New York City'], ['lond', 'London'], ['Kiev', 'Kyiv'], ['köln', 'Cologne'],
    ['washington', 'Washington, D.C.'], ['nukualofa', 'Nuku‘alofa'], ['lodz', 'Łódź'], ['port mathurin', 'Port-Mathurin'], ['paris, france', 'Paris']]) assert.equal(first(q), name, q);
  assert.deepEqual(Object.keys(search('perth')[0]), ['name', 'country', 'lat', 'lon', 'pop', 'tz']);
  assert.equal(search('portland maine')[0].state, 'Maine');
  assert.equal(search('san', 3).length, 3);
  assert.deepEqual(search('  '), []);
  assert.deepEqual(search('qqqzzz'), []);
});

test('local time reads well and knows tomorrow from yesterday', () => {
  const noon = new Date(2026, 5, 15, 12, 0);
  const utc = new Date(Date.UTC(2026, 0, 6, 0, 5));
  assert.deepEqual((({ clock, day }) => ({ clock, day }))(localTime('Australia/Perth', 116, utc)), { clock: '8:05 AM', day: 'Tuesday' });
  assert.equal(localTime('Etc/GMT', 0, utc).clock, '12:05 AM');
  assert.equal(localTime('Asia/Kolkata', 77, utc).hour, 5 + 35 / 60);
  assert.equal(localTime('No/Such_Zone', 150, utc).clock, '10:05 AM');
  const shift = (h) => `Etc/GMT${h > 0 ? '-' : '+'}${Math.abs(h)}`;
  const here = -noon.getTimezoneOffset() / 60; // whole or not, 12 h either way passes midnight unless the zone is capped
  if (Number.isInteger(here) && here <= 2) assert.equal(localTime(shift(here + 12), 0, noon).note, 'tomorrow');
  if (Number.isInteger(here) && here >= 1) assert.equal(localTime(shift(here - 13), 0, noon).note, 'yesterday');
  const late = new Date(2026, 5, 15, 0, 10);
  if (Number.isInteger(here) && here >= -11 && here !== 1) assert.equal(localTime(shift(here - 1), 0, late).note, 'yesterday');
  if (Number.isInteger(here) && here) assert.equal(localTime(shift(here), 0, noon).note, '');
});

test('whatIsAt stays under 2 ms', () => {
  const start = performance.now();
  for (let i = 0; i < 1000; i++) whatIsAt(Math.random() * 180 - 90, Math.random() * 360 - 180);
  assert.ok((performance.now() - start) / 1000 < 2);
});
