import test from 'node:test';
import assert from 'node:assert/strict';
import { label, weatherAt } from '../src/weather.js';

const CLEAR = { temperature_2m: 24.2, weather_code: 0, cloud_cover: 20, precipitation: 0, rain: 0, snowfall: 0, wind_speed_10m: 13, is_day: 1 };
const reply = (current) => async () => new Response(JSON.stringify({ current }));

test('reads the reply, sends only rounded coordinates, and caches', async (t) => {
  const { mock } = t.mock.method(globalThis, 'fetch', reply(CLEAR));
  const weather = await weatherAt(-31.9523, 115.8613);
  assert.deepEqual(weather, { tempC: 24.2, cloud: 0.2, wind: 13, fog: false, rain: 0, snow: 0, code: 0, isDay: true, label: 'Sunny' });
  assert.equal(await weatherAt(-32.04, 116.1), weather);
  assert.equal(mock.callCount(), 1);
  assert.match(mock.calls[0].arguments[0], /latitude=-32&longitude=116&/);
  t.mock.method(Date, 'now', () => performance.timeOrigin + performance.now() + 16 * 60e3);
  await weatherAt(-31.9523, 115.8613);
  assert.equal(mock.callCount(), 2);
});

test('rain, snow and fog', async (t) => {
  t.mock.method(globalThis, 'fetch', reply({ ...CLEAR, weather_code: 63, precipitation: 1, rain: 1 }));
  let w = await weatherAt(1, 1);
  assert.deepEqual([w.rain, w.snow, w.label], [0.5, 0, 'Rain']);
  t.mock.method(globalThis, 'fetch', reply({ ...CLEAR, weather_code: 73, precipitation: 0.5, snowfall: 0.35 }));
  w = await weatherAt(2, 2);
  assert.deepEqual([w.rain, w.snow, w.label], [0, 0.35, 'Snow']);
  t.mock.method(globalThis, 'fetch', reply({ ...CLEAR, weather_code: 45 }));
  assert.equal((await weatherAt(3, 3)).fog, true);
});

test('labels fit the night', () => {
  assert.equal(label({ code: 0 }, true), 'Sunny');
  assert.equal(label({ code: 0 }, false), 'Clear');
  assert.equal(label({ code: 1 }, false), 'Mostly clear');
});

test('any failure gives null and is not cached', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('offline'); });
  assert.equal(await weatherAt(10, 10), null);
  t.mock.method(globalThis, 'fetch', async () => new Response('busy', { status: 429 }));
  assert.equal(await weatherAt(10, 10), null);
  t.mock.method(globalThis, 'fetch', async () => new Response('{}'));
  assert.equal(await weatherAt(10, 10), null);
  t.mock.method(globalThis, 'fetch', reply(CLEAR));
  assert.equal((await weatherAt(10, 10)).tempC, 24.2);
});

const hang = (url, { signal }) => new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason)));

test('stops on abort and after the time limit', async (t) => {
  t.mock.method(globalThis, 'fetch', hang);
  const caller = new AbortController();
  const aborted = weatherAt(20, 20, caller.signal);
  caller.abort();
  assert.equal(await aborted, null);
  assert.equal(await weatherAt(20, 20, caller.signal), null);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const slow = weatherAt(20, 20);
  t.mock.timers.tick(8000);
  assert.equal(await slow, null);
});
