type Point = [seconds: number, gain: number, lowPassHz: number]

const between = (min: number, max: number) => min + Math.random() * (max - min)

// Correlated bands give breaking water a low, dense body and a fine spray.
// Continue through the seam so even the slowest band wraps without a click.
function makeNoise(context: AudioContext) {
  const rate = context.sampleRate
  const buffer = context.createBuffer(1, rate * 11, rate)
  const data = buffer.getChannelData(0)
  const coefficient = (hz: number) => 1 - Math.exp(-2 * Math.PI * hz / rate)
  const low = coefficient(52)
  const mid = coefficient(420)
  const high = coefficient(3400)
  let rumble = 0, surf = 0, spray = 0
  const seam = Math.round(rate * .05)
  for (let i = 0; i < data.length + seam; i++) {
    const white = Math.random() * 2 - 1
    rumble += low * (white - rumble)
    surf += mid * (white - surf)
    spray += high * (white - spray)
    const sample = 1.5 * rumble + .52 * surf + .17 * spray + .05 * white
    if (i < data.length) {
      data[i] = sample
    } else {
      const j = i - data.length
      data[j] = sample + (data[j] - sample) * j / seam
    }
  }
  return buffer
}

function createCoast(context: AudioContext) {
  const noise = makeNoise(context)
  const output = context.createGain()
  output.gain.value = 0
  output.connect(context.destination)

  // One envelope steers both intensity and brightness. Filtering before
  // panning keeps each source mono until its final placement on the beach.
  function layer(start: number, floor: number, from: number, to: number, points: Point[]) {
    const source = context.createBufferSource()
    source.buffer = noise
    source.loop = true
    source.playbackRate.value = between(.84, 1.14)
    const highPass = context.createBiquadFilter()
    highPass.type = 'highpass'
    highPass.frequency.value = floor
    const lowPass = context.createBiquadFilter()
    const level = context.createGain()
    const position = context.createStereoPanner()
    source.connect(highPass).connect(lowPass).connect(level).connect(position).connect(output)
    const [duration] = points[points.length - 1]
    position.pan.setValueAtTime(from, start)
    if (duration) position.pan.linearRampToValueAtTime(to, start + duration)
    for (const [time, gain, hz] of points) {
      if (time === 0) {
        level.gain.setValueAtTime(gain, start)
        lowPass.frequency.setValueAtTime(hz, start)
      } else {
        level.gain.linearRampToValueAtTime(gain, start + time)
        lowPass.frequency.exponentialRampToValueAtTime(hz, start + time)
      }
    }
    source.start(start, between(0, noise.duration))
    if (duration) source.stop(start + duration)
  }

  // Two wide, distant washes stay behind the nearer rolling breakers.
  for (const side of [-.78, .78]) {
    layer(context.currentTime, 62, side, side, [[0, .15, 1040]])
  }

  function breaker(start: number) {
    const direction = Math.random() < .5 ? -1 : 1
    const crest = between(.9, 2.1)
    const strength = between(.26, .43)
    for (const side of [-direction, direction]) {
      const time = start + (side === direction ? between(.24, .85) : 0)
      const peak = strength * between(.77, 1)
      const foam = peak * between(.53, .82)
      const tail = between(4.2, 7.3)
      layer(time, 43, side * .65, side * .26, [
        [0, 0, 220], [crest * .72, peak * .65, 390], [crest, peak, 930],
        [crest + .32, peak * .83, 720], [crest + 1.7, peak * .45, 430],
        [crest + tail, 0, 210],
      ])
      // The foam breaks in small bursts and thins as the water recedes.
      const bubbles: Point[] = [[0, 0, 1300]]
      for (let t = .09; t < tail - .2; t += between(.06, .23)) {
        const intensity = Math.sqrt(1 - t / tail) * between(.55, 1)
        bubbles.push([t, foam * intensity, 1800 + intensity * between(3200, 6500)])
      }
      bubbles.push([tail, 0, 1800])
      layer(time + crest - .08, 590, side * .36, side * .95, bubbles)
    }
  }

  let nextFlight = 0
  function pass() {
    const start = context.currentTime
    if (document.hidden || start < nextFlight) return
    nextFlight = start + 1.25
    const side = Math.random() < .5 ? -1 : 1
    layer(start, 115, -side, side, [
      [0, 0, 380], [.24, .1, 730], [.56, .18, 1060], [1.45, 0, 320],
    ])
    for (let bird = 0; bird < 6; bird++) {
      const beats: Point[] = [[0, 0, 1100]]
      const period = between(.115, .21)
      const proximity = bird === 0 ? .52 : between(.11, .24)
      let t = 0
      for (let i = 0; i < 7; i++) {
        const stroke = period * between(.92, 1.12)
        const force = proximity * Math.sin((i + 1) * Math.PI / 8) * between(.66, 1)
        // A fast downstroke followed by a softer, brighter return.
        beats.push(
          [t + .022, force, between(2800, 4100)], [t + .057, force * .16, 1600],
          [t + stroke * .68, force * .39, 5200], [t + stroke, 0, 1200],
        )
        t += stroke
      }
      layer(start + between(0, .47), between(260, 650), -.93 * side, .93 * side, beats)
    }
  }

  function thunder(x:number) {
    if (document.hidden) return
    const pan=2*x-1
    const arrival=context.currentTime+.31
    layer(arrival,29,pan,pan*.16,[
      [0,0,960],[.025,.65,1700],[.15,.3,470],[.34,.84,210],
      [.6,.46,180],[1.25,.54,138],[2.5,.24,94],[4.6,0,80]
    ])
    layer(arrival+.17,52,pan,-pan*.72,[
      [0,0,480],[.1,.34,360],[.51,.29,260],[1.4,.15,150],[3.1,0,98]
    ])
  }

  let timer: number
  let next = context.currentTime
  function schedule() {
    if (next <= context.currentTime + .65) {
      next = Math.max(next, context.currentTime + .02)
      breaker(next)
      next += between(4.4, 7.6)
    }
    timer = window.setTimeout(schedule, (next - context.currentTime - .6) * 1000)
  }

  function visibility() {
    window.clearTimeout(timer)
    if (document.hidden) {
      output.gain.cancelScheduledValues(context.currentTime)
      output.gain.value = 0
      return context.suspend()
    }
    output.gain.setTargetAtTime(1, context.currentTime, .18)
    schedule()
    return context.resume()
  }
  document.addEventListener('visibilitychange', visibility)

  function stop() {
    document.removeEventListener('visibilitychange', visibility)
    window.clearTimeout(timer)
    output.gain.setTargetAtTime(0, context.currentTime, .018)
    window.setTimeout(() => void context.close(), 130)
  }
  return { pass, visibility, stop, thunder }
}

let coast: ReturnType<typeof createCoast> | undefined

export async function setSound(on: boolean): Promise<void> {
  if (!on) {
    coast?.stop()
    coast = undefined
    return
  }
  if (coast) return
  const context = new AudioContext()
  let scene
  try {
    scene = createCoast(context)
    coast = scene
    await scene.visibility()
  } catch (error) {
    if (coast === scene) coast = undefined
    if (scene) scene.stop()
    else void context.close()
    throw error
  }
}

export function thunder(x:number):void { coast?.thunder(x) }

export function flyBy(): void {
  coast?.pass()
}
