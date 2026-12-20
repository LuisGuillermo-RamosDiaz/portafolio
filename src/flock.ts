import { Choreography } from './choreography'
import { Illumination } from './light'
import { createPainter, stride } from './wings'
import { livePainter } from './renderer'
import { layout, randomSequence, swift } from './formation'
import type { Message } from './keepsake'
import { Draft } from './draft'
import { Current } from './wake'
import { at, type Point } from './gestures'

const tau = 2 * Math.PI
const { sin, cos, min, max, sqrt } = Math
function ramp(x: number) {
  const t = min(1, max(0, x))
  return t * t * (3 - 2 * t)
}

// A small number of close birds cross the plane of the lettering.
// Distant birds stay in loose ribbons that thread through the strokes.
function passingBirds(data: Float32Array, offset: number, w: number, h: number, time: number) {
  const rand = randomSequence()
  const unit = min(w, h * 1.6)
  const count = w < 600 ? 108 : 275
  for (let i = 0; i < count; i++) {
    const stream = i % 3
    const depth = rand() ** 4
    const course = (rand() + time * (0.018 + stream * 0.006 + depth * 0.024)) % 1
    const x = course * 1.2 - 0.1
    const t = x * 5 + time * 0.15 + stream * 2.2
    const y = 0.395 + 0.167 * sin(t) + 0.055 * cos(t * 1.75) + (rand() - 0.5) * (0.1 + depth * 0.48)
    const size = (3.6 + depth * 12 + rand() * 5) * (unit / 1200) ** 0.57
    const k = (offset + i) * stride
    data[k] = x * w
    data[k + 1] = y * h
    data[k + 2] = size * ramp((y - 0.07) * 11)
    data[k + 3] = 0.55 * cos(t) + 0.44 * sin(time * 1.2 + i)
    data[k + 4] = rand() + time * (1.2 + rand() * 0.8)
    data[k + 5] = rand()
  }
  for (let i = 0; i < 9; i++) {
    const course = (rand() + time * (0.053 + rand() * 0.04)) % 1
    const x = course * 1.4 - 0.2
    const angle = course * 5.2 + i
    const size = (18 + rand() * 28) * (unit / 1300) ** 0.58
    const k = (offset + count + i) * stride
    data[k] = x * w
    data[k + 1] = (0.4 + 0.229 * sin(angle) + 0.068 * cos(i + time)) * h
    data[k + 2] = size * (1.2 + 0.32 * sin(angle)) * ramp((data[k + 1] / h - 0.08) * 10)
    data[k + 3] = 0.5 * cos(angle) + 0.3 * sin(i + time * 1.5)
    data[k + 4] = 0.055 + time * 1.24 + 0.17 * sin(time * 6 + i)
    data[k + 5] = 0.65 + 0.32 * cos(time + i)
  }
  return count + 9
}

export function createFlock(
  canvas: HTMLCanvasElement,
  offline = false,
  initialSeed = Math.floor(Math.random() * 0x1000000)
) {
  const light = new Illumination()
  let paint = offline ? createPainter(canvas) : livePainter(canvas)
  let width = 1,
    height = 1
  let target: ReturnType<typeof layout>
  let birds: Float32Array
  let seeds: Float32Array
  let scatter: Float32Array
  let clock = 0
  let launch = -10
  let entrance = -10
  let sequence = initialSeed
  let flightSeed = sequence
  let pattern = new Choreography(flightSeed)
  let previous = 0
  let frame = 0
  let paused = false
  let pointerX = -1000,
    pointerY = -1000
  let intensity = 1
  let draft: Draft
  let caption = 0,
    halfWidth = 0,
    halfHeight = 0
  let flowTime = 0
  let emblem = new Float32Array(0)
  let trace: Point[] | undefined
  let gesture = new Float32Array(0)
  let turning = 0,
    lastX = -1,
    lastY = -1,
    activeUntil = -1
  let wind = new Current()

  function lift(dt: number) {
    if (!dt || offline) return
    draft.advance(pointerX, pointerY, dt, min(width * 0.18, height * 0.14))
    if (pointerX >= 0 && lastX >= 0) {
      const dx = (pointerX - lastX) / width,
        dy = (pointerY - lastY) / height
      const length = Math.hypot(dx, dy)
      const speed = Math.min(0.075, length)
      if (speed > 0.0008) {
        const norm = 1 / length
        const vx = dx * norm,
          vy = dy * norm
        for (const s of [-1, 1]) {
          wind.turn(
            pointerX / width + s * vy * 0.05,
            pointerY / height - s * vx * 0.05,
            vx * speed * 2.1,
            vy * speed * 2.1,
            s * speed * 0.93
          )
        }
        turning += speed * (vx + vy * 2)
        activeUntil = clock + 2.4
      }
    }
    lastX = pointerX
    lastY = pointerY
    if (activeUntil > clock) {
      flowTime += dt
      while (flowTime >= 1 / 60) {
        wind.step()
        flowTime -= 1 / 60
      }
    }
  }

  function shape(points: Point[]) {
    // Allocate a ribbon along the visitor's actual score. Broaden pauses
    // into turning circles so a stationary hand never produces a solid dot.
    const xs = points.map((p) => p.x),
      ys = points.map((p) => p.y)
    const x0 = min(...xs),
      x1 = max(...xs),
      y0 = min(...ys),
      y1 = max(...ys)
    const scale = min(3.5, 0.88 / Math.max(0.07, x1 - x0), 0.695 / Math.max(0.07, y1 - y0))
    const offsets = new Float32Array(target.count * 2)
    for (let i = 0; i < target.count; i++) {
      const k = i * stride
      const u = seeds[k]
      const { x, y } = at(points, u)
      const next = at(points, Math.min(1, u + 0.014))
      const radius = 0.009 + 0.055 / (1 + Math.hypot(x - next.x, y - next.y) * scale * 120)
      const spread = radius * sqrt(seeds[k + 1])
      const theta = seeds[k + 2] * tau
      offsets[i * 2] = (x - 0.5 * (x0 + x1)) * scale + spread * cos(theta)
      offsets[i * 2 + 1] = (y - 0.5 * (y0 + y1)) * scale + spread * sin(theta)
    }
    return offsets
  }

  function render(dt: number) {
    const { points, count, span } = target
    const w = width,
      h = height
    const time = clock
    const elapsed = time - launch
    const radius = min(w * 0.17, h * 0.14)
    const recover = Math.exp(-dt * 3.8)
    const flight = elapsed < 5.7
    lift(dt)
    const windy = activeUntil > time
    const settling = activeUntil + 1.8 > time && activeUntil > 0
    const force = dt * 35 * ramp((activeUntil - time) * 2)
    const arrival = time - entrance
    const entering = arrival < 2.5
    if (entering || flight) pattern.begin(entering ? arrival : elapsed, w, h)
    if (flight && !trace && emblem.length < count * 2) emblem = swift(count)
    if (flight && trace && gesture.length !== count * 2) gesture = shape(trace)
    const mark = trace ? gesture : emblem
    const spread = min(w * 0.86, h * 0.91)
    const flap = sin(elapsed * 5.4 - 1.1)
    const yaw = (elapsed - 2.72) * 0.25
    const driftX = w * 0.5 + yaw * spread * 0.4
    const breeze = span * 0.3
    for (let i = 0; i < count; i++) {
      const p = i * 2,
        k = i * stride
      const a = seeds[k],
        b = seeds[k + 1],
        c = seeds[k + 2],
        d = seeds[k + 3]
      const u = points[p] / w
      const beat = a * tau + time * (0.7 + c)
      const drift = u * 12 + time * 1.26
      let x = points[p] + breeze * (cos(beat) + 0.45 * cos(drift))
      const sway = sin(beat)
      let y = points[p + 1] + breeze * (sway + 0.65 * sin(drift))
      let size = seeds[k + 5]
      let bank = sway * 0.5 + (c - 0.5) * 1.5
      if (entering || flight) {
        if (entering) pattern.arrive(x, y, a, b, c, d)
        else pattern.pass(x, y, u, a, b, c, d)
        x = pattern.x
        y = pattern.y
        size *= pattern.scale
        bank += pattern.bank
      }
      if (flight) {
        // Each wing flexes from the shoulder, out to the tips. A few strays
        // lag behind so the figure never completely loses its fringes.
        const reveal = ramp((elapsed - 1.32 - c * 0.29) / 0.87) * ramp((4.12 - elapsed - a * 0.28) / 0.91)
        const join = reveal * (1 - 0.72 * d ** 22)
        const ex = mark[p]
        const ey = mark[p + 1]
        const bend = trace ? 0 : max(0, Math.abs(ex) - 0.085) ** 1.5 * (ey < 0.02 ? 1 : 0)
        const scale = spread * (0.92 + yaw)
        const markX = driftX + scale * (ex + 0.055 * bend * flap - yaw * ey)
        const markY = h * 0.415 + scale * (ey + 0.56 * bend * flap + yaw * ex + 0.024 * flap)
        x += (markX - x) * join
        y += (markY - y) * join
        size += (span * (0.64 + b) - size) * join
      }

      if (settling) {
        let sx = scatter[p] * recover,
          sy = scatter[p + 1] * recover
        if (windy) {
          const px = (x + sx) / w,
            py = (y + sy) / h
          const factor = (0.6 + 0.8 * c) * force
          sx += factor * w * wind.horizontal(px, py)
          sy += factor * h * wind.vertical(px, py)
        }
        scatter[p] = sx
        scatter[p + 1] = sy
        x += sx
        y += sy
        size += min(0.35, ((Math.abs(sx) + Math.abs(sy)) * 0.5) / radius) * span
        bank += sy / radius
      }
      birds[k] = x
      birds[k + 1] = y
      birds[k + 2] = size
      birds[k + 3] = bank
      birds[k + 4] = d + time * (1.65 + a * 1.22)
      birds[k + 5] = c
    }
    const extras = passingBirds(birds, count, w, h, time)
    const guard =
      offline || !halfWidth ? 0 : min(1, max(ramp((0.6 - elapsed) / 0.6), ramp((elapsed - 4.65) / 0.38)))
    for (let i = 0; i < count + extras; i++) {
      const k = i * stride
      if (draft.active && dt) draft.steer(birds, k, i, time)
      birds[k + 6] = light.shade(birds[k] / w, birds[k + 1] / h, birds[k + 5])
      if (i >= count && !offline && !flight) {
        const dx = max(0, Math.abs(birds[k] - w / 2) - min(w * 0.4, 225))
        const dy = max(0, Math.abs(birds[k + 1] - h * 0.7) - min(30, h * 0.041))
        birds[k + 2] *= ramp((dx * dx + dy * dy) / (18 + birds[k + 2]) ** 2)
      }
      // Protect the actual line of text, including translated gesture hints.
      if (guard && Math.abs(birds[k + 1] - caption) < halfHeight + 54) {
        const dx = max(0, Math.abs(birds[k] - w / 2) - halfWidth)
        const dy = max(0, Math.abs(birds[k + 1] - caption) - halfHeight)
        const gap = (dx * dx + dy * dy) / (13 + birds[k + 2] * 0.8) ** 2
        if (gap < 1) birds[k + 2] *= 1 - guard * (1 - ramp(gap))
      }
    }
    paint(birds, count + extras, w, h)
    if (!offline) {
      canvas.classList.toggle('flying', flight && elapsed < 5.03)
      canvas.classList.toggle('entering', entering && arrival < 0.98)
    }
  }

  function animate(now: number) {
    frame = 0
    if (paused || document.hidden || !intensity) return
    // Skip work a slow painter cannot present. Form, pause and layout
    // requests still always enqueue their last complete frame.
    if (now - previous >= 1000 / (width < 600 ? 40 : 60) - 1 && (!paint.busy?.() || now - previous >= 66)) {
      const dt = min(0.067, (now - previous) / 1000) * intensity
      clock += dt
      previous = now
      render(dt)
    }
    frame = requestAnimationFrame(animate)
  }

  function start() {
    if (!offline && !frame && target) frame = requestAnimationFrame(animate)
  }

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    cancelAnimationFrame(frame)
    frame = 0
  })
  canvas.addEventListener('webglcontextrestored', () => {
    paint = createPainter(canvas)
    render(0)
    start()
  })
  if (!offline) document.addEventListener('visibilitychange', start)

  return {
    get seed() {
      return flightSeed
    },
    light(pixels: Uint8Array) {
      light.update(pixels)
      if (!intensity && target) render(0)
      return light
    },
    form(message: Message) {
      width = offline ? canvas.width : canvas.clientWidth
      height = offline ? canvas.height : canvas.clientHeight
      const ratio = offline ? 1 : min(2.5, max(1.25, window.devicePixelRatio), sqrt(4900000 / (width * height)))
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      target = layout(message, width, height)
      draft = new Draft(target.count + 360)
      birds = new Float32Array((target.count + 360) * stride)
      scatter = new Float32Array(target.count * 2)
      seeds = new Float32Array(target.count * stride)
      const rand = randomSequence()
      for (let k = 0; k < seeds.length; k += stride) {
        for (let j = 0; j < 4; j++) seeds[k + j] = rand()
        rand() // Keep the original deterministic formation sequence.
        seeds[k + 5] = target.span * (0.57 + seeds[k + 1] * 0.8 + 0.67 * seeds[k + 3] ** 9)
      }
      render(0)
      start()
      return target.bottom
    },
    protect(top: number, w: number, h: number) {
      caption = top + h / 2
      halfWidth = w / 2 + 5
      halfHeight = h / 2 + 2
      if (!w) halfWidth = 0
      if (!intensity && target) render(0)
    },
    enter() {
      if (intensity && !offline) entrance = clock
    },
    fly(arrival = false) {
      if (!intensity) return
      if (!arrival && clock - launch < 5.4) return
      entrance = -10
      flightSeed = ++sequence + Math.abs(turning % 1)
      pattern = new Choreography(flightSeed)
      if (arrival) trace = undefined
      launch = clock - (arrival ? 3.74 : 0)
      canvas.classList.add('flying')
      render(0)
      pointerX = -1000
    },
    strike(x: number) {
      if (!intensity || !target) return
      // A downdraft rolls outward on both sides of the channel.
      for (const sign of [-1, 1]) {
        wind.turn(x + 0.064 * sign, 0.392, sign * 1.17, 0.62, sign * 0.42)
        wind.turn(x + 0.05 * sign, 0.512, sign * 0.55, 0.48, sign * 0.21)
      }
      turning += x * 1.9
      activeUntil = clock + 1.84
    },
    carry(points: Point[]) {
      trace = points.length ? points : undefined
      gesture = new Float32Array(0)
      launch = -10
      entrance = -10
    },
    point(x: number, y: number) {
      pointerX = x
      pointerY = y
    },
    setSpeed(speed: number) {
      intensity = speed
      if (!speed && target) {
        entrance = launch = -10
        pointerX = lastX = -1
        draft = new Draft(target.count + 360)
        scatter.fill(0)
        activeUntil = -1
        wind = new Current()
        render(0)
      }
      start()
    },
    sample(time: number) {
      clock = time
      launch = 0.8
      render(0)
    },
    pause(value: boolean) {
      paused = value
      start()
    },
  }
}
