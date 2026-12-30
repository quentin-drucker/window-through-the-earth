import { Euler, MathUtils, Quaternion, Vector3 } from 'three'
import geomagnetism from 'geomagnetism'

export const R = 6371

const { degToRad: rad, radToDeg: deg, euclideanModulo: mod, clamp } = MathUtils
const { sin, cos, asin, atan2, hypot, sqrt } = Math
const wrapLon = (d) => mod(d + 180, 360) - 180

export function exitPoint({ lat, lon }, heading, dip) {
  if (!(dip > 0.5)) return null
  const half = rad(dip)
  const c = 2 * half
  const p = rad(lat)
  const h = rad(heading)
  // This form of the longitude term, unlike the usual one, stays exact when starting at a pole.
  const x = cos(p) * cos(c) - sin(p) * sin(c) * cos(h)
  const y = sin(h) * sin(c)
  const z = sin(p) * cos(c) + cos(p) * sin(c) * cos(h)
  return {
    lat: deg(atan2(z, hypot(x, y))),
    lon: wrapLon(lon + deg(atan2(y, x))),
    chordKm: 2 * R * sin(half),
    surfaceKm: R * c,
    deepestKm: R * (1 - cos(half)),
  }
}

export function aimAt(from, to) {
  const p1 = rad(from.lat)
  const p2 = rad(to.lat)
  const dl = rad(to.lon - from.lon)
  const east = sin(dl) * cos(p2)
  const north = cos(p1) * sin(p2) - sin(p1) * cos(p2) * cos(dl)
  const down = sin(p1) * sin(p2) + cos(p1) * cos(p2) * cos(dl)
  const side = hypot(east, north)
  return {
    // At the same point or the antipode every heading is right, so pick a steady one.
    heading: side < 1e-9 ? 0 : mod(deg(atan2(east, north)), 360),
    dip: deg(atan2(side, down)) / 2,
  }
}

const LAYERS = [
  { id: 'crust', name: 'Crust', top: 0, tempC: 400 },
  { id: 'upper-mantle', name: 'Upper mantle', top: 24.4, tempC: 1400 },
  { id: 'lower-mantle', name: 'Lower mantle', top: 670, tempC: 2700 },
  { id: 'outer-core', name: 'Outer core', top: 2891, tempC: 4500 },
  { id: 'inner-core', name: 'Inner core', top: 5150, tempC: 5400 },
]

export function layersAlong(dip) {
  if (!(dip > 0)) return []
  const half = R * sin(rad(dip))
  const nearest = R * cos(rad(dip))
  const shells = LAYERS.filter((l) => R - l.top > nearest).map(({ top, ...l }) => {
    const h = top ? sqrt((R - top) ** 2 - nearest ** 2) : half
    return { ...l, in: half - h, out: half + h }
  })
  const piece = ({ id, name, tempC }, startKm, endKm) => ({ id, name, startKm, endKm, tempC })
  const last = shells.length - 1
  return [
    ...shells.slice(0, last).map((s, i) => piece(s, s.in, shells[i + 1].in)),
    piece(shells[last], shells[last].in, shells[last].out),
    ...shells.slice(0, last).map((s, i) => piece(s, shells[i + 1].out, s.out)).reverse(),
  ]
}

// Astronomical Almanac low-precision formula; altitude is geometric (no refraction).
export function sun(lat, lon, date) {
  const n = date.getTime() / 86400000 - 10957.5
  const g = rad(357.528 + 0.9856003 * n)
  const l = rad(280.46 + 0.9856474 * n + 1.915 * sin(g) + 0.02 * sin(2 * g))
  const tilt = rad(23.439 - 4e-7 * n)
  const ra = atan2(cos(tilt) * sin(l), cos(l))
  const dec = asin(sin(tilt) * sin(l))
  const hour = rad(mod(280.46062 + 360.98564737 * n + lon, 360)) - ra
  const p = rad(lat)
  return {
    altitude: deg(asin(clamp(sin(p) * sin(dec) + cos(p) * cos(dec) * cos(hour), -1, 1))),
    azimuth: mod(deg(atan2(-cos(dec) * sin(hour), cos(p) * sin(dec) - sin(p) * cos(dec) * cos(hour))), 360),
  }
}

export const declination = (lat, lon, date) =>
  geomagnetism.model(date, { allowOutOfBoundsModel: true }).point([lat, lon]).decl

// POSE CONVENTION. World: +Y up, -Z north, +X east. A three.js camera takes
//   camera.quaternion.copy(aimToQuaternion({ heading, dip, roll }))
// which equals camera.rotation.set(-dip, -heading, -roll, 'YXZ') in radians; positive roll = phone turned clockwise
// as its user sees it. Through straight down, heading and roll each jump by up to 180 degrees while the pose they
// make together stays smooth, so always apply both, and slerp quaternions; never ease the three angles separately.
export const aimToQuaternion = ({ heading, dip, roll = 0 }, target = new Quaternion()) =>
  target.setFromEuler(new Euler(-rad(dip), -rad(heading), -rad(roll), 'YXZ'))

export function quaternionToAim(q) {
  const look = new Vector3(0, 0, -1).applyQuaternion(q)
  const up = new Vector3(0, 1, 0).applyQuaternion(q)
  const flat = hypot(look.x, look.z)
  const dip = deg(atan2(-look.y, flat))
  // Exactly vertical: the ray has no heading, so the top of the screen gives it (reversed when facing the sky).
  if (flat < 1e-6) {
    const s = Math.sign(-look.y)
    return { heading: mod(deg(atan2(s * up.x, -s * up.z)), 360), dip, roll: 0 }
  }
  const right = new Vector3(1, 0, 0).applyQuaternion(q)
  return { heading: mod(deg(atan2(look.x, -look.z)), 360), dip, roll: deg(atan2(-right.y, up.y)) }
}

const TO_WORLD = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2)

// Pose of the rear camera, with "up" being the top of the screen as currently rotated.
export function orientationToQuaternion(alpha, beta, gamma, screenAngle = 0) {
  return TO_WORLD.clone()
    .multiply(new Quaternion().setFromEuler(new Euler(rad(beta), rad(gamma), rad(alpha), 'ZXY')))
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -rad(screenAngle)))
}

export const orientationToAim = (alpha, beta, gamma, screenAngle) =>
  quaternionToAim(orientationToQuaternion(alpha, beta, gamma, screenAngle))
