// All sound is made in code: stone, moving air, heat and molten metal in one deep bore, and the weather at its far end.
// Long beds are rendered once, off the main thread, into seamless loops; short contacts are made before the first tap.

const RATE = 24000
const LAYERS = ['crust', 'upper-mantle', 'lower-mantle', 'outer-core', 'inner-core']
const rnd = (lo, hi) => lo + Math.random() * (hi - lo)
const unit = x => Math.min(1, Math.max(0, +x || 0))

// Timeline of fall(seconds), as fractions: the planet's center, and where the traveler comes out.
export const FALL = { center: 0.5, exit: 0.87 }

// ---------- raw material, made in plain JS ----------

function toBuffer(channels, rate = RATE) {
  const buffer = new AudioBuffer({ numberOfChannels: channels.length, length: channels[0].length, sampleRate: rate })
  channels.forEach((data, i) => buffer.copyToChannel(data, i))
  return buffer
}

// Folds the last `fade` seconds over the start, so the loop point lies inside continuous sound.
function seamless(channels, fade, rms) {
  const n = Math.round(fade * RATE), length = channels[0].length - n
  let sum = 0
  const out = channels.map(data => {
    const loop = data.slice(0, length)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI / 2
      loop[i] = data[i] * Math.sin(a) + data[length + i] * Math.cos(a)
    }
    for (const x of loop) sum += x * x
    return loop
  })
  const gain = rms / Math.sqrt(sum / (length * out.length) || 1)
  for (const data of out) for (let i = 0; i < length; i++) data[i] *= gain
  return toBuffer(out)
}

function pinkNoise(seconds) {
  const n = Math.round(seconds * RATE), out = new Float32Array(n)
  let a = 0, b = 0, c = 0
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1
    a = 0.99765 * a + w * 0.099
    b = 0.963 * b + w * 0.2965
    c = 0.57 * c + w * 1.0527
    out[i] = (a + b + c + w * 0.1848) * 0.1
  }
  return out
}

const normal = data => {
  let peak = 1e-6
  for (const x of data) peak = Math.max(peak, Math.abs(x))
  for (let i = 0; i < data.length; i++) data[i] /= peak
  return data
}

// One contact: damped modes [Hz, decay s, level] plus a burst of dulled noise.
function hit(modes, { grit = 0, gritTime = 0.01, dull = 0.3, attack = 0.002, sink = 0 } = {}) {
  const longest = Math.max(gritTime, ...modes.map(m => m[1])), n = Math.round((longest * 4.5 + attack) * RATE), out = new Float32Array(n)
  const parts = modes.map(([f, decay, level]) => ({ w: 2 * Math.PI * f * rnd(0.93, 1.07) / RATE, decay, level: level * rnd(0.6, 1), phase: 0 }))
  let a = 0, b = 0
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    a += (Math.random() * 2 - 1 - a) * dull
    b += (a - b) * dull
    let x = b * grit * Math.exp(-t / gritTime)
    for (const m of parts) {
      m.phase += m.w * (1 + sink * Math.exp(-t / 0.03))
      x += Math.sin(m.phase) * Math.exp(-t / m.decay) * m.level
    }
    out[i] = x * Math.min(1, t / attack) * Math.min(1, (n - i) / 200)
  }
  return normal(out)
}

// Stone dragged on stone: thousands of uneven grain contacts ringing the block, never a steady pitch.
function grind(seconds) {
  const n = Math.round((seconds + 0.08) * RATE), out = new Float32Array(n)
  const block = [170, 290, 460, 720, 1080, 1620].map(f => {
    const r = Math.exp(-1 / (rnd(0.0012, 0.0028) * RATE)), w = 2 * Math.PI * f / RATE
    return { w, r, a: 0, b: r * r, gain: Math.sin(w) * Math.sqrt(400 / f), y: 0, z: 0 }
  })
  let slip = 0.5, aim = 0.5, dust = 0
  for (let i = 0; i < n; i++) {
    const t = i / RATE, u = Math.min(1, t / seconds), press = Math.min(1, t / 0.05) * (1 - u) ** 0.5
    if (i % 700 === 0) {
      aim = rnd(0.15, 1)
      for (const m of block) m.a = 2 * m.r * Math.cos(m.w * rnd(0.8, 1.25))
    }
    slip += (aim - slip) * 0.004
    dust += (Math.random() * 2 - 1 - dust) * 0.22
    const x = (Math.random() < 700 * slip / RATE ? (Math.random() * 2 - 1) * (0.2 + 2 * Math.random() ** 5) : 0) + dust * 0.05 * slip
    let sum = dust * 0.12 * slip
    for (const m of block) {
      const y = x * m.gain + m.a * m.y - m.b * m.z
      m.z = m.y; m.y = y; sum += y
    }
    out[i] = sum * press
  }
  return normal(out)
}

// A rock face going by: a smooth swell of displaced air that drops in pitch as it passes.
function wall(seconds, from, to) {
  const n = Math.round(seconds * RATE), out = new Float32Array(n)
  let low = 0, band = 0
  for (let i = 0; i < n; i++) {
    const u = i / n, f = 2 * Math.sin(Math.PI * from * (to / from) ** (1 / (1 + Math.exp(-14 * (u - 0.4)))) / RATE)
    low += f * band
    band += f * (Math.random() * 2 - 1 - low - 0.9 * band)
    out[i] = (band + 0.5 * low) * Math.sin(Math.PI * u ** 0.756) ** 3
  }
  return normal(out)
}

// A bubble closing on water: short, rounded, rising a little.
function plip() {
  const f = rnd(520, 1500), decay = 9 / f * rnd(1, 2), n = Math.round(decay * 6 * RATE)
  let phase = 0
  return normal(Float32Array.from({ length: n }, (_, i) => {
    const t = i / RATE
    phase += 2 * Math.PI * f * (1 + 0.3 * t / decay) / RATE
    return Math.sin(phase) * Math.exp(-t / decay) * Math.min(1, t / 0.0015)
  }))
}

// A smooth random curve from 0 to 1, repeating nothing: gusts, swells, showers.
function drift(seconds, every, skew = 1) {
  const points = Array.from({ length: Math.ceil(seconds / every) + 3 }, () => Math.random() ** skew)
  return t => {
    const x = Math.max(0, t) / every, i = Math.min(points.length - 2, Math.floor(x)), k = (1 - Math.cos(Math.PI * (x - i))) / 2
    return points[i] + (points[i + 1] - points[i]) * k
  }
}

// Separate small events scattered in time and space; rate(t) is events per second, force(t) their strength.
function cloud(seconds, shapes, rate, force = () => 1, width = 0.9, rare = 4) {
  const left = new Float32Array(Math.round(seconds * RATE)), right = new Float32Array(left.length)
  for (let t = 0; t < seconds;) {
    const wait = -Math.log(1 - Math.random()) / Math.max(0.01, rate(t))
    if (wait > 0.05) { t += 0.05; continue } // look again soon, or a lull would jump over the next gust
    t += wait
    const shape = shapes[Math.floor(Math.random() * shapes.length)], start = Math.floor(t * RATE), end = Math.max(0, Math.min(shape.length, left.length - start))
    const level = force(t) * (0.06 + 0.94 * Math.random() ** rare), side = (1 + rnd(-width, width)) * Math.PI / 4, l = level * Math.cos(side), r = level * Math.sin(side)
    if (level < 0.004) continue
    for (let i = 0; i < end; i++) { left[start + i] += shape[i] * l; right[start + i] += shape[i] * r }
  }
  return toBuffer([left, right])
}

function shaftResponse() {
  const n = Math.round(1.5 * RATE)
  return toBuffer([0, 1].map(() => {
    const out = new Float32Array(n)
    let y = 0, z = 0
    for (let i = 0; i < n; i++) {
      const t = i / RATE, k = 0.05 + 0.35 * Math.exp(-t * 5)
      y += ((Math.random() * 2 - 1) - y) * k
      z += (y - z) * k
      out[i] = z * Math.exp(-t * 3.8) * Math.min(1, t / 0.012) * (1 - i / n)
    }
    return out
  }))
}

// Raw material needs no audio permission, so it is made before the first tap to keep that tap instant.
let kit = null
function material() {
  if (kit) return kit
  const many = (n, make) => Array.from({ length: n }, make)
  const chips = many(14, () => {
    const f = rnd(480, 1500)
    return hit([[f, rnd(0.004, 0.012), 1], [f * 1.62, 0.005, 0.5], [f * 2.4, 0.003, 0.25]], { grit: 1.2, gritTime: 0.004, dull: 0.35, attack: 0.0008 })
  })
  const takes = {
    grind: many(4, () => grind(rnd(0.42, 0.52))),
    thud: many(4, () => hit([[68, 0.09, 0.7], [109, 0.075, 0.8], [176, 0.06, 0.9], [288, 0.042, 1], [465, 0.028, 0.9], [750, 0.018, 0.65], [1180, 0.01, 0.35]], { grit: 4, gritTime: 0.024, dull: 0.3, attack: 0.003, sink: 0.35 })),
    chip: chips,
    wall: many(8, () => wall(rnd(0.26, 0.34), rnd(900, 1250), rnd(300, 420))),
    // A ball dropping into its notch, and the dial taking the load a few milliseconds later.
    tick: many(6, () => {
      const one = hit([[430, 0.007, 0.7], [1180, 0.005, 1], [1910, 0.0035, 0.5]], { grit: 0.7, gritTime: 0.002, dull: 0.4, attack: 0.0007 })
      const two = hit([[330, 0.009, 1], [870, 0.005, 0.6]], { grit: 0.5, gritTime: 0.003, attack: 0.001 }), at = Math.round(rnd(0.007, 0.011) * RATE)
      const out = new Float32Array(at + two.length)
      one.forEach((x, i) => { if (i < out.length) out[i] += x * 0.7 })
      two.forEach((x, i) => { out[at + i] += x * 0.6 })
      return normal(out)
    }),
    press: many(5, () => {
      const down = hit([[190, 0.016, 0.6], [340, 0.014, 1], [610, 0.009, 0.8]], { grit: 2.4, gritTime: 0.012, dull: 0.2, attack: 0.004 })
      const up = hit([[260, 0.012, 0.8], [620, 0.008, 0.6]], { grit: 1, gritTime: 0.006, dull: 0.25, attack: 0.002 }), at = Math.round(rnd(0.065, 0.08) * RATE)
      const out = new Float32Array(at + up.length)
      down.forEach((x, i) => { if (i < out.length) out[i] += x * Math.min(1, (out.length - i) / 200) })
      up.forEach((x, i) => { out[at + i] += x * 0.28 })
      return normal(out)
    })
  }
  return kit = {
    noise: seamless([pinkNoise(6), pinkNoise(6)], 0.5, 0.2),
    room: shaftResponse(),
    takes: Object.fromEntries(Object.entries(takes).map(([name, list]) => [name, list.map(data => toBuffer([data]))])),
    chips,
    plips: many(40, plip),
    patter: many(40, () => hit([[rnd(600, 2100), rnd(0.0015, 0.004), 0.7]], { grit: 2, gritTime: rnd(0.0015, 0.005), dull: rnd(0.25, 0.6), attack: 0.0006 })),
    leaves: many(50, () => hit([], { grit: 1, gritTime: rnd(0.003, 0.014), dull: rnd(0.35, 0.75), attack: rnd(0.001, 0.006) }))
  }
}
if (typeof document !== 'undefined') setTimeout(() => { try { material() } catch { /* no Web Audio here */ } }, 600)

// ---------- beds, built from native nodes in an OfflineAudioContext ----------

const TRIM = { shaft: 0.7, sea: 0.75, city: 1.1, forest: 0.6, grass: 0.62, desert: 0.75, mountain: 1, ice: 0.75, night: 0.42, rain: 0.6, wind: 0.7 }
// Each recipe gets a small kit: hiss(...filters) is noise and cloud(...) is separate events; both return a gain node to shape.
const BEDS = {
  // Cold air moving in a bore, and now and then a pebble far below.
  shaft: [23, k => {
    const draft = k.drift(2.6)
    k.follow(k.hiss(['lowpass', 170, 0.5]).gain, draft, 0.16, 0.3)
    for (const [f, q, side] of [[430, 2.5, -0.4], [760, 2.2, 0.35], [1250, 1.6, 0]]) {
      const air = k.hiss(['bandpass', f, q])
      k.follow(air.filters[0].frequency, draft, f * 0.88, f * 1.14)
      k.follow(air.gain, k.drift(1.7), 0.17, 0.6)
      k.pan(air, side)
    }
    for (const base of [3, 11, 17.5]) {
      let t = base + rnd(0, 3), gap = rnd(0.16, 0.3), level = rnd(0.1, 0.2)
      const side = rnd(-0.6, 0.6)
      for (let i = 0; i < 5; i++) { k.put(k.pick('chip'), t, level, { rate: rnd(0.6, 0.85), pan: side, tone: 1500 }); t += gap; gap *= rnd(0.6, 0.85); level *= 0.62 }
    }
  }],
  // Heat: a low body that never sits still, and rock cracking slowly as it is worked.
  mantle: [21, k => {
    k.follow(k.hiss(['lowpass', 150, 0.6]).gain, k.drift(0.35), 0.35, 1, 0.08)
    for (const [f, side] of [[270, -0.4], [520, 0.4], [940, 0]]) {
      const roil = k.hiss(['bandpass', f, 1.1])
      k.follow(roil.gain, k.drift(0.28, 1.6), 0.08, 0.75, 0.08)
      k.pan(roil, side)
    }
    const heat = k.drift(1.4, 2)
    k.cloud(k.chips, t => 1.5 + 16 * heat(t), () => 0.3, 0.8, 5, ['lowpass', 1900, 0.4])
    for (let t = 2; t < k.length; t += rnd(2.5, 5)) k.put(k.pick('thud'), t, rnd(0.25, 0.5), { rate: rnd(0.8, 1.4), pan: rnd(-0.6, 0.6), tone: 900 })
  }],
  // Molten metal: slow, heavy surges with a dull metallic sheen that opens as each one rolls over.
  core: [26, k => {
    const surge = k.drift(2.3, 1.4), answer = k.drift(3.1, 1.4)
    k.follow(k.hiss(['lowpass', 130, 0.7]).gain, surge, 0.35, 1)
    for (const [curve, side] of [[surge, -0.45], [answer, 0.45]]) {
      const mass = k.hiss(['lowpass', 300, 1.1])
      k.follow(mass.filters[0].frequency, curve, 210, 720)
      k.follow(mass.gain, curve, 0.2, 0.75)
      k.pan(mass, side)
      const roll = k.hiss(['bandpass', 600, 2.2])
      k.follow(roll.filters[0].frequency, curve, 380, 1150)
      k.follow(roll.gain, curve, 0.1, 0.8)
      k.pan(roll, side * 0.6)
      for (const f of [431, 610, 870, 1230]) {
        const sheen = k.hiss(['bandpass', f * rnd(0.95, 1.05), 7])
        k.follow(sheen.filters[0].detune, k.drift(1.1), -320, 320)
        k.follow(sheen.gain, t => curve(t) * 0.7, 0.05, 0.9)
        k.pan(sheen, -side)
      }
    }
  }],
  // The molten middle at full speed: only the fall uses it.
  roar: [8, k => {
    const press = k.c.createWaveShaper(), bus = k.gain()
    press.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 2.2))
    bus.connect(press).connect(k.c.destination)
    for (const [f, q, level, side] of [[75, 0.8, 1.5, 0], [150, 0.8, 1.3, -0.3], [300, 0.8, 1.1, 0.4], [560, 0.8, 1, -0.5], [980, 0.8, 0.8, 0.5]]) {
      const part = k.hiss(['bandpass', f, q])
      k.follow(part.gain, k.drift(0.09, 1.3), 0.25 * level, level, 0.04)
      k.pan(part, side, null, bus)
    }
  }],
  // Each wave is its own event: swell, a crest that breaks in several places, then foam running back as bubbles.
  sea: [31, k => {
    k.follow(k.hiss(['lowpass', 260, 0.5]).gain, k.drift(1.9), 0.2, 0.42)
    const far = k.hiss(['bandpass', 520, 0.6])
    k.follow(far.gain, k.drift(2.7, 2), 0.02, 0.22)
    k.pan(far, 0.5)
    const foam = []
    for (const [base, size] of [[0.5, 0.75], [6.8, 1], [14.6, 0.5], [18.9, 0.95], [26.2, 0.65]]) {
      const start = base + rnd(0, 1.4), crest = start + rnd(1.9, 2.9), side = rnd(-0.5, 0.5), force = size * rnd(0.85, 1.1)
      const swell = k.burst(start, crest + 2.6, ['lowpass', 200, 0.5])
      k.path(swell.filters[0].frequency, [[start, 180], [crest, 620], [crest + 2.5, 200]], true)
      k.path(swell.gain, [[start, 0], [crest - 0.5, 0.45 * force], [crest + 0.2, 0.9 * force], [crest + 2.6, 0]])
      k.pan(swell, side * 0.5)
      for (let i = 0, t = crest - 0.5; i < 9; i++, t += rnd(0.08, 0.3)) {
        const top = force * rnd(0.25, 0.7) * Math.min(1, (i + 1) / 4), hold = rnd(0.6, 1.4), burst = k.burst(t, t + hold + 0.3, ['bandpass', rnd(420, 1500), 0.6])
        k.path(burst.filters[0].frequency, [[t, burst.filters[0].frequency.value], [t + hold + 0.3, 380]], true)
        k.path(burst.gain, [[t, 0], [t + rnd(0.14, 0.28), top], [t + hold * 0.5, top * 0.35], [t + hold + 0.3, 0]])
        k.pan(burst, side + rnd(-0.45, 0.45))
      }
      foam.push(t => t < crest ? 0 : force * Math.min(1, (t - crest) / 0.5) * Math.exp(-(t - crest) / 1.5))
    }
    const wet = t => foam.reduce((sum, f) => sum + f(t), 0)
    k.cloud([...k.patter, ...k.plips], t => 1400 * wet(t), t => 0.35 * Math.sqrt(wet(t)), 0.9, 3, ['lowpass', 3400, 0.4])
    k.cloud(k.plips, t => 14 * wet(t), t => 0.5 * wet(t), 0.7, 3, ['lowpass', 2200, 0.4])
  }],
  // Streets a few blocks away: single cars of different size and speed, and now and then a dull bump.
  city: [29, k => {
    k.follow(k.hiss(['lowpass', 190, 0.4]).gain, k.drift(2.4), 0.35, 0.6)
    k.follow(k.hiss(['bandpass', 420, 0.8]).gain, k.drift(1.8), 0.06, 0.26)
    for (let t = rnd(0, 1.5); t < k.length - 3;) {
      const time = rnd(2.6, 6), near = Math.random() ** 1.5, way = Math.random() < 0.5 ? -0.9 : 0.9, f = rnd(480, 1000), top = t + time * rnd(0.42, 0.55)
      const tire = k.burst(t, t + time, ['bandpass', f, 0.9]), motor = k.burst(t, t + time, ['bandpass', rnd(85, 150), 3])
      k.path(tire.filters[0].frequency, [[t, f * 0.75], [top - 0.2, f * 1.25], [top + 0.5, f * 0.8], [t + time, f * 0.6]], true)
      k.path(tire.gain, [[t, 0], [top - time * 0.16, 0.12 + 0.2 * near], [top, 0.25 + 0.65 * near], [top + time * 0.16, 0.12 + 0.2 * near], [t + time, 0]])
      k.path(motor.gain, [[t, 0], [top, 0.4 + 0.8 * near], [t + time, 0]])
      k.pan(tire, -way, [t, t + time, way])
      k.pan(motor, -way, [t, t + time, way])
      if (near > 0.45) for (const d of [0, 0.13]) k.put(k.pick('thud'), top + d, 0.18 * near, { rate: 1.5, tone: 700 })
      t += rnd(1.6, 5.2)
    }
  }],
  // Two trees, one close and one farther off, made of single leaf touches that crowd together in each gust.
  forest: [27, k => {
    const gust = k.drift(1.8, 1.7), flick = k.drift(0.16, 1.4)
    const near = t => 0.14 + 0.86 * gust(t) * (0.35 + 0.65 * flick(t)), far = t => 0.2 + 0.8 * gust(t - 1.1)
    k.pan(k.cloud(k.leaves, t => 25 + 850 * near(t) ** 1.5, t => 0.2 + 0.8 * near(t), 0.7, 5, ['highpass', 500, 0.4], ['lowpass', 3600, 0.4]), -0.25)
    const back = k.cloud(k.leaves, t => 700 * far(t), t => 0.45 * far(t), 0.6, 2, ['bandpass', 1150, 0.5])
    k.pan(back, 0.5)
    k.follow(k.hiss(['bandpass', 240, 0.7]).gain, t => gust(t + 0.3), 0.05, 0.55)
  }],
  // Dry blades brushing: finer and lower than leaves, in long passing waves.
  grass: [25, k => {
    for (const [side, delay] of [[-0.6, 0], [0.1, 0.7], [0.7, 1.4]]) {
      k.wave ??= k.drift(1.9, 1.8)
      const wave = t => 0.14 + 0.86 * k.wave(t - delay)
      k.pan(k.cloud(k.leaves, t => 12 + 420 * wave(t), t => 0.15 + 0.85 * wave(t), 0.3, 4, ['bandpass', rnd(1100, 1700), 0.5]), side)
    }
    k.follow(k.hiss(['bandpass', 280, 0.7]).gain, t => k.wave(t - 0.4), 0.08, 0.6)
  }],
  // Sand grains carried by the gusts.
  desert: [27, k => {
    const gust = k.wind(330, 900, 1.6, 0.3)
    k.cloud(k.leaves, t => 500 * gust(t) ** 2, t => 0.3 * gust(t), 0.9, 3, ['bandpass', 2300, 0.7])
  }],
  mountain: [25, k => k.wind(190, 620, 1.2, 0.8)],
  ice: [27, k => {
    const gust = k.wind(480, 1250, 1.5, 0.45)
    k.cloud(k.patter, t => 160 * gust(t) ** 2, t => 0.3 * gust(t), 0.9, 4, ['lowpass', 2600, 0.4])
  }],
  wind: [23, k => k.wind(230, 780, 0.9, 0.7)],
  // Two crickets nearby that stop and start, a loose chorus behind them. Each keeps its own beat, as real ones do.
  night: [29, k => {
    for (let voice = 0; voice < 8; voice++) {
      const close = voice < 2, f = rnd(2350, 2950), osc = k.c.createOscillator(), gain = k.gain(), beat = rnd(0.42, 0.68), pulses = 4 + voice % 4, step = rnd(0.018, 0.024)
      const force = close ? rnd(0.5, 0.8) : rnd(0.08, 0.26), tone = k.filter('lowpass', close ? 4000 : 2600, 0.4)
      gain.gain.value = 0
      osc.connect(gain).connect(tone)
      osc.start()
      let rest = 0
      for (let t = rnd(0, 1); t < k.length - 0.5; t += beat * rnd(0.97, 1.03)) {
        if (t < rest) continue
        if (Math.random() < (close ? 0.09 : 0.07)) rest = t + rnd(2, 7)
        osc.frequency.setValueAtTime(f * rnd(0.996, 1.004), t)
        for (let p = 0; p < pulses; p++) {
          gain.gain.setTargetAtTime(force * (0.35 + 0.65 * (p + 1) / pulses), t + p * step, 0.003)
          gain.gain.setTargetAtTime(0, t + p * step + step * 0.5, 0.003)
        }
      }
      k.pan(tone, close ? (voice ? 0.6 : -0.7) : rnd(-0.9, 0.9))
    }
    k.follow(k.hiss(['bandpass', 360, 0.7]).gain, k.drift(2.5), 0.1, 0.35)
  }],
  // Far rain as a crowd of tiny drops, close ones on stone and leaf, and a gutter's worth of plips.
  rain: [23, k => {
    const shower = k.drift(2.4)
    k.cloud(k.patter, t => 420 + 500 * shower(t), () => 0.22, 0.95, 2, ['lowpass', 2300, 0.4])
    k.cloud(k.patter, t => 18 + 45 * shower(t), t => 0.5 + 0.4 * shower(t), 0.8, 3, ['lowpass', 3200, 0.4])
    k.cloud(k.plips, t => 3 + 5 * shower(t), () => 0.55, 0.7, 2, ['lowpass', 2400, 0.4])
    k.follow(k.hiss(['bandpass', 420, 0.5]).gain, shower, 0.02, 0.08)
  }]
}

async function bake(name, noise) {
  const [seconds, recipe] = BEDS[name], fade = 2, length = seconds + fade
  const c = new OfflineAudioContext(2, length * RATE, RATE)
  const { takes, chips, plips, patter, leaves } = material()
  const k = {
    c, length, chips, plips, patter, leaves,
    gain: () => c.createGain(),
    filter(type, frequency, q) { return new BiquadFilterNode(c, { type, frequency, Q: q }) },
    path(param, points, exponential) {
      param.setValueAtTime(points[0][1], 0)
      points.forEach(([t, v], i) => i && exponential ? param.exponentialRampToValueAtTime(v, t) : i ? param.linearRampToValueAtTime(v, t) : param.setValueAtTime(v, t))
    },
    drift: (every, skew) => drift(length, every, skew),
    // Draws a parameter along a curve of 0..1, so level, brightness and events can move as one gust.
    follow(param, curve, lo, hi, step = 0.16) {
      param.setValueAtTime(lo + (hi - lo) * curve(0), 0)
      for (let t = step; t < length; t += step) param.linearRampToValueAtTime(lo + (hi - lo) * curve(t), t)
    },
    pan(node, value, move, through) {
      const p = new StereoPannerNode(c, { pan: value })
      if (move) { p.pan.setValueAtTime(value, move[0]); p.pan.linearRampToValueAtTime(move[2], move[1]) }
      node.disconnect()
      node.connect(p)
      if (through) p.connect(through).connect(c.destination)
      else p.connect(c.destination)
    },
    chain(src, specs) {
      const out = c.createGain()
      out.filters = specs.map(s => k.filter(...s))
      ;[src, ...out.filters, out, c.destination].reduce((a, b) => a.connect(b))
      return out
    },
    hiss: (...specs) => k.burst(0, length, ...specs),
    burst(from, to, ...specs) {
      const src = new AudioBufferSourceNode(c, { buffer: noise, loop: true, playbackRate: rnd(0.93, 1.07) })
      src.start(from, rnd(0, 5))
      src.stop(to)
      return k.chain(src, specs)
    },
    cloud(shapes, rate, force, width, rare, ...specs) {
      const src = new AudioBufferSourceNode(c, { buffer: cloud(length, shapes, rate, force, width, rare) })
      src.start()
      return k.chain(src, specs)
    },
    pick: name => takes[name][Math.floor(Math.random() * takes[name].length)],
    put(buffer, t, gain, { rate = 1, pan = 0, tone = 3000 } = {}) {
      const src = new AudioBufferSourceNode(c, { buffer, playbackRate: rate }), out = k.chain(src, [['lowpass', tone, 0.4]])
      out.gain.value = gain
      k.pan(out, pan)
      src.start(t)
    },
    wind(lo, hi, q, weight) {
      const gust = k.drift(1.5, 1.4)
      for (const [side, delay] of [[-0.45, 0], [0.45, 0.6]]) {
        const own = k.drift(0.7), force = t => 0.75 * gust(t - delay) + 0.25 * own(t), air = k.hiss(['bandpass', lo, q])
        k.follow(air.filters[0].frequency, force, lo, hi)
        k.follow(air.gain, t => force(t) ** 1.3, 0.05, 1)
        k.pan(air, side)
      }
      k.follow(k.hiss(['lowpass', lo * 0.8, 0.4]).gain, gust, 0.12 * weight, 0.7 * weight)
      return gust
    }
  }
  recipe(k)
  const out = await c.startRendering()
  return seamless([out.getChannelData(0), out.getChannelData(1)], fade, 0.1)
}

// ---------- the instrument: works in a live or an offline context ----------

export class Engine {
  constructor(ctx, volume = 0.6) {
    this.ctx = ctx
    this.view = { dip: 90, layer: 'crust', biome: 'grass', night: 0, rain: 0, wind: 0, open: 0 }
    this.there = false
    this.beds = {}
    this.voices = {}
    this.last = {}
    this.queue = Promise.resolve()
    const { noise, room, takes } = material()
    this.noise = noise
    this.takes = takes

    // Straight below 0.6, then bends: loud moments round off instead of clipping.
    const curve = Float32Array.from({ length: 4097 }, (_, i) => {
      const x = (i / 2048 - 1) * 2, a = Math.abs(x)
      return a < 0.6 ? x : Math.sign(x) * (0.6 + 0.35 * Math.tanh((a - 0.6) / 0.35))
    })
    this.master = this.gain(volume, ctx.destination)
    const limit = new WaveShaperNode(ctx, { curve })
    limit.connect(this.master)
    const floor = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 38, Q: 0.7 })
    floor.connect(limit)
    this.mix = this.gain(0.5, floor)
    this.room = new ConvolverNode(ctx, { buffer: this.resampled(room) })
    this.room.connect(this.mix)
    this.duck = this.gain(1, this.mix)
    this.earth = this.gain(1, this.duck)
    this.airTone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 1200, Q: 0.3 })
    this.air = this.gain(1, this.airTone)
    this.airTone.connect(this.duck)
    this.airRoom = this.gain(0.4, this.room)
    this.airTone.connect(this.airRoom)
    this.big = this.gain(1, this.mix)

    for (const name of ['shaft', 'mantle', 'core', 'roar']) this.bed(name)
  }

  gain(value, to) {
    const node = new GainNode(this.ctx, { gain: value })
    node.connect(to)
    return node
  }

  // A convolver only accepts a response at the context's own rate.
  resampled(buffer) {
    const rate = this.ctx.sampleRate, n = Math.floor(buffer.length * rate / RATE)
    return toBuffer([0, 1].map(ch => {
      const from = buffer.getChannelData(ch)
      return Float32Array.from({ length: n }, (_, i) => {
        const x = i * RATE / rate, j = Math.floor(x)
        return from[j] + ((from[j + 1] || 0) - from[j]) * (x - j)
      })
    }), rate)
  }

  bed(name) {
    this.beds[name] ??= this.queue = this.queue
      .then(() => bake(name, this.noise))
      .then(buffer => { this.beds[name] = buffer; this.apply() })
      .catch(() => {})
    return this.beds[name]
  }

  glide(param, value, tau) {
    if (Math.abs((param.goal ?? Infinity) - value) < 0.002 * Math.max(1, value)) return
    param.goal = value
    param.setTargetAtTime(value, this.ctx.currentTime, tau)
  }

  // Sets a bed's level; silent beds have no running source.
  level(name, value, to) {
    let voice = this.voices[name]
    if (value < 0.002) {
      if (!voice) return
      this.glide(voice.gain.gain, 0, 0.4)
      voice.src.stop(this.ctx.currentTime + 3)
      delete this.voices[name]
      return
    }
    if (!voice) {
      const buffer = this.bed(name)
      if (!(buffer instanceof AudioBuffer)) return
      const src = new AudioBufferSourceNode(this.ctx, { buffer, loop: true }), gain = this.gain(0, to)
      src.connect(gain)
      src.start(0, rnd(0, buffer.duration))
      voice = this.voices[name] = { src, gain }
    }
    this.glide(voice.gain.gain, value * (TRIM[name] || 1), 0.5)
  }

  setView(view) {
    const now = this.ctx.currentTime
    if (view.biome && view.biome !== this.nextBiome) { this.nextBiome = view.biome; this.biomeSince = now }
    // While the aim sweeps over the map, wait for it to settle before changing the air.
    const biome = !this.view.open || now - this.biomeSince > 0.3 ? this.nextBiome : this.view.biome
    this.view = { ...this.view, ...view, biome: BEDS[biome] ? biome : 'grass' }
    this.apply()
  }

  apply() {
    const { view, there } = this
    const AMBIENCE = 0.62 // deliberately under everything else
    const open = unit(view.open) * AMBIENCE, depth = Math.max(0, LAYERS.indexOf(view.layer)) / 4, length = Math.sin(unit(view.dip / 90) * Math.PI / 2)
    const night = unit(view.night), rain = unit(view.rain), wind = unit(view.wind)
    const ground = there ? 0 : open * (view.dip > 0 ? 1 : 0)
    this.level('shaft', ground * (0.15 - 0.05 * depth), this.earth)
    this.level('mantle', ground * 0.17 * Math.min(1, depth * 2) * (1 - 0.35 * depth), this.earth)
    this.level('core', ground * 0.15 * unit(depth * 2 - 0.9), this.earth)

    const air = open * (there ? 0.3 : 0.34 - 0.1 * length)
    this.glide(this.airTone.frequency, (there ? 6500 : 2800 - 1100 * length) * (1 - 0.25 * night), 0.5)
    this.glide(this.airRoom.gain, there ? 0.1 : 0.5, 0.5)
    for (const name of ['sea', 'city', 'forest', 'grass', 'desert', 'mountain', 'ice']) this.level(name, name === view.biome ? air * (1 - 0.35 * rain) : 0, this.air)
    const insects = { forest: 1, grass: 1, desert: 0.5, city: 0.35 }[view.biome] || 0
    this.level('night', air * 0.5 * insects * night * (1 - rain) ** 2, this.air)
    this.level('rain', air * 1.1 * Math.sqrt(rain), this.air)
    this.level('wind', air * 0.8 * wind, this.air)
  }

  play(kind, { at = 0, gain = 1, rate = 1, pan = 0, room = 0.2, tone = 6000, to = this.mix }) {
    const takes = this.takes[kind], t = this.ctx.currentTime + at
    let i = Math.floor(Math.random() * (takes.length - 1))
    if (i >= (this.last[kind] ?? takes.length)) i++
    this.last[kind] = i
    const src = new AudioBufferSourceNode(this.ctx, { buffer: takes[i], playbackRate: rate * rnd(0.95, 1.05) })
    const soft = new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: tone, Q: 0.3 })
    const out = this.gain(gain, to), send = this.gain(room * gain, this.room), place = new StereoPannerNode(this.ctx, { pan })
    src.connect(soft).connect(place)
    place.connect(out)
    place.connect(send)
    src.start(t)
  }

  // A stretch of looping sound with drawn level and filter curves; points are [seconds from now, value].
  sweep(buffer, type, q, tones, levels, to = this.big) {
    const now = this.ctx.currentTime
    const src = new AudioBufferSourceNode(this.ctx, { buffer, loop: true }), filter = new BiquadFilterNode(this.ctx, { type, Q: q }), gain = this.gain(0, to)
    src.connect(filter).connect(gain)
    filter.frequency.setValueAtTime(tones[0][1], now)
    for (const [t, f] of tones.slice(1)) filter.frequency.exponentialRampToValueAtTime(f, now + t)
    gain.gain.setValueAtTime(0, now)
    for (const [t, v] of levels) gain.gain.linearRampToValueAtTime(v, now + t)
    src.start(now, rnd(0, buffer.duration))
    src.stop(now + levels.at(-1)[0] + 0.05)
  }

  // Lets go of whatever long gesture is still sounding, and gives the next one a fresh bus.
  release(tau = 0.08) {
    const now = this.ctx.currentTime
    this.big.gain.setTargetAtTime(0, now, tau)
    this.big = this.gain(1, this.mix)
    this.duck.gain.cancelScheduledValues(now)
    this.duck.gain.setTargetAtTime(1, now, 0.4)
  }

  // A stone core is worked loose, drops, knocks its way down the bore, and the shaft takes a breath.
  open() {
    this.release()
    this.there = false
    const to = this.big
    this.play('grind', { at: 0.01, gain: 0.46, rate: 0.82, pan: -0.25, room: 0.12, tone: 2600, to })
    this.play('grind', { at: 0.07, gain: 0.32, rate: 0.68, pan: 0.3, room: 0.12, tone: 2000, to })
    this.play('chip', { at: 0.5, gain: 0.3, rate: 0.7, room: 0.3, tone: 2600, to })
    this.play('thud', { at: 0.52, gain: 0.52, rate: 1.1, room: 0.2, tone: 2400, to })
    for (let i = 0, t = 0.52, gap = rnd(0.3, 0.36), side = 0.3; i < 4; i++, side = -side) {
      t += gap
      gap *= rnd(1.05, 1.3)
      this.play('thud', { at: t, gain: 0.56 * 0.66 ** i, rate: 0.95 - 0.07 * i, pan: side * 0.7 ** i, room: 0.55 + 0.35 * i, tone: 1700 * 0.72 ** i, to })
      this.play('chip', { at: t + rnd(0.03, 0.09), gain: 0.16 * 0.6 ** i, rate: rnd(0.65, 0.95), pan: -side, room: 1, tone: 1800, to })
    }
    this.sweep(this.noise, 'bandpass', 0.9, [[0, 260], [0.5, 260], [1.1, 980], [2.6, 330]], [[0.5, 0.01], [1.05, 0.42], [1.6, 0.2], [2.6, 0]])
    this.apply()
  }

  // The stone comes back up, seats heavily, and the last grit settles in the joint.
  shut() {
    this.release()
    this.there = false
    const to = this.big
    this.play('grind', { at: 0.01, gain: 0.38, rate: 0.95, pan: 0.2, room: 0.3, tone: 2100, to })
    this.play('grind', { at: 0.1, gain: 0.38, rate: 0.8, pan: -0.2, room: 0.12, tone: 2600, to })
    this.play('thud', { at: 0.52, gain: 0.66, rate: 0.92, room: 0.1, tone: 2200, to })
    this.play('thud', { at: 0.565, gain: 0.35, rate: 1.35, room: 0.1, tone: 1600, to })
    for (let i = 0, t = 0.62; i < 4; i++) this.play('chip', { at: t += rnd(0.03, 0.12), gain: 0.13 * 0.75 ** i, rate: rnd(0.8, 1.15), pan: rnd(-0.4, 0.4), room: 0.08, tone: 2600, to })
    this.sweep(this.noise, 'bandpass', 0.9, [[0, 700], [0.5, 280]], [[0.1, 0.16], [0.5, 0]])
    this.apply()
  }

  fall(seconds) {
    const S = Math.max(0.6, +seconds || 5), at = points => points.map(([u, v]) => [u * S, v]), now = this.ctx.currentTime
    this.release()
    this.there = false
    this.duck.gain.setTargetAtTime(0.25, now, 0.08 * S)
    this.duck.gain.setTargetAtTime(1, now + 0.84 * S, 0.06 * S)

    // Air past the ears, pressure underneath, and the bore's own hollow note rising with speed.
    this.sweep(this.noise, 'bandpass', 0.7, at([[0, 230], [0.25, 480], [0.5, 1150], [0.68, 850], [0.88, 260], [1, 200]]),
      at([[0.06, 0.12], [0.16, 0.26], [0.32, 0.44], [0.5, 0.66], [0.62, 0.56], [0.76, 0.32], [0.87, 0.08], [0.98, 0]]))
    this.sweep(this.noise, 'lowpass', 0.5, at([[0, 110], [0.5, 230], [0.9, 90]]), at([[0.08, 0.16], [0.5, 0.5], [0.7, 0.35], [0.88, 0]]))
    this.sweep(this.noise, 'bandpass', 3, at([[0, 210], [0.5, 640], [0.88, 240]]), at([[0.1, 0.12], [0.42, 0.4], [0.6, 0.35], [0.86, 0]]))
    // The molten middle.
    const roar = this.beds.roar instanceof AudioBuffer ? [this.beds.roar, 1] : [this.noise, 0.5]
    this.sweep(roar[0], 'lowpass', 0.4, at([[0, 160], [0.28, 260], [0.5, 2100], [0.62, 1200], [0.8, 200]]), at([[0.15, 0], [0.34, 0.5 * roar[1]], [0.5, 1.7 * roar[1]], [0.6, 1 * roar[1]], [0.82, 0]]))
    // Out into daylight: wide, light air, then quiet.
    this.sweep(this.noise, 'bandpass', 0.4, at([[0, 600], [0.82, 600], [0.9, 1500], [1.15, 700]]), at([[0.82, 0], [0.89, 0.15], [1.15, 0]]))

    // Ledges sit at even distances; speed is greatest at the center, so they crowd together there and pass closer.
    const n = Math.max(3, Math.round(S * 4.4))
    for (let i = 0, w = 0, side = 1; i < n; i++, side = -side) {
      const goal = (i + 0.5 + rnd(-0.22, 0.22)) / n
      while (w - Math.sin(2 * Math.PI * w) / (2 * Math.PI) < goal) w += 0.002
      const u = 0.05 + 0.9 * w, speed = Math.sin(Math.PI * w) ** 2
      if (u > 0.86) break
      this.play('wall', { at: Math.max(0, u * S - 0.1), gain: 0.12 + 0.42 * speed, rate: 0.62 + 0.95 * speed, pan: side * rnd(0.3, 0.55 + 0.4 * speed), room: 0.2, tone: 1300 + 2100 * speed, to: this.big })
    }
  }

  land(biome) {
    this.release(0.25)
    this.there = true
    if (BEDS[biome]) this.view.biome = this.nextBiome = biome
    const now = this.ctx.currentTime, hard = { city: 1, mountain: 1, ice: 0.8, desert: 0.35, sea: 0.35 }[biome] ?? 0.5
    this.play('thud', { gain: 0.5, rate: 1.25, room: 0.08, tone: 500 + 900 * hard, pan: -0.1 })
    this.play('thud', { at: rnd(0.08, 0.12), gain: 0.32, rate: 1.4, room: 0.08, tone: 450 + 800 * hard, pan: 0.12 })
    if (biome !== 'city') this.play('grind', { at: 0.02, gain: 0.12, rate: 1.5, room: 0.05, tone: 2200 })
    this.air.gain.cancelScheduledValues(now)
    this.air.gain.setTargetAtTime(1.6, now, 0.3)
    this.air.gain.setTargetAtTime(1, now + 1.6, 1.3)
    this.apply()
  }

  tick() {
    const now = this.ctx.currentTime, gap = now - (this.tickAt ?? -9)
    if (gap < 0.11) return
    this.tickAt = now
    this.play('tick', { gain: 0.3 * (gap < 0.5 ? 0.6 : 1), rate: rnd(0.92, 1.1), pan: rnd(-0.2, 0.2), room: 0.12, tone: 3200 })
  }

  paper() {
    this.play('press', { gain: 0.4, room: 0.06, tone: 4200, pan: rnd(-0.12, 0.12) })
  }
}

// ---------- the page's one sound object: safe to call at any time ----------

let engine = null, born = 0, volume = 0.6, muted = false, view = null

const wake = () => {
  if (engine && !document.hidden && engine.ctx.state !== 'running') engine.ctx.resume().catch(() => {})
}

// Muted events still run, silently, so unmuting halfway sounds right. Without a moving clock they would pile up: drop them.
const cue = play => {
  if (!engine || document.hidden) return
  if (engine.ctx.currentTime === 0 && performance.now() - born > 1500) return
  try { play(engine) } catch { /* sound must never break the toy */ }
}

const setLevel = () => {
  if (engine) engine.glide(engine.master.gain, muted ? 0 : volume, 0.03)
}

export const sound = {
  unlock() {
    if (!engine) {
      try { engine = new Engine(new AudioContext({ latencyHint: 'interactive' }), muted ? 0 : volume) } catch { return }
      born = performance.now()
      if (view) engine.setView(view)
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) return wake()
        engine.release()
        engine.ctx.suspend().catch(() => {})
      })
      // iOS can stop audio on its own (a call, another app); the next touch brings it back.
      document.addEventListener('pointerdown', wake)
    }
    wake()
  },
  setVolume(v) { volume = unit(v); setLevel() },
  setMuted(b) { muted = !!b; setLevel() },
  setView(v) {
    view = v
    try { engine?.setView(v) } catch { /* same */ }
  },
  fall: seconds => cue(e => e.fall(seconds)),
  land: biome => cue(e => e.land(biome)),
  open: () => cue(e => e.open()),
  shut: () => cue(e => e.shut()),
  tick: () => cue(e => e.tick()),
  paper: () => cue(e => e.paper())
}
