// Moving wings and the pointer share a velocity grid. Velocity is transported by the
// previous field, so a turn changes the path of later birds across the flock.
const grid = 72
const cells = grid * grid
const { min, max, floor } = Math

function read(field: Float32Array, x: number, y: number) {
  const u = min(grid - 1.001, max(0, x))
  const v = min(grid - 1.001, max(0, y))
  const index = floor(v) * grid + floor(u)
  const a = u - floor(u),
    b = v - floor(v)
  return (
    (1 - b) * (field[index] * (1 - a) + field[index + 1] * a) +
    b * (field[index + grid] * (1 - a) + field[index + grid + 1] * a)
  )
}

export class Current {
  horizontal(x: number, y: number) {
    return read(this.x, x * grid, y * grid) / grid
  }
  vertical(x: number, y: number) {
    return read(this.y, x * grid, y * grid) / grid
  }
  x = new Float32Array(cells)
  y = new Float32Array(cells)
  scratchX = new Float32Array(cells)
  scratchY = new Float32Array(cells)
  pressure = new Float32Array(cells)
  divergence = new Float32Array(cells)

  step() {
    for (let i = grid + 1; i < cells - grid - 1; i++) {
      const x = (i % grid) - this.x[i]
      const y = floor(i / grid) - this.y[i]
      this.scratchX[i] = read(this.x, x, y) * 0.974
      this.scratchY[i] = read(this.y, x, y) * 0.974
    }
    const oldX = this.x,
      oldY = this.y
    this.x = this.scratchX
    this.y = this.scratchY
    this.scratchX = oldX
    this.scratchY = oldY
    for (let i = grid + 1; i < cells - grid - 1; i++) {
      this.divergence[i] = 0.5 * (this.x[i + 1] - this.x[i - 1] + this.y[i + grid] - this.y[i - grid])
    }
    const p = this.pressure
    for (let pass = 0; pass < 5; pass++) {
      for (let i = grid + 1; i < cells - grid - 1; i++) {
        p[i] = 0.25 * (p[i - 1] + p[i + 1] + p[i - grid] + p[i + grid] - this.divergence[i])
      }
    }
    for (let i = grid + 1; i < cells - grid - 1; i++) {
      this.x[i] -= 0.5 * (p[i + 1] - p[i - 1])
      this.y[i] -= 0.5 * (p[i + grid] - p[i - grid])
    }
  }

  turn(px: number, py: number, dx: number, dy: number, spin: number) {
    const cx = px * grid,
      cy = py * grid
    for (let y = max(1, floor(cy) - 15); y <= min(grid - 2, cy + 15); y++) {
      for (let x = max(1, floor(cx) - 15); x <= min(grid - 2, cx + 15); x++) {
        const u = x - cx,
          v = y - cy
        const falloff = Math.exp(-(u * u + v * v) / 24)
        const index = y * grid + x
        this.x[index] += (dx - spin * v) * falloff
        this.y[index] += (dy + spin * u) * falloff
      }
    }
  }
}
