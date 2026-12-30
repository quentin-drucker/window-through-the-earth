// All sound is made in code: card, breath and stone in one dark shaft, every pitched part in D.
// Long beds are rendered once, off the main thread, into seamless loops; short card sounds are made at unlock.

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

// One card gesture: fibers dragging past each other (slide), then the edge seating (tap).
function card({ slide = 0, from = 700, to = 1500, tap = 0, size = 1, flap = 0, peak = 0.4 }) {
  const seat = slide * 0.88, n = Math.round((slide + (tap ? 0.16 : 0.03)) * RATE), out = new Float32Array(n)
  const modes = [250, 410, 655, 930].map(f => ({
    w: 2 * Math.PI * f / size * rnd(0.93, 1.07) / RATE, decay: rnd(0.014, 0.03) * size * Math.sqrt(250 / f), level: rnd(0.5, 1) * Math.sqrt(250 / f)
  }))
  let low = 0, band = 0, grain = 1, aim = 1, contact = 0, soft = 0
  const bend = Math.log(0.5) / Math.log(peak), beat = rnd(34, 52), phase = rnd(0, 6)
  for (let i = 0; i < n; i++) {
    const t = i / RATE, w = Math.random() * 2 - 1
    if (slide && t < slide) {
      const u = t / slide, f = 2 * Math.sin(Math.PI * from * (to / from) ** u / RATE)
      low += f * band
      band += f * (w - low - 1.3 * band)
      if (i % 130 === 0) aim = rnd(0.35, 1)
      grain += (aim - grain) * 0.02
      const swell = Math.sin(Math.PI * u ** bend) ** 2
      out[i] += band * swell * grain * (1 - flap * (0.5 + 0.5 * Math.sin(phase + 2 * Math.PI * beat * t))) * 0.55
    }
    const s = t - seat
    if (tap && s >= 0) {
      const rise = Math.min(1, s / 0.002), close = Math.min(1, (n - i) / 240)
      contact += (w - contact) * 0.3
      soft += (contact - soft) * 0.3
      let x = soft * Math.exp(-s / 0.012) * 0.9
      for (const m of modes) x += Math.sin(m.w * s * RATE) * Math.exp(-s / m.decay) * m.level * 0.22
      out[i] += x * tap * rise * close
    }
  }
  return toBuffer([out])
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

function rainDrops(seconds) {
  const drops = Array.from({ length: 40 }, () => {
    const w = 2 * Math.PI * rnd(500, 2400) / RATE, decay = rnd(50, 170)
    return Float32Array.from({ length: 700 }, (_, i) => Math.sin(w * i) * Math.exp(-i / decay) * Math.min(1, i / 12))
  })
  return toBuffer([0, 1].map(() => {
    const out = new Float32Array(Math.round(seconds * RATE))
    for (let d = 0; d < seconds * 170; d++) {
      const start = Math.floor(Math.random() * (out.length - 700)), level = 0.05 + 0.4 * Math.random() ** 5
      const drop = drops[Math.floor(Math.random() * drops.length)]
      for (let i = 0; i < 700; i++) out[start + i] += drop[i] * level
    }
    return out
  }))
}

// Noise, room and card takes need no audio permission, so they are made before the first tap to keep it instant.
let kit = null
function material() {
  if (kit) return kit
  const takes = (n, make) => Array.from({ length: n }, () => card(make()))
  return kit = {
    noise: seamless([pinkNoise(6), pinkNoise(6)], 0.5, 0.2),
    room: shaftResponse(),
    cards: {
      slide: takes(6, () => ({ slide: rnd(0.13, 0.19), from: rnd(520, 700), to: rnd(1200, 1600), tap: 0.75, size: rnd(0.9, 1.25) })),
      back: takes(5, () => ({ slide: rnd(0.09, 0.13), from: rnd(1300, 1600), to: rnd(600, 750), tap: 0.8, size: rnd(0.95, 1.3) })),
      whip: takes(8, () => ({ slide: rnd(0.13, 0.17), from: rnd(1500, 2000), to: rnd(420, 560), flap: rnd(0.3, 0.6), peak: 0.22 })),
      tick: takes(6, () => ({ slide: 0.012, from: 900, to: 1300, tap: 0.8, size: rnd(0.62, 0.8) })),
      paper: takes(5, () => ({ slide: rnd(0.07, 0.11), from: rnd(800, 1000), to: rnd(1500, 1900), tap: 0.6, size: rnd(0.75, 0.95) }))
    }
  }
}
if (typeof document !== 'undefined') setTimeout(() => { try { material() } catch { /* no Web Audio here */ } }, 600)

// ---------- beds, built from native nodes in an OfflineAudioContext ----------

// Each recipe gets a small kit: hiss(...filters) is noise through filters and returns its gain node.
const TRIM = { sea: 0.6, city: 1.3, forest: 0.6, grass: 0.62, desert: 0.7, mountain: 0.95, ice: 0.75, night: 0.5, rain: 0.65, wind: 0.75 }
const BEDS = {
  shaft: [17, k => {
    k.wander(k.hiss(['lowpass', 170, 0.5]).gain, 0.5, 0.9, 3)
    k.bank([73.4, 110, 146.8], 9, 1.1)
    k.wander(k.hiss(['bandpass', 290, 1.2]).gain, 0.1, 0.32, 2.5)
  }],
  mantle: [19, k => {
    k.bank([73.4, 110, 146.8, 185, 220, 293.7], 24, 1.6)
    k.wander(k.hiss(['lowpass', 260, 0.5]).gain, 0.15, 0.35, 3)
  }],
  core: [23, k => {
    k.bank([110, 146.8, 220, 277.2, 293.7, 370, 440, 554.4], 34, 1.8)
    k.wander(k.hiss(['bandpass', 420, 0.8]).gain, 0.06, 0.16, 2)
  }],
  sea: [22, k => {
    k.wander(k.hiss(['lowpass', 420, 0.4]).gain, 0.25, 0.4, 2)
    for (const base of [0.8, 7.6, 15.2]) {
      const start = base + rnd(0, 1), crest = start + rnd(2.2, 3), end = crest + rnd(3.4, 4.4), side = rnd(-0.5, 0.5), force = rnd(0.7, 1)
      const body = k.hiss(['lowpass', 300, 0.4], ['highpass', 90, 0.5]), foam = k.hiss(['highpass', 1300, 0.4], ['lowpass', 4200, 0.4])
      k.path(body.filters[0].frequency, [[start, 280], [crest, 1500], [end, 320]], true)
      k.path(body.gain, [[start, 0], [crest - 0.7, 0.4 * force], [crest, force], [crest + 1, 0.5 * force], [end, 0]])
      k.path(foam.gain, [[crest - 0.5, 0], [crest + 0.35, 0.5 * force], [crest + 1.6, 0.26 * force], [end + 0.8, 0]])
      k.pan(body, side)
      k.pan(foam, -side)
    }
  }],
  city: [23, k => {
    k.wander(k.hiss(['lowpass', 210, 0.4]).gain, 0.6, 0.85, 3)
    k.wander(k.hiss(['bandpass', 340, 0.7]).gain, 0.22, 0.45, 2.5)
    for (const base of [1, 6, 11.5, 16.5]) {
      const start = base + rnd(0, 1.5), way = Math.random() < 0.5 ? -0.8 : 0.8, pass = k.hiss(['bandpass', 560, 0.9])
      k.path(pass.filters[0].frequency, [[start, 640], [start + 5, 430]], true)
      k.path(pass.gain, [[start, 0], [start + 2.4, rnd(0.3, 0.6)], [start + 5, 0]])
      k.pan(pass, -way, [start, start + 5, way])
    }
  }],
  forest: [19, k => {
    for (const side of [-0.6, 0.1, 0.7]) {
      const leaves = k.hiss(['highpass', rnd(650, 900), 0.4], ['lowpass', rnd(2600, 3800), 0.4])
      k.wander(leaves.gain, 0.25, 1, 0.09)
      const gust = k.gain()
      k.wander(gust.gain, 0.12, 1, 1.9)
      k.pan(leaves, side, null, gust)
    }
    k.wander(k.hiss(['bandpass', 260, 0.7]).gain, 0.15, 0.5, 2.2)
  }],
  grass: [21, k => {
    for (const side of [-0.5, 0.5]) {
      const blades = k.hiss(['bandpass', 1500, 0.45], ['lowpass', 3600, 0.4])
      k.wander(blades.filters[0].frequency, 1000, 2100, 1.3)
      k.wander(blades.gain, 0.12, 0.7, 1.1)
      k.pan(blades, side)
    }
    k.wander(k.hiss(['bandpass', 300, 0.7]).gain, 0.25, 0.6, 2.2)
  }],
  desert: [23, k => k.wind(420, 900, 2.2, 0.35)],
  mountain: [21, k => k.wind(210, 480, 1.7, 0.9)],
  ice: [23, k => k.wind(700, 1350, 1.9, 0.5)],
  wind: [19, k => k.wind(260, 640, 1.1, 0.7)],
  night: [17, k => {
    for (let voice = 0; voice < 9; voice++) {
      const f = rnd(2350, 3150), osc = k.c.createOscillator(), gain = k.gain(), near = rnd(0.25, 1), pause = rnd(0.55, 1.2), pulses = 2 + voice % 3
      gain.gain.value = 0
      k.wander(osc.frequency, f * 0.994, f * 1.006, 0.4)
      osc.connect(gain)
      osc.start()
      for (let t = rnd(0, 1); t < k.length - 0.5; t += pause * rnd(0.85, 1.25)) {
        if (Math.random() < 0.12) { t += rnd(0.5, 2); continue }
        for (let p = 0; p < pulses; p++) {
          gain.gain.setTargetAtTime(near * rnd(0.7, 1), t + p * 0.052, 0.006)
          gain.gain.setTargetAtTime(0, t + p * 0.052 + 0.021, 0.008)
        }
      }
      k.pan(gain, rnd(-0.9, 0.9))
    }
    k.wander(k.hiss(['bandpass', 380, 0.6]).gain, 0.3, 0.6, 2)
  }],
  rain: [13, k => {
    const drops = k.c.createBufferSource(), tone = k.filter('lowpass', 3000, 0.4)
    drops.buffer = rainDrops(k.length)
    drops.connect(tone).connect(k.c.destination)
    drops.start()
    k.wander(k.hiss(['bandpass', 1300, 0.35]).gain, 0.18, 0.26, 1.5)
  }]
}

async function bake(name, noise) {
  const [seconds, recipe] = BEDS[name], fade = 2, length = seconds + fade
  const c = new OfflineAudioContext(2, length * RATE, RATE)
  const k = {
    c, length,
    gain: () => c.createGain(),
    filter(type, frequency, q) { return new BiquadFilterNode(c, { type, frequency, Q: q }) },
    path(param, points, exponential) {
      param.setValueAtTime(points[0][1], 0)
      points.forEach(([t, v], i) => i && exponential ? param.exponentialRampToValueAtTime(v, t) : i ? param.linearRampToValueAtTime(v, t) : param.setValueAtTime(v, t))
    },
    wander(param, lo, hi, every) {
      param.setValueAtTime(rnd(lo, hi), 0)
      for (let t = 0; t < length;) param.linearRampToValueAtTime(rnd(lo, hi), t += every * rnd(0.6, 1.4))
    },
    pan(node, value, move, through) {
      const p = new StereoPannerNode(c, { pan: value })
      if (move) { p.pan.setValueAtTime(value, move[0]); p.pan.linearRampToValueAtTime(move[2], move[1]) }
      node.disconnect()
      node.connect(p)
      if (through) p.connect(through).connect(c.destination)
      else p.connect(c.destination)
    },
    hiss(...specs) {
      const src = new AudioBufferSourceNode(c, { buffer: noise, loop: true, playbackRate: rnd(0.93, 1.07) }), out = c.createGain()
      out.filters = specs.map(s => k.filter(...s))
      ;[src, ...out.filters, out, c.destination].reduce((a, b) => a.connect(b))
      src.start(0, rnd(0, 5))
      return out
    },
    bank(notes, q, level) {
      notes.forEach((f, i) => {
        const tone = k.hiss(['bandpass', f, q])
        tone.filters[0].detune.value = rnd(-7, 7)
        k.wander(tone.gain, 0.25 * level, level, 2.6)
        k.pan(tone, (i % 2 ? 0.5 : -0.5) * rnd(0.3, 1))
      })
    },
    wind(lo, hi, q, weight) {
      for (const side of [-0.45, 0.45]) {
        const gust = k.hiss(['bandpass', lo, q])
        k.wander(gust.filters[0].frequency, lo, hi, 1.7)
        k.wander(gust.gain, 0.15, 1, 1.5)
        k.pan(gust, side)
      }
      k.wander(k.hiss(['lowpass', lo * 0.8, 0.4]).gain, 0.15 * weight, 0.6 * weight, 2.4)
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
    const { noise, room, cards } = material()
    this.noise = noise
    this.cards = cards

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

    for (const name of ['shaft', 'mantle', 'core']) this.bed(name)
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
    const takes = this.cards[kind], t = this.ctx.currentTime + at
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

  open() {
    this.release()
    this.there = false
    const n = 8
    for (let i = 0, t = 0.01, side = Math.random() < 0.5 ? -1 : 1; i < n; i++, side = -side) {
      const far = i / (n - 1)
      this.play('slide', { at: t, gain: 1.2 * (1 - 0.6 * far), rate: 1.12 - 0.34 * far, pan: side * 0.45 * (1 - far), room: 0.15 + 0.6 * far, tone: 5200 - 3300 * far, to: this.big })
      t += (0.1 + 0.075 * far) * rnd(0.85, 1.18)
    }
    this.sweep(this.noise, 'bandpass', 0.8, [[0, 500], [0.9, 260], [2, 170]], [[0.6, 0.34], [1.1, 0.24], [2, 0]])
    this.apply()
  }

  shut() {
    this.release()
    this.there = false
    const n = 7
    for (let i = 0, t = 0.01, side = Math.random() < 0.5 ? -1 : 1; i < n; i++, side = -side) {
      const near = i / (n - 1)
      this.play('back', { at: t, gain: 0.4 + 0.5 * near, rate: 0.84 + 0.2 * near, pan: side * 0.4 * near, room: 0.6 - 0.45 * near, tone: 2100 + 2600 * near, to: this.big })
      t += (0.115 - 0.05 * near) * rnd(0.88, 1.14)
      if (i === n - 1) this.play('back', { at: t + 0.03, gain: 1.15, rate: 0.66, room: 0.15, tone: 2600, to: this.big })
    }
    this.apply()
  }

  fall(seconds) {
    const S = Math.max(0.6, +seconds || 5), at = points => points.map(([u, v]) => [u * S, v]), now = this.ctx.currentTime
    this.release()
    this.there = false
    this.duck.gain.setTargetAtTime(0.25, now, 0.08 * S)
    this.duck.gain.setTargetAtTime(1, now + 0.84 * S, 0.06 * S)

    this.sweep(this.noise, 'bandpass', 0.7, at([[0, 210], [0.25, 420], [0.5, 1150], [0.68, 900], [0.88, 230], [1, 180]]),
      at([[0.06, 0.12], [0.16, 0.28], [0.32, 0.46], [0.5, 0.72], [0.62, 0.62], [0.76, 0.36], [0.87, 0.09], [0.98, 0]]))
    this.sweep(this.noise, 'lowpass', 0.5, at([[0, 110], [0.5, 230], [0.9, 90]]), at([[0.08, 0.16], [0.5, 0.55], [0.7, 0.4], [0.88, 0]]))
    for (const [bed, level] of [['mantle', 0.65], ['core', 1.05]]) {
      if (this.beds[bed] instanceof AudioBuffer) this.sweep(this.beds[bed], 'lowpass', 0.4, at([[0, 200], [0.3, 320], [0.5, 1700], [0.72, 300]]), at([[0.22, 0], [0.4, 0.45 * level], [0.5, level], [0.6, 0.5 * level], [0.78, 0]]))
    }
    // Coming out: one light breath of open air, then quiet.
    this.sweep(this.noise, 'bandpass', 0.5, at([[0, 700], [0.82, 700], [0.9, 1700], [1.1, 900]]), at([[0.82, 0], [0.89, 0.13], [1.12, 0]]))

    // Rings sit at even distances; speed is greatest at the center, so they crowd together there.
    const n = Math.max(4, Math.round(S * 5.6))
    for (let i = 0, w = 0, side = 1; i < n; i++, side = -side) {
      const goal = (i + 0.5 + rnd(-0.2, 0.2)) / n
      while (w - Math.sin(2 * Math.PI * w) / (2 * Math.PI) < goal) w += 0.002
      const u = 0.05 + 0.9 * w, speed = Math.sin(Math.PI * w) ** 2
      if (u > 0.86) break
      this.play('whip', { at: Math.max(0, u * S - 0.03), gain: 0.75 + 1.75 * speed, rate: 0.75 + 0.6 * speed, pan: side * rnd(0.35, 0.8), room: 0.14, tone: 1800 + 2800 * speed, to: this.big })
    }
  }

  land(biome) {
    this.release(0.25)
    this.there = true
    if (BEDS[biome]) this.view.biome = this.nextBiome = biome
    const now = this.ctx.currentTime, sole = { ice: 1.15, city: 1.05, mountain: 1, sea: 0.7, desert: 0.75 }[biome] || 0.85
    this.play('back', { gain: 0.55, rate: 0.55 * sole, room: 0.25, tone: 1300 })
    this.play('slide', { at: 0.14, gain: 0.2, rate: 0.6 * sole, room: 0.3, tone: 1500, pan: 0.2 })
    this.sweep(this.noise, 'lowpass', 0.5, [[0, 260], [0.35, 90]], [[0.02, 0.75], [0.3, 0]], this.mix)
    this.air.gain.cancelScheduledValues(now)
    this.air.gain.setTargetAtTime(1.6, now, 0.3)
    this.air.gain.setTargetAtTime(1, now + 1.6, 1.3)
    this.apply()
  }

  tick() {
    const now = this.ctx.currentTime, gap = now - (this.tickAt ?? -9)
    if (gap < 0.11) return
    this.tickAt = now
    this.play('tick', { gain: 0.8 * (gap < 0.5 ? 0.6 : 1), rate: rnd(0.92, 1.1), pan: rnd(-0.2, 0.2), room: 0.12, tone: 3200 })
  }

  paper() {
    this.play('paper', { gain: 1, room: 0.06, tone: 4200, pan: rnd(-0.12, 0.12) })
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
