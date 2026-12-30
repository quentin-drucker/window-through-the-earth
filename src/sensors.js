import { MathUtils, Quaternion, Vector3 } from 'three'
import { declination, orientationToQuaternion, quaternionToAim } from './earth.js'

const UP = new Vector3(0, 1, 0)
const COMPASS_WAIT = 1000 // ms before settling for readings without north
const SENSOR_WAIT = 2000
const { degToRad, radToDeg, euclideanModulo } = MathUtils

let current = null
let magneticToTrue = 0

export function setLocation({ lat, lon }) {
  magneticToTrue = declination(lat, lon, new Date())
}

export const sensorsLikely = () =>
  'DeviceOrientationEvent' in globalThis && !!globalThis.matchMedia?.('(pointer: coarse)').matches

export function stopSensors() {
  current?.stop?.()
  current = null
}

// Must be called straight from a tap: iOS only shows its permission prompt then, so nothing may be awaited before it.
export async function startSensors(onAim, onStatus) {
  stopSensors()
  const session = current = {}
  let status
  const report = (next) => { if (next !== status) onStatus?.(status = next) }
  const Orientation = globalThis.DeviceOrientationEvent
  if (!Orientation) {
    report('unsupported')
    return false
  }
  report('waiting')
  if (Orientation.requestPermission) {
    let answer = 'denied'
    try { answer = await Orientation.requestPermission() } catch { /* not from a tap, or blocked */ }
    if (current !== session) return false
    if (answer !== 'granted') {
      report('denied')
      return false
    }
  }

  return new Promise((resolve) => {
    let absoluteSeen = false
    let waitedForCompass = false
    let offset = null // compass heading minus the gyro's own heading, iOS only
    let offsetSure = false
    let pose = null
    let time = 0

    const read = (e) => {
      const { alpha, beta, gamma } = e
      if (alpha == null || beta == null || gamma == null) return
      const dt = Math.max(0, e.timeStamp - time) / 1000
      let north = e.type === 'deviceorientationabsolute' || e.absolute === true
      if (north) absoluteSeen = true
      else if (absoluteSeen) return

      const compass = e.webkitCompassHeading
      if (Number.isFinite(compass) && !(e.webkitCompassAccuracy < 0)) {
        const error = euclideanModulo(compass + alpha - (offset ?? 0) + 180, 360) - 180
        // The compass follows the phone's top edge, so it means little when that edge points up, down or backward.
        const sure = Math.cos(degToRad(beta)) > 0.5
        if (offset === null || (sure && !offsetSure)) offset = (offset ?? 0) + error
        else if (sure) offset += error * (1 - Math.exp(-dt / 2))
        offsetSure ||= sure
      }
      north ||= offset !== null
      if (!north && !waitedForCompass) return

      time = e.timeStamp
      const angle = globalThis.screen?.orientation?.angle ?? globalThis.orientation ?? 0
      const target = orientationToQuaternion(alpha, beta, gamma, angle)
        .premultiply(new Quaternion().setFromAxisAngle(UP, -degToRad((offset ?? 0) + magneticToTrue)))
      // The further behind, the faster it catches up: calm in a still hand, no lag in a turning one.
      if (pose) pose.slerp(target, 1 - Math.exp(-dt * (1 + radToDeg(pose.angleTo(target))) / 0.1))
      else pose = target

      clearTimeout(silence)
      report(north ? 'ok' : 'no-compass')
      onAim(quaternionToAim(pose))
      resolve(true)
    }

    const compassTimer = setTimeout(() => { waitedForCompass = true }, COMPASS_WAIT)
    const silence = setTimeout(() => {
      stopSensors()
      report('unsupported')
    }, SENSOR_WAIT)
    session.stop = () => {
      clearTimeout(compassTimer)
      clearTimeout(silence)
      removeEventListener('deviceorientationabsolute', read)
      removeEventListener('deviceorientation', read)
      resolve(false)
    }
    addEventListener('deviceorientationabsolute', read)
    addEventListener('deviceorientation', read)
  })
}

export const locate = () => new Promise((resolve) => {
  const fail = () => resolve(null)
  if (!globalThis.navigator?.geolocation) return fail()
  setTimeout(fail, 30000) // some browsers never answer when the prompt is ignored
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude }),
    fail,
    { timeout: 10000, maximumAge: 600000 },
  )
})
