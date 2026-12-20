const { sin, cos, abs, min, max, floor } = Math
const tau = 2 * Math.PI

function ease(x: number) {
  const t = min(1, max(0, x))
  return t * t * (3 - 2 * t)
}

// Each bird has a permanent seat in the lettering and four independent
// attributes (a–d). Carry those through every turn to preserve neighbours.
export class Choreography {
  x = 0
  y = 0
  bank = 0
  scale = 1
  private time = 0
  private w = 1
  private h = 1
  private tall = 1
  private turn = 0
  private mode: number
  private side: number
  private phase: number

  constructor(seed: number) {
    const n = abs(seed)
    this.mode = floor(n > 0 && n < 1 ? n * 4 : n) % 4
    this.phase = (n * 2.39996323) % tau
    this.side = cos(this.phase) < 0 ? -1 : 1
  }

  begin(time: number, w: number, h: number) {
    this.time = time
    this.w = w
    this.h = h
    this.tall = min(1, 0.58 + (0.47 * w) / h)
    this.turn = time * (1.76 + 0.26 * sin(this.phase)) + this.phase
  }

  arrive(x: number, y: number, a: number, b: number, c: number, d: number) {
    const t = this.time
    const s = this.side
    const u = min(1, max(0, 0.5 + (x / this.w - 0.5) * s))
    // The leading edge lands first. A few late stragglers still trace the
    // original curve after the full name has become legible.
    const late = d * d * d * d
    const start = 0.055 + (1 - u) * 0.46 + 0.16 * c + 0.73 * late * late
    const rest = ease((t - start) / (0.74 + 0.17 * b))
    this.x = x
    this.y = y
    this.scale = 1
    this.bank = 0
    if (rest === 1) return

    // Fold a broad, thin sheet sideways into the wind. As a fold turns
    // edge-on the flock thickens, even though the bird count is constant.
    const along = u + (a - 0.5) * 0.215 + 0.22 * t - 0.11
    const bend = along * 6.6 + 0.99 - 1.44 * t
    const roll = along * 8.1 - 0.57 + t * 0.68
    const lane = (b - 0.5) * 2
    const twist = roll + lane * 0.93
    const depth = lane * sin(twist)
    const edge = lane * cos(twist)
    const lift = sin(bend)
    const plume = 0.095 - 0.038 * lift
    const fringe = (c - 0.5) * (0.028 + 0.12 * late)
    const px = along + 0.057 * sin(roll) + 0.064 * depth + 0.42 * fringe
    const py = 0.341 + this.tall * (0.121 * lift + plume * edge + fringe + 0.022 * sin(1.85 * roll))
    const open = 1 - rest
    this.x += ((0.5 + s * (px - 0.5)) * this.w - x) * open
    this.y += (py * this.h - y) * open - this.h * 0.12 * open * rest * (1 + depth)
    this.bank = s * (0.65 * cos(bend) - 0.53 * depth) * open
    this.scale += open * (0.046 + 0.48 * depth + 0.41 * late)
  }

  pass(x: number, y: number, u: number, a: number, b: number, c: number, d: number) {
    const s = this.side
    const seat = min(1, max(0, 0.5 + s * (u - 0.5)))
    const t = this.time - 0.45 * seat - 0.42 * b
    const soar = ease(t / 1.35) * ease((4.8 - t) / 1.4)
    this.x = x
    this.y = y
    this.scale = 1
    this.bank = 0
    if (soar === 0) return

    const along = 0.62 * seat + 0.38 * a - 0.5
    const lane = 2 * b - 1
    let wake = (d - 0.5) * (0.044 + 0.079 * c)
    const turn = this.turn
    let px: number, py: number, depth: number, bank: number
    switch (this.mode) {
      case 0: {
        // A breaker travels across the bay and curls back over its crest.
        const angle = along * 8.6 - turn + (c - 0.5) * 0.72
        const slope = cos(angle)
        depth = sin(lane * 2.2 + turn) * (0.63 + 0.37 * slope)
        px = along + slope * 0.106 + 0.087 * depth
        py = sin(angle) * (0.15 + 0.047 * depth) + 0.074 * lane * slope
        bank = slope - 0.4 * depth
        break
      }
      case 1: {
        // Two flocks exchange altitude and cross at the waist of a loop.
        const angle = (a - 0.5) * tau + turn + (seat - 0.5)
        const arc = sin(angle)
        depth = cos(angle)
        px = (0.396 + 0.052 * lane) * arc + 0.043 * depth * lane
        py = arc * depth * (0.31 - 0.052 * lane) + 0.045 * cos(turn) * arc
        bank = 1.33 * depth * depth - 0.65
        break
      }
      case 2: {
        // A rising thermal narrows at the base, then spills over the top.
        const angle = along * 10.7 + turn * 1.42 + (c - 0.5) * 0.92
        const rise = cos(angle)
        const radius = 0.33 + along * 0.24 + 0.054 * lane
        depth = sin(angle)
        px = radius * rise + along * 0.16
        py = -0.384 * along + 0.047 * depth - 0.013 * lane
        wake *= 1 - 3 * along * along
        bank = -0.78 * depth + 0.28 * rise
        break
      }
      default: {
        // Split at the centre and bank outwards in mirrored, offset arcs.
        const wing = along < 0 ? -1 : 1
        const angle = 9.3 * abs(along) + turn + wing * 0.43 + 0.64 * lane
        const arc = sin(angle)
        depth = cos(angle)
        px = wing * (0.24 + depth * (0.198 + 0.042 * lane)) + 0.05 * (c - 0.5)
        py = arc * (0.154 + 0.03 * lane) + wing * 0.032 * depth
        bank = wing * arc
      }
    }
    this.x += ((0.5 + s * px) * this.w - x) * soar
    this.y += ((0.389 + this.tall * (py + wake)) * this.h - y) * soar
    this.scale += soar * (0.11 + 0.54 * depth + 0.21 * lane)
    this.bank = s * bank * soar
  }
}
