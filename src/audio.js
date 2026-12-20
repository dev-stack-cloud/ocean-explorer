// All samples, instruments and room responses are generated locally.
const rand = (lo, hi) => lo + Math.random() * (hi - lo)
const hz = midi => 440 * 2 ** ((midi - 69) / 12)
const clamp = value => Math.max(0, Math.min(1, value || 0))
const smooth = (param, target, t, lag = .1) => param.setTargetAtTime(target, t, lag)

// Plucked-string delay line. The two-tap loss filter adds half a sample of
// delay. Use the resulting pitch for tuning when the sample is transposed.
function luteString(ctx, period) {
  const rate = 24000
  const buffer = ctx.createBuffer(1, rate * 4, rate)
  const samples = buffer.getChannelData(0)
  const fundamental = rate / (period + .5)
  const damping = Math.exp(-1.72 / fundamental)
  const pick = .29
  for (let i = 0; i < period; i++) {
    const phase = i / period
    const shape = phase < pick ? phase / pick : (1 - phase) / (1 - pick)
    samples[i] = (shape * 2 - 1) * .91 + rand(-.06, .06)
  }
  for (let i = period; i < samples.length; i++) {
    const a = samples[i - period]
    const b = samples[i - period - 1] ?? samples[period - 1]
    samples[i] = damping * (a + b) * .5
  }
  return { buffer, fundamental }
}

// "West of the Sound", a pair of eight-bar phrases in 6/8.
// Bass, two inner voices, then [eighth, melody, length] for the whistle.
const phrases = [
  [
    [38, 57, 66, [0, 69, 2], [2, 71, 1], [3, 74, 3]],
    [45, 57, 64, [0, 76, 3.5], [4, 73, 2]],
    [47, 54, 62, [0, 71, 5]],
    [43, 59, 62, [3, 67, 2], [5, 69, 1]],
    [38, 57, 66, [0, 74, 4], [4, 76, 1], [5, 78, 1]],
    [43, 59, 62, [0, 79, 3], [3, 78, 2], [5, 74, 1]],
    [45, 57, 64, [0, 76, 4], [4, 73, 1.5]],
    [38, 57, 66, [0, 74, 5.5]],
  ], [
    [47, 54, 62, [1, 66, 2], [3, 69, 2], [5, 71, 1]],
    [43, 59, 62, [0, 74, 4], [4, 71, 1.5]],
    [40, 55, 64, [0, 67, 4], [4, 66, 1], [5, 64, 1]],
    [45, 57, 64, [0, 69, 5]],
    [47, 54, 62, [0, 71, 3], [3, 74, 3]],
    [42, 57, 62, [0, 78, 3], [3, 76, 2], [5, 74, 1]],
    [43, 59, 62, [0, 71, 3], [3, 69, 2]],
    [38, 57, 62, [0, 66, 5]],
  ],
]

export class OceanAudio {
  constructor() {
    this.enabled = false
    this.mode = 'sail'
    this.recent = new Map()
    this.layers = []
    this.bar = this.mixAt = this.hullAt = this.waveAt = 0
    this.barAt = 1.1
    this.birdAt = 3.5
  }

  enable(on = true) {
    clearTimeout(this.sleep)
    if (!on) {
      this.enabled = false
      if (!this.ctx) return
      smooth(this.master.gain, 0, this.ctx.currentTime, .012)
      this.sleep = setTimeout(() => this.ctx.suspend().catch(() => {}), 150)
      return
    }
    if (!this.ctx) {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
      if (!Audio) return
      this.ctx = new Audio()
      this.init()
    }
    this.enabled = true
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {})
    smooth(this.master.gain, .82, this.ctx.currentTime, .038)
  }

  gain(out, level = 1) {
    const node = this.ctx.createGain()
    node.gain.value = level
    node.connect(out)
    return node
  }

  init() {
    const c = this.ctx
    const limiter = c.createDynamicsCompressor()
    limiter.threshold.value = -11
    limiter.knee.value = 9
    limiter.ratio.value = 8
    limiter.attack.value = .004
    limiter.release.value = .26
    limiter.connect(c.destination)
    this.master = this.gain(limiter, 0)
    const seaCut = c.createBiquadFilter()
    seaCut.type = 'highpass'
    seaCut.frequency.value = 41
    seaCut.Q.value = -3
    seaCut.connect(this.master)
    this.world = this.gain(seaCut)
    this.score = this.gain(this.world)
    this.fx = this.gain(this.master)
    const hall = c.createConvolver()
    const impulse = c.createBuffer(2, Math.ceil(c.sampleRate * 2.4), c.sampleRate)
    for (let side = 0; side < 2; side++) {
      const ch = impulse.getChannelData(side)
      let prev = 0
      for (let i = Math.floor(.025 * c.sampleRate); i < ch.length; i++) {
        prev = .72 * prev + rand(-.28, .28)
        ch[i] = prev * (1 - i / ch.length) ** 4
      }
    }
    hall.buffer = impulse
    hall.connect(this.master)
    this.score.connect(this.gain(hall, .46))
    this.fx.connect(this.gain(hall, .15))
    this.noise = c.createBuffer(1, 144000, 24000)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = rand(-1, 1)

    const timbre = harmonics => c.createPeriodicWave(
      new Float32Array(harmonics.length), new Float32Array(harmonics))
    this.reed = timbre([0, 1, .28, .09, .05, .016, .008])
    this.viol = timbre([0, .84, .52, .4, .31, .1, .075, .08, .03])
    this.gull = timbre([0, .62, 1, .48, .16, .13, .045])
    this.lute = [219, 109, 54, 27].map(period => luteString(c, period))
    for (const [type, q, pan] of [
      ['lowpass', -.8, -.58], ['lowpass', -.8, .58],
      ['bandpass', .8, -.82], ['bandpass', .8, .82], ['bandpass', 1.6, -.15],
    ]) {
      const { source, filter } = this.air(type, 230, q)
      const level = this.gain(this.pan(this.world, pan), 0)
      filter.connect(level)
      this.layers.push([level.gain, filter.frequency])
      source.start(0, rand(0, 5.9))
    }
  }

  air(type, f, q) {
    const source = this.ctx.createBufferSource()
    source.buffer = this.noise
    source.loop = true
    source.playbackRate.value = rand(.87, 1.13)
    const filter = this.ctx.createBiquadFilter()
    filter.type = type
    filter.frequency.value = f
    filter.Q.value = q
    source.connect(filter)
    return { source, filter }
  }

  pan(out, position) {
    if (!position || !this.ctx.createStereoPanner) return out
    const node = this.ctx.createStereoPanner()
    node.pan.value = position
    node.connect(out)
    return node
  }

  envelope(out, pan, t, length, volume, attack, decay) {
    const amp = this.gain(this.pan(out, pan), 0)
    const a = amp.gain
    a.setValueAtTime(0, t)
    a.linearRampToValueAtTime(volume, t + attack)
    if (decay) a.exponentialRampToValueAtTime(.00001, t + length)
    else {
      a.linearRampToValueAtTime(volume * .75, t + length * .72)
      a.linearRampToValueAtTime(0, t + length)
    }
    return amp
  }

  rush(out, t, f, end, volume, length, attack, pan = 0, q = 1) {
    const { source, filter } = this.air('bandpass', f, q)
    filter.frequency.setValueAtTime(f, t)
    filter.frequency.exponentialRampToValueAtTime(end, t + length)
    filter.connect(this.envelope(out, pan, t, length, volume, attack, true))
    source.start(t, rand(0, 5))
    source.stop(t + length)
  }

  tone(out, t, f, volume, length, pan = 0, wave = null, attack = .005, swell = false) {
    const osc = this.ctx.createOscillator()
    if (wave) osc.setPeriodicWave(wave)
    osc.frequency.setValueAtTime(f, t)
    osc.connect(this.envelope(out, pan, t, length, volume, attack, !swell))
    osc.start(t)
    osc.stop(t + length)
    return osc.frequency
  }

  pluck(out, t, midi, volume, pan, length = 2.9) {
    const f = hz(midi)
    const string = this.lute[Math.max(0, Math.min(3, Math.round((midi - 45) / 12)))]
    const pluck = this.ctx.createBufferSource()
    pluck.buffer = string.buffer
    pluck.playbackRate.value = f / string.fundamental
    const amp = this.gain(this.pan(out, pan), 0)
    amp.gain.setValueAtTime(0, t)
    amp.gain.linearRampToValueAtTime(volume, t + .004)
    amp.gain.setTargetAtTime(0, t + length * .5, length * .1)
    pluck.connect(amp)
    pluck.start(t)
    pluck.stop(t + length)
    this.tone(out, t + .004, f * 1.003, volume * .36, length, pan * .7)
    this.rush(out, t, 2400, 450, volume * .42, .08, .003, pan)
  }

  playBar(t, night, speed) {
    if (this.bar === 0) {
      this.phrase = phrases[night > .58 || this.second ? 1 : 0]
      this.beat = .385 + .056 * night - .034 * speed
    }
    const beat = this.beat
    const [root, low, high, ...line] = this.phrase[this.bar]
    this.pluck(this.score, t, root, .067, -.21, 4)
    for (const [offset, note, v] of [[1, low, .039], [2, high, .031], [3, low, .026], [5, high, .021]]) {
      if (offset === 5 && (this.bar % 2 || night > .55)) continue
      this.pluck(this.score, t + offset * beat + rand(-.016, .018), note, v, -.36)
    }
    for (const [i, note] of [root, low - 12, high - 12].entries()) {
      this.tone(this.score, t, hz(note) * rand(.998, 1.002), .018, beat * 7.4,
        i * .55 - .55, this.viol, beat * 2.5, true)
    }
    for (const [at, note, units] of line) {
      const start = t + at * beat + .035
      const length = beat * units
      if (night > .65) {
        this.pluck(this.score, start, note, .055, .29, 4)
        continue
      }
      const f = hz(note)
      const pitch = this.tone(this.score, start, f * .984, .037,
        length, .27, this.reed, .095, true)
      pitch.linearRampToValueAtTime(f, start + .09)
      for (let d = .24; d < length; d += .055) {
        pitch.linearRampToValueAtTime(f * (1 + .003 * Math.sin(30 * d)), start + d)
      }
      this.rush(this.score, start, 1900, 1200, .032, length, .065, .27, 1.5)
    }
    this.barAt = t + 6 * beat
    if (++this.bar === 8) {
      this.bar = 0
      this.second = !this.second
      this.barAt += this.second ? rand(4, 9) : rand(18, 31)
    }
  }

  update({ speed, night, shore, paused, mode }) {
    this.mode = mode
    if (!this.enabled) return
    const t = this.ctx.currentTime
    if (t < this.mixAt) return
    this.mixAt = t + .05
    speed = clamp(speed)
    night = clamp(night)
    shore = clamp(shore)
    const land = mode === 'land'
    const boat = land ? 0 : mode === 'sail' ? .65 : 1
    const gust = .52 + .23 * Math.sin(.63 * t) + .21 * Math.sin(1.54 * t)
    smooth(this.world.gain, paused ? .22 : 1, t, .18)
    smooth(this.score.gain, mode === 'fish' ? .42 : .91, t, .55)
    const layer = (i, v, f) => {
      smooth(this.layers[i][0], v, t)
      smooth(this.layers[i][1], f, t)
    }
    for (let i = 0; i < 2; i++) {
      const swell = (.51 + .32 * Math.sin(t * 1.04 + i * .92) +
        .17 * Math.sin(t * 1.73 + i * 1.32)) ** 2
      layer(i, .21 + .19 * swell + .06 * shore, 155 + swell * 230 + speed * 70)
      layer(i + 2, .011 + (.032 + .038 * shore) * swell + speed * .029,
        780 + swell * 940 + 270 * speed)
    }
    layer(4, (.065 + .12 * speed) * (.42 + gust), 270 + gust * 230)
    if (paused) {
      this.barAt = Math.max(t + .35, this.barAt)
      return
    }
    if (this.barAt < t + .26) this.playBar(Math.max(this.barAt, t + .025), night, speed)
    if (t >= this.waveAt) {
      const pan = rand(-.88, .88)
      this.rush(this.world, t, 580, 2100, .075 + .053 * shore, 3.6, .45, pan, .64)
      if (shore > .1) this.rush(this.world, t + .53, 2340, 720, .046 * shore, 3.7, .82, -pan, .8)
      if (!land) this.splash(t + .18, .32 + speed * .38, pan, this.world)
      this.waveAt = t + rand(2, 4.5) - speed * .84
    }
    if (boat && t >= this.hullAt) {
      const pan = rand(-.8, .8)
      const f = rand(138, 247)
      for (let i = 0; i < 9; i++) {
        const at = t + i * .049 + rand(0, .016)
        const amp = boat * (.25 + .75 * Math.sin(i * .39))
        this.rush(this.world, at, f + i * 6, f, amp * .35, .21, .012, pan, 11)
        this.rush(this.world, at, f * 3, f * 2, amp * .09, .16, .009, pan, 5)
        this.tone(this.world, at, f + i * 5, amp * .024, .14, pan, this.viol, .008)
          .exponentialRampToValueAtTime(f + i * 3, at + .12)
      }
      for (let i = 0; i < 4; i++) {
        this.rush(this.world, t + .63 + i * .14, 450, 115, .1 * (speed + gust), .35, .04, -pan)
      }
      this.hullAt = t + rand(4.8, 10)
    }
    if (t >= this.birdAt) {
      const pan = rand(-.9, .9)
      if (night < .48) {
        const base = rand(770, 940)
        for (let i = 0; i < 2; i++) {
          const at = t + i * .68
          const pitch = this.tone(this.world, at, base * .77,
            (.005 + shore * .008) / (1 + i), .61, pan, this.gull, .12, true)
          pitch.exponentialRampToValueAtTime(base * 1.24, at + .12)
          pitch.exponentialRampToValueAtTime(base, at + .28)
          pitch.exponentialRampToValueAtTime(base * .64, at + .61)
        }
      } else if (shore > .3) {
        for (let i = 0; i < 6; i++)
          this.rush(this.world, t + i * .089, 3860, 4180, .041 * shore, .105, .02, pan, 28)
      }
      this.birdAt = t + (night < .48 ? rand(13, 27) - shore * 8 : rand(1, 4))
    }
  }

  splash(t, size, pan, out = this.fx) {
    this.rush(out, t, 590, 190, .32 * size, .36, .021, pan, .69)
    this.rush(out, t + .03, 1120, 3200, .17 * size, .65, .056, pan)
    for (let i = 0; i < 6; i++) {
      const at = t + rand(.02, .31)
      const f = rand(370, 1370)
      this.tone(out, at, f, .019 * size, .098, pan)
        .exponentialRampToValueAtTime(f * 1.45, at + .066)
    }
  }

  cue(name) {
    if (!this.enabled) return
    const t = this.ctx.currentTime
    const out = this.fx
    const wait = { step: .19, reel: .085, click: .045, bite: .35 }[name] || .13
    if (t - this.recent.get(name) < wait) return
    this.recent.set(name, t)
    switch (name) {
      case 'click':
      case 'reel':
        this.rush(out, t, 2500, 720, name === 'click' ? .38 : .25, .14, .003)
        this.tone(out, t, name === 'click' ? 820 : rand(420, 560),
          name === 'click' ? .137 : .085, .19, 0, this.viol)
        if (name === 'reel') this.rush(out, t + .035, 1300, 890, .201, .095, .003)
        break
      case 'bell':
      case 'bite':
        for (const [n, v, len] of [[1,.069,3.2],[2.01,.036,2],[2.76,.018,1],[4.18,.015,1.6],[5.47,.011,.95]]) {
          this.tone(out, t, (name === 'bell' ? 587 : 880) * n, v, len)
          if (name === 'bite') this.tone(out, t + .19, 1175 * n, v * .74, len * .65)
        }
        if (name === 'bite') this.splash(t, .68, .18)
        break
      case 'cast':
        this.rush(out, t, 380, 3000, .43, .56, .12, -.27)
        this.splash(t + .49, 1.03, .3)
        break
      case 'step':
        this.rush(out, t, 360, 80, .62, .31, .019)
        if (this.mode === 'land') this.rush(out, t + .043, 1600, 620, .245, .33, .021)
        else this.tone(out, t, rand(88, 116), .092, .36, 0, this.viol)
        break
      case 'map':
        this.rush(out, t, 690, 2600, .31, .4, .048, -.24)
        this.rush(out, t + .094, 1600, 270, .27, .31, .022, .24)
        break
      case 'lost':
        this.pluck(out, t, 64, .1, -.19)
        this.pluck(out, t + .22, 59, .088, .19)
        this.splash(t, .72, -.27)
        break
      case 'catch':
      case 'treasure':
      case 'win': {
        if (name === 'catch') this.splash(t, 1, .1)
        const notes = name === 'win' ? [50, 57, 62, 66, 69, 71, 74, 81] :
          name === 'treasure' ? [59, 62, 66, 71, 78] : [62, 66, 69, 74]
        notes.forEach((n, i) => {
          const at = t + i * (name === 'win' ? .186 : .123)
          this.pluck(out, at, n, .101, i % 2 ? -.25 : .25)
          this.tone(out, at, hz(n + 12), .021, 1.9)
        })
        break
      }
    }
  }
}
