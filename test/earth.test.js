import test from 'node:test'
import assert from 'node:assert/strict'
import {
  R, exitPoint, aimAt, layersAlong, sun, declination,
  orientationToAim, orientationToQuaternion, aimToQuaternion,
} from '../src/earth.js'

const near = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} got ${a}, wanted ${b} within ${tol}`)
const turn = (a, b) => Math.abs(((a - b + 540) % 360 + 360) % 360 - 180)
const nearAngle = (a, b, tol, msg = '') => assert.ok(turn(a, b) <= tol, `${msg} got ${a}, wanted ${b} within ${tol}`)
const unit = ({ lat, lon }) => {
  const [p, l] = [lat, lon].map((d) => d * Math.PI / 180)
  return [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)]
}
const kmApart = (a, b) => R * Math.hypot(...unit(a).map((v, i) => v - unit(b)[i]))

test('straight down gives the antipode', () => {
  for (const [from, to] of [
    [{ lat: 40.4168, lon: -3.7038 }, { lat: -40.4168, lon: 176.2962 }], // Madrid -> near Weber, New Zealand
    [{ lat: 0, lon: 0 }, { lat: 0, lon: 180 }],
    [{ lat: -36.85, lon: 174.76 }, { lat: 36.85, lon: -5.24 }],
    [{ lat: 90, lon: 0 }, { lat: -90, lon: 0 }],
  ]) for (const heading of [0, 77, 180, 301]) {
    const exit = exitPoint(from, heading, 90)
    assert.ok(kmApart(exit, to) < 0.001)
    near(exit.chordKm, 2 * R, 1e-6)
    near(exit.deepestKm, R, 1e-6)
    near(exit.surfaceKm, Math.PI * R, 1e-6)
  }
})

test('known directions, poles and the dateline', () => {
  const quarter = exitPoint({ lat: 0, lon: 0 }, 90, 45)
  assert.ok(kmApart(quarter, { lat: 0, lon: 90 }) < 0.001)
  near(quarter.chordKm, R * Math.SQRT2, 1e-6)
  near(quarter.deepestKm, R * (1 - Math.SQRT1_2), 1e-6)
  assert.ok(kmApart(exitPoint({ lat: 0, lon: 170 }, 90, 10), { lat: 0, lon: -170 }) < 0.001)
  assert.ok(kmApart(exitPoint({ lat: 50, lon: 10 }, 0, 20), { lat: 90, lon: 0 }) < 0.001)
  // At the north pole heading is measured from the given meridian: 180 runs down it, 90 down the one 90 degrees east.
  assert.ok(kmApart(exitPoint({ lat: 90, lon: 20 }, 180, 15), { lat: 60, lon: 20 }) < 0.001)
  assert.ok(kmApart(exitPoint({ lat: 90, lon: 20 }, 90, 15), { lat: 60, lon: 110 }) < 0.001)
  for (const dip of [0.5, 0, -40, NaN]) assert.equal(exitPoint({ lat: 1, lon: 2 }, 0, dip), null)
  // New York to London: initial bearing about 51 degrees, 5570 km.
  const nyc = aimAt({ lat: 40.7128, lon: -74.006 }, { lat: 51.5074, lon: -0.1278 })
  near(nyc.heading, 51.2, 0.2)
  near(nyc.dip, 5570 / R * 90 / Math.PI, 0.02)
})

test('heading does not matter near vertical', () => {
  const from = { lat: 40, lon: -75 }
  assert.ok(kmApart(exitPoint(from, 10, 89.99), exitPoint(from, 190, 89.99)) < 5)
  assert.deepEqual(aimAt({ lat: 0, lon: 0 }, { lat: 0, lon: 180 }), { heading: 0, dip: 90 })
})

test('aimAt and exitPoint are inverses', () => {
  let seed = 1
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const place = () => ({ lat: Math.asin(2 * random() - 1) * 180 / Math.PI, lon: random() * 360 - 180 })
  for (let i = 0; i < 5000; i++) {
    const from = place()
    const to = place()
    const aim = aimAt(from, to)
    if (aim.dip <= 0.5) continue
    const exit = exitPoint(from, aim.heading, aim.dip)
    assert.ok(kmApart(exit, to) < 0.001, JSON.stringify({ from, to, aim, exit }))
    assert.ok(exit.lon >= -180 && exit.lon < 180)
    const heading = random() * 360
    const dip = 1 + random() * 88
    const back = aimAt(from, exitPoint(from, heading, dip))
    nearAngle(back.heading, heading, 1e-5)
    near(back.dip, dip, 1e-6)
  }
})

test('layers tile the whole chord symmetrically', () => {
  for (let dip = 0.25; dip <= 90; dip += 0.25) {
    const layers = layersAlong(dip)
    const chord = 2 * R * Math.sin(dip * Math.PI / 180)
    near(layers[0].startKm, 0, 1e-9)
    near(layers.at(-1).endKm, chord, 1e-6)
    layers.forEach((l, i) => {
      const twin = layers.at(-1 - i)
      assert.ok(l.endKm > l.startKm)
      assert.equal(l.id, twin.id)
      near(l.startKm, chord - twin.endKm, 1e-6)
      if (i) assert.equal(l.startKm, layers[i - 1].endKm)
    })
  }
  assert.deepEqual(layersAlong(0), [])
})

test('layers start at the right angles', () => {
  const ids = (dip) => layersAlong(dip).map((l) => l.id)
  const firstDip = (id) => { let d = 0.01; while (!ids(d).includes(id)) d += 0.01; return d }
  near(firstDip('outer-core'), 56.9, 0.1)
  near(firstDip('inner-core'), Math.acos(1221 / 6371) * 180 / Math.PI, 0.02)
  near(firstDip('lower-mantle'), Math.acos(5701 / 6371) * 180 / Math.PI, 0.02)
  near(firstDip('upper-mantle'), Math.acos(6346.6 / 6371) * 180 / Math.PI, 0.02)
  assert.deepEqual(ids(90), ['crust', 'upper-mantle', 'lower-mantle', 'outer-core', 'inner-core',
    'outer-core', 'lower-mantle', 'upper-mantle', 'crust'])
  const starts = layersAlong(90).slice(0, 5).map((l) => l.startKm)
  ;[0, 24.4, 670, 2891, 5150].forEach((km, i) => near(starts[i], km, 1e-6))
})

test('sun at solstices, equinox and known sunrise', () => {
  const at = (lat, lon, iso) => sun(lat, lon, new Date(iso))
  near(at(23.44, 0, '2026-06-21T12:02:00Z').altitude, 90, 0.5) // overhead on the Tropic of Cancer
  near(at(51.48, 0, '2026-06-21T12:02:00Z').altitude, 61.96, 0.3)
  nearAngle(at(51.48, 0, '2026-06-21T12:02:00Z').azimuth, 180, 0.5)
  near(at(51.48, 0, '2026-12-21T11:58:00Z').altitude, 15.08, 0.3)
  near(at(90, 0, '2026-06-21T00:00:00Z').altitude, 23.44, 0.1)
  near(at(-90, 0, '2026-06-21T00:00:00Z').altitude, -23.44, 0.1)
  near(at(0, 0, '2026-03-20T12:07:30Z').altitude, 90, 0.5)
  near(at(90, 0, '2026-03-20T14:46:00Z').altitude, 0, 0.1) // moment of the equinox
  const morning = at(0, 0, '2026-03-20T09:07:30Z')
  near(morning.altitude, 45, 0.5)
  nearAngle(morning.azimuth, 90, 0.5)
  nearAngle(at(0, 0, '2026-03-20T15:07:30Z').azimuth, 270, 0.5)
  // Sydney is lit from the north at its summer noon (about 02:00 UTC).
  nearAngle(at(-33.87, 151.21, '2026-12-21T01:53:00Z').azimuth, 0, 2)
  near(at(-33.87, 151.21, '2026-12-21T01:53:00Z').altitude, 79.6, 0.3)
})

test('declination has the right sign and size, also after the model expires', () => {
  const day = new Date('2026-12-29')
  near(declination(40.7, -74, day), -12.5, 0.5)
  near(declination(47.6, -122.3, day), 15, 1)
  assert.ok(Number.isFinite(declination(40.7, -74, new Date('2031-01-01'))))
  assert.ok(Number.isFinite(declination(90, 0, day)))
})

const checkAim = (args, { heading, dip, roll }) => {
  const aim = orientationToAim(...args)
  const label = JSON.stringify({ args, aim })
  nearAngle(aim.heading, heading, 1e-4, label)
  near(aim.dip, dip, 1e-4, label)
  nearAngle(aim.roll, roll, 1e-4, label)
}

test('phone flat on a table looks straight down, top of the phone giving the heading', () => {
  checkAim([0, 0, 0, 0], { heading: 0, dip: 90, roll: 0 })
  checkAim([270, 0, 0, 0], { heading: 90, dip: 90, roll: 0 })
  assert.equal(Math.round(orientationToAim(0, 180, 0, 0).dip), -90)
})

test('phone upright looks at the horizon', () => {
  for (const [alpha, heading] of [[0, 0], [270, 90], [180, 180], [90, 270]]) {
    checkAim([alpha, 90, 0, 0], { heading, dip: 0, roll: 0 })
    checkAim([alpha, 45, 0, 0], { heading, dip: 45, roll: 0 })
    checkAim([alpha, 120, 0, 0], { heading, dip: -30, roll: 0 })
  }
  // Tipped past flat, top edge down: looking back behind the user, upside down.
  checkAim([0, -30, 0, 0], { heading: 180, dip: 60, roll: 180 })
})

test('screen rotation', () => {
  // Flat phone, landscape: same ray, but the top of the picture is now the phone's right (east) side.
  checkAim([0, 0, 0, 90], { heading: 90, dip: 90, roll: 0 })
  checkAim([0, 0, 0, 270], { heading: 270, dip: 90, roll: 0 })
  // Right edge up in landscape: level picture. Without the screen rotating, the same phone reads as rolled.
  checkAim([0, 0, -45, 90], { heading: 90, dip: 45, roll: 0 })
  checkAim([0, 0, -45, 0], { heading: 90, dip: 45, roll: -90 })
  checkAim([0, 0, 45, 270], { heading: 270, dip: 45, roll: 0 })
})

test('aim rebuilds the exact pose, everywhere', () => {
  for (let a = 0; a < 360; a += 30) for (let b = -180; b < 180; b += 15) for (let g = -90; g < 90; g += 15) {
    for (const s of [0, 90, 180, -90]) {
      const angle = aimToQuaternion(orientationToAim(a, b, g, s)).angleTo(orientationToQuaternion(a, b, g, s))
      assert.ok(angle < 1e-5, `${[a, b, g, s]}: off by ${angle}`)
    }
  }
})

test('the picture stays continuous through straight down', () => {
  for (const [alpha, gamma] of [[0, 0], [35, 0], [200, 0.001], [80, 3]]) {
    let previous
    let last
    for (let beta = 20; beta >= -20; beta -= 0.1) {
      const aim = orientationToAim(alpha, beta, gamma, 0)
      const pose = aimToQuaternion(aim)
      const exit = exitPoint({ lat: 40, lon: -75 }, aim.heading, aim.dip)
      if (previous) {
        const step = pose.angleTo(previous) * 180 / Math.PI
        near(step, 0.1, 0.001, `picture jumped at beta ${beta}:`)
        assert.ok(kmApart(exit, last) < 25, `exit jumped at beta ${beta}`)
      }
      previous = pose
      last = exit
    }
  }
})
