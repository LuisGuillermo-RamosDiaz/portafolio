// A moving hand splits nearby flights into two banks. The two banks travel
// with the stroke for a moment, then glide back at different rates.
const { min, max, sqrt, exp, sin, cos } = Math

export class Draft {
  private memory: Float32Array
  private x = -1
  private y = -1
  private headingX = 1
  private headingY = 0
  private strength = 0
  private age = 10
  private stepX = 0
  private stepY = 0
  private dt = 0
  private radius = 1
  private speed = 0
  private decay = 1
  private settling = 1
  active = false
  constructor(count: number) {
    this.memory = new Float32Array(count * 4)
  }
  advance(x: number, y: number, dt: number, radius: number) {
    this.dt = dt
    this.radius = radius
    const entered = x >= 0 && this.x < 0
    const dx = x >= 0 && !entered ? x - this.x : 0
    const dy = x >= 0 && !entered ? y - this.y : 0
    const length = Math.hypot(dx, dy)
    this.stepX = dx
    this.stepY = dy
    this.x = x
    this.y = y
    this.age += dt
    this.strength *= exp(-dt * 7)
    if (entered) {
      this.headingX = 0.87
      this.headingY = -0.49
      this.strength = 0.64
      this.age = 0
    } else if (length > 0) {
      const gain = 1 - exp(-length / (radius * 0.21))
      this.headingX += (dx / length - this.headingX) * gain
      this.headingY += (dy / length - this.headingY) * gain
      this.strength += (1 - this.strength) * gain
      this.age = 0
    }
    this.speed = 1 / max(1, length * length)
    this.decay = exp(-dt * 14)
    this.settling = exp(-dt * 8)
    if (this.active && this.age > 1.65) this.memory.fill(0)
    this.active = this.age <= 1.65
  }

  steer(birds: Float32Array, k: number, id: number, time: number) {
    const r = this.radius
    const state = this.memory
    const j = id * 4
    let sx = state[j],
      sy = state[j + 1],
      vx = state[j + 2],
      vy = state[j + 3]
    let tx = 0,
      ty = 0
    if (this.x >= 0 && this.strength > 0.008) {
      const x = birds[k] - this.x,
        y = birds[k + 1] - this.y
      // Closest point on the swept segment keeps fast mouse paths continuous.
      const along = min(1, max(0, -(x * this.stepX + y * this.stepY) * this.speed))
      const u = (x + along * this.stepX) / r,
        v = (y + along * this.stepY) / r
      const d2 = u * u + v * v
      if (d2 < 1) {
        const seed = birds[k + 5] - 0.5
        const hx = this.headingX,
          hy = this.headingY
        const lane = v * hx - u * hy
        const wave = sin(((birds[k] + birds[k + 1] * 0.43) * 7) / r + time * 3.7)
        const side = lane + 0.1 * wave + 0.16 * seed
        const split = side / sqrt(0.022 + side * side)
        const lift = r * this.strength * (1 - d2) ** 2 * (0.88 + 0.68 * seed + 0.15 * wave)
        const follow = 0.28 + 0.16 * cos(time * 4 + lane * 5) + 0.18 * seed
        tx = lift * (hx * follow - hy * split * 0.64)
        ty = lift * (hy * follow + hx * split * 0.64 - 0.2)
      }
    }
    if (!(sx || sy || tx || ty || vx || vy)) return
    // Closed-form critically damped motion stays stable on long frames.
    const rising = tx * tx + ty * ty > sx * sx + sy * sy
    const rate = rising ? 14 : 8
    const decay = rising ? this.decay : this.settling
    const ax = (vx + rate * (sx - tx)) * this.dt
    const ay = (vy + rate * (sy - ty)) * this.dt
    state[j] = sx = tx + (sx - tx + ax) * decay
    state[j + 1] = sy = ty + (sy - ty + ay) * decay
    state[j + 2] = vx = (vx - rate * ax) * decay
    state[j + 3] = vy = (vy - rate * ay) * decay
    birds[k] += sx
    birds[k + 1] += sy
    birds[k + 2] *= 1 + min(0.21, ((Math.abs(vx) + Math.abs(vy)) * 0.055) / r)
    birds[k + 3] += min(0.85, max(-0.85, ((vy - vx * 0.26) * 0.2) / r))
  }
}
