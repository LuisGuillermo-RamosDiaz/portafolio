type Point = { x: number, y: number }

// Four bars at 120 BPM. The two players improvise over Bm11, Gmaj9,
// A9sus4 and Dadd9. Keeping a few common tones lets the releases overlap.
const bars = [
  { bass: 47, blue: [50, 54, 57, 59, 62], amber: [59, 62, 66, 69, 74, 76] },
  { bass: 43, blue: [47, 50, 54, 57, 59], amber: [59, 62, 66, 69, 71, 74] },
  { bass: 45, blue: [50, 52, 55, 57, 59], amber: [59, 62, 64, 67, 69, 71] },
  { bass: 38, blue: [45, 50, 54, 57, 62], amber: [57, 62, 64, 66, 69, 74] },
]
const bows = [0, 4, 8, 11, 14, 16, 19, 21, 24, 28]
const chimes = [0, 3, 6, 9, 12, 14, 16, 18, 20, 21, 23, 24, 27]
const frequency = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12)
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

// A short, diffuse stereo tail. Leave space for the unreflected attack.
function chamber(context: AudioContext) {
  const rate = context.sampleRate
  const impulse = context.createBuffer(2, Math.floor(2.4 * rate), rate)
  for (let channel = 0; channel < 2; channel++) {
    const samples = impulse.getChannelData(channel)
    let tone = 0
    for (let i = Math.floor(.032 * rate); i < samples.length; i++) {
      tone += .42 * (Math.random() * 2 - 1 - tone)
      samples[i] = tone * Math.exp(-3.2 * i / rate)
    }
  }
  const room = context.createConvolver()
  room.buffer = impulse
  return room
}

// A bowed string excites harmonics, the wood of its body favours particular
// frequencies. As the melody rises, different partials catch those resonances.
function instrument(context: AudioContext, pitch: number) {
  const real = new Float32Array(45)
  const imaginary = new Float32Array(45)
  for (let i = 1; i < real.length; i++) {
    const hz = frequency(pitch) * i
    const resonance = (center: number, width: number) => 1 / (1 + ((hz - center) / width) ** 2)
    const body = 1 + resonance(460, 48) + .7 * resonance(730, 82) + 1.8 * resonance(2470, 450)
    const phase = Math.sin(i * 13.8) * 2
    real[i] = Math.cos(phase) * body / i
    imaginary[i] = Math.sin(phase) * body / i
  }
  return context.createPeriodicWave(real, imaginary)
}

function score(context: AudioContext) {
  const mix = context.createGain()
  const master = context.createGain()
  mix.connect(master)
  const reflections = context.createBiquadFilter()
  reflections.type = 'highpass'
  reflections.frequency.value = 260
  mix.connect(reflections).connect(chamber(context)).connect(master)
  master.connect(context.destination)

  function place(pan: number) {
    const position = context.createStereoPanner()
    position.pan.value = pan
    position.connect(mix)
    return position
  }

  function strings(at: number, pitch: number, pan: number, energy: number, sustain: number) {
    const bow = instrument(context, pitch)
    const end = at + sustain + .65
    const filter = context.createBiquadFilter()
    filter.frequency.setValueAtTime(460, at)
    filter.frequency.exponentialRampToValueAtTime(2400 + 2500 * energy, at + .21)
    filter.frequency.exponentialRampToValueAtTime(1050, end)
    const level = context.createGain()
    const peak = .05 + .036 * energy
    level.gain.setValueAtTime(0, at)
    level.gain.linearRampToValueAtTime(peak * .7, at + .13)
    level.gain.linearRampToValueAtTime(peak, at + .36)
    level.gain.linearRampToValueAtTime(peak * .75, at + sustain)
    level.gain.linearRampToValueAtTime(0, end)
    filter.connect(level).connect(place(pan))

    // Slightly different bow entries, intonation and vibrato for each player.
    for (const side of [-1, 0, 1]) {
      const player = context.createOscillator()
      player.setPeriodicWave(bow)
      player.frequency.value = frequency(pitch)
      player.detune.setValueAtTime(-9 + side * 13, at)
      player.detune.linearRampToValueAtTime(side * 7, at + .2)
      const vibrato = context.createOscillator()
      vibrato.frequency.value = 4.8 + .41 * side
      const depth = context.createGain()
      depth.gain.setValueAtTime(0, at)
      depth.gain.linearRampToValueAtTime(11, at + .48)
      vibrato.connect(depth).connect(player.detune)
      const entry = at + (side + 1) * .021
      const attack = context.createGain()
      attack.gain.setValueAtTime(0, entry)
      attack.gain.linearRampToValueAtTime(1, entry + .055)
      player.connect(attack).connect(filter)
      vibrato.start(at)
      player.start(entry)
      vibrato.stop(end)
      player.stop(end)
    }
  }

  // Glass sounds an octave above the score. Its harmonics drift slightly sharp
  // and die away before the fundamental.
  function glass(at: number, pitch: number, pan: number, volume: number) {
    const position = place(pan)
    for (const [ratio, strength, decay] of [
      [1, .82, .64], [1.002, .32, .4], [2.003, .26, .28], [3.014, .105, .18], [5.036, .04, .12],
    ]) {
      const partial = context.createOscillator()
      partial.frequency.value = frequency(pitch + 12) * ratio
      const level = context.createGain()
      const peak = at + .012 + .032 / ratio
      const end = peak + decay * 6
      level.gain.setValueAtTime(0, at)
      level.gain.linearRampToValueAtTime(volume * strength, peak)
      level.gain.exponentialRampToValueAtTime(volume * strength * .0025, end)
      level.gain.linearRampToValueAtTime(0, end + .02)
      partial.connect(level).connect(position)
      partial.start(at)
      partial.stop(end + .02)
    }
  }

  let previousBlue: Point | undefined
  let previousAmber: Point | undefined
  let lastPitch = -1
  let lastStep = -1
  let nextChord = 0
  let separated = true
  function step(i: number, a: Point, b: Point) {
    if (i <= lastStep || i >= 32) return
    lastStep = i
    const at = context.currentTime + .01
    const bar = bars[Math.floor(i / 8)]
    const blueSpeed = previousBlue ? Math.min(1, 6 * distance(a, previousBlue)) : .55
    const amberSpeed = previousAmber ? Math.min(1, 6 * distance(b, previousAmber)) : .55
    previousBlue = { ...a }
    previousAmber = { ...b }

    if (i % 8 === 0) strings(at, bar.bass, 0, .48, 1.8)
    if (bows.includes(i)) {
      const pitch = bar.blue[Math.round((1 - a.y) * 4)]
      strings(at, pitch, a.x * .8 - .62, blueSpeed, i >= 24 ? 1.05 : .74)
    }

    const gap = distance(a, b)
    if (gap > .16) separated = true
    if (gap < .105 && separated && i >= nextChord) {
      // A single rising, widening chord even when both hands stay together.
      separated = false
      nextChord = i + 7
      for (const [j, degree] of [0, 2, 3, 5].entries()) {
        glass(at + j * .084, bar.amber[degree], (j - 1.5) * .48, .081 - j * .008)
      }
    } else if (chimes.includes(i)) {
      let degree = Math.round((1 - b.y) * 5)
      if (bar.amber[degree] === lastPitch) degree += degree < 5 ? 1 : -1
      lastPitch = bar.amber[degree]
      glass(at, lastPitch, b.x * .8 - .18, .065 + .045 * amberSpeed)
    } else if (i === 29 && i >= nextChord) {
      glass(at, 62, 0, .052)
    }
  }

  function fade() {
    master.gain.setTargetAtTime(0, context.currentTime, .14)
    window.setTimeout(() => void context.close(), 950)
  }
  return { step, fade }
}

export function createDuetAudio() {
  let music: ReturnType<typeof score> | undefined

  function stop() {
    music?.fade()
    music = undefined
  }

  async function play() {
    stop()
    const context = new AudioContext()
    let session
    try {
      session = score(context)
      music = session
      await context.resume()
    } catch (error) {
      if (music === session) music = undefined
      void context.close()
      throw error
    }
  }

  function step(i: number, a: Point, b: Point) {
    music?.step(i, a, b)
  }
  return { play, step, stop }
}
