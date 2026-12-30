import test, { beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { startSensors, stopSensors, setLocation, locate, sensorsLikely } from '../src/sensors.js'

let target, now, aims, statuses

beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout'] })
  target = new Map()
  now = 0
  aims = []
  statuses = []
  globalThis.addEventListener = (type, fn) => target.set(type, fn)
  globalThis.removeEventListener = (type) => target.delete(type)
  globalThis.DeviceOrientationEvent = class {}
})
afterEach(() => {
  stopSensors()
  mock.timers.reset()
})

const start = () => startSensors((a) => aims.push(a), (s) => statuses.push(s))
const send = (data, type = 'deviceorientation') => {
  now += 16
  target.get(type)?.({ type, timeStamp: now, beta: 0, gamma: 0, ...data })
}
const settle = () => new Promise((r) => setImmediate(r))
const turn = (a, b) => Math.abs(((a - b + 540) % 360 + 360) % 360 - 180)
const facing = (heading, tol = 0.5) =>
  assert.ok(turn(aims.at(-1).heading, heading) <= tol, `heading ${aims.at(-1).heading}, wanted ${heading}`)

test('imports without a browser and reports missing support', async () => {
  delete globalThis.DeviceOrientationEvent
  assert.equal(sensorsLikely(), false)
  assert.equal(await start(), false)
  assert.deepEqual(statuses, ['unsupported'])
})

test('iOS asks synchronously, and a refusal is reported', async () => {
  let asked = false
  DeviceOrientationEvent.requestPermission = () => { asked = true; return Promise.resolve('denied') }
  const result = start()
  assert.equal(asked, true)
  assert.equal(await result, false)
  assert.deepEqual(statuses, ['waiting', 'denied'])
  DeviceOrientationEvent.requestPermission = () => Promise.reject(new Error('needs a gesture'))
  assert.equal(await start(), false)
  assert.equal(statuses.at(-1), 'denied')
})

test('stopping while iOS is asking leaves nothing running', async () => {
  let answer
  DeviceOrientationEvent.requestPermission = () => new Promise((r) => { answer = r })
  const result = start()
  stopSensors()
  answer('granted')
  assert.equal(await result, false)
  assert.equal(target.size, 0)
})

test('no events, or only empty ones, means unsupported after 2 s', async () => {
  const result = start()
  send({ alpha: null, beta: null, gamma: null })
  mock.timers.tick(1999)
  assert.deepEqual(statuses, ['waiting'])
  mock.timers.tick(1)
  assert.equal(await result, false)
  assert.deepEqual(statuses, ['waiting', 'unsupported'])
  assert.equal(target.size, 0)
})

test('Android prefers absolute events', async () => {
  const result = start()
  send({ alpha: 200, beta: 45 })
  assert.equal(aims.length, 0)
  send({ alpha: 270, beta: 45, absolute: true }, 'deviceorientationabsolute')
  assert.equal(await result, true)
  send({ alpha: 200, beta: 45 })
  assert.equal(aims.length, 1)
  facing(90)
  assert.ok(Math.abs(aims[0].dip - 45) < 1e-6)
  assert.deepEqual(statuses, ['waiting', 'ok'])
})

test('without a compass it still works after a second', async () => {
  const result = start()
  send({ alpha: 30, beta: 45 })
  mock.timers.tick(1000)
  send({ alpha: 30, beta: 45 })
  assert.equal(await result, true)
  mock.timers.tick(5000)
  assert.deepEqual(statuses, ['waiting', 'no-compass'])
  facing(330)
})

test('iOS compass fixes the yaw, and bad poses cannot spoil it', async () => {
  DeviceOrientationEvent.requestPermission = () => Promise.resolve('granted')
  start()
  await settle()
  send({ alpha: 10, beta: 30, webkitCompassHeading: 0, webkitCompassAccuracy: -1 })
  assert.equal(aims.length, 0)
  send({ alpha: 10, beta: 30, webkitCompassHeading: 100, webkitCompassAccuracy: 10 })
  facing(100)
  // Gyro turns 20 degrees clockwise while upright, where the compass is lying.
  for (let i = 0; i < 120; i++) send({ alpha: 350, beta: 85, webkitCompassHeading: 300, webkitCompassAccuracy: 10 })
  facing(120)
  // Back in a good pose, a 10 degree disagreement is taken in slowly: hardly at first, fully in the end.
  for (let i = 0; i < 6; i++) send({ alpha: 350, beta: 30, webkitCompassHeading: 130, webkitCompassAccuracy: 10 })
  facing(120, 1)
  for (let i = 0; i < 900; i++) send({ alpha: 350, beta: 30, webkitCompassHeading: 130, webkitCompassAccuracy: 10 })
  facing(130)
  assert.deepEqual(statuses, ['waiting', 'ok'])
})

test('a rough first compass fix is replaced by the first good one', async () => {
  start()
  send({ alpha: 0, beta: 88, webkitCompassHeading: 200, webkitCompassAccuracy: 10 })
  for (let i = 0; i < 30; i++) send({ alpha: 0, beta: 20, webkitCompassHeading: 40, webkitCompassAccuracy: 10 })
  facing(40, 1)
})

test('smoothing crosses north the short way, keeps up, and calms jitter', () => {
  start()
  const absolute = (alpha) => send({ alpha, beta: 45 }, 'deviceorientationabsolute')
  // 90 degrees per second through north.
  for (let h = 320; h < 400; h += 1.44) {
    absolute((720 - h) % 360)
    assert.ok(turn(aims.at(-1).heading, h) < 4, `lags at ${h}: ${aims.at(-1).heading}`)
  }
  for (let i = 0; i < 100; i++) absolute(90)
  const spread = []
  for (let i = 0; i < 100; i++) { absolute(90 + (i % 2 ? 0.5 : -0.5)); spread.push(aims.at(-1).heading) }
  assert.ok(Math.max(...spread) - Math.min(...spread) < 0.4)
})

test('declination turns magnetic into true north', () => {
  setLocation({ lat: 40.7, lon: -74 })
  start()
  send({ alpha: 0, beta: 45 }, 'deviceorientationabsolute')
  facing(347.5, 1) // New York: compass north is about 12.5 degrees west of true north
  setLocation({ lat: 0, lon: 0 })
})

test('landscape uses the screen angle', () => {
  globalThis.screen = { orientation: { angle: 90 } }
  start()
  send({ alpha: 0, beta: 0, gamma: -45 }, 'deviceorientationabsolute')
  assert.ok(Math.abs(aims[0].roll) < 1e-4 && Math.abs(aims[0].dip - 45) < 1e-4)
  delete globalThis.screen
})

test('locate returns coordinates, or null on failure', async () => {
  const geolocation = (getCurrentPosition) =>
    Object.defineProperty(globalThis, 'navigator', { value: { geolocation: getCurrentPosition && { getCurrentPosition } }, configurable: true })
  geolocation((ok) => ok({ coords: { latitude: 1, longitude: 2 } }))
  assert.deepEqual(await locate(), { lat: 1, lon: 2 })
  geolocation((ok, fail) => fail(new Error('refused')))
  assert.equal(await locate(), null)
  geolocation(() => {})
  const ignored = locate()
  mock.timers.tick(30000)
  assert.equal(await ignored, null)
  geolocation(null)
  assert.equal(await locate(), null)
})
