import { samples, clamp, type Point } from './gestures'

// Two moving wakes share a velocity grid. Velocity is transported by the
// previous field, so a turn changes the path of later threads from either pen.
const grid = 72
const cells = grid * grid
const { min, max, sin, cos, sqrt, floor } = Math

function read(field: Float32Array, x: number, y: number) {
  const u = min(grid - 1.001, max(0,x))
  const v = min(grid - 1.001, max(0,y))
  const index = floor(v) * grid + floor(u)
  const a = u - floor(u), b = v - floor(v)
  return (1-b) * (field[index] * (1-a) + field[index+1] * a)
    + b * (field[index+grid] * (1-a) + field[index+grid+1] * a)
}

export class Current {
  horizontal(x:number,y:number) { return read(this.x,x*grid,y*grid) / grid }
  vertical(x:number,y:number) { return read(this.y,x*grid,y*grid) / grid }
  x = new Float32Array(cells)
  y = new Float32Array(cells)
  scratchX = new Float32Array(cells)
  scratchY = new Float32Array(cells)
  pressure = new Float32Array(cells)
  divergence = new Float32Array(cells)

  step() {
    for (let i = grid + 1; i < cells - grid - 1; i++) {
      const x = i % grid - this.x[i]
      const y = floor(i / grid) - this.y[i]
      this.scratchX[i] = read(this.x,x,y) * .974
      this.scratchY[i] = read(this.y,x,y) * .974
    }
    const oldX = this.x, oldY = this.y
    this.x = this.scratchX
    this.y = this.scratchY
    this.scratchX = oldX
    this.scratchY = oldY
    for (let i = grid+1; i < cells-grid-1; i++) {
      this.divergence[i] = .5 * (this.x[i+1] - this.x[i-1] + this.y[i+grid] - this.y[i-grid])
    }
    const p = this.pressure
    for (let pass = 0; pass < 5; pass++) {
      for (let i = grid+1; i < cells-grid-1; i++) {
        p[i] = .25 * (p[i-1] + p[i+1] + p[i-grid] + p[i+grid] - this.divergence[i])
      }
    }
    for (let i = grid+1; i < cells-grid-1; i++) {
      this.x[i] -= .5 * (p[i+1] - p[i-1])
      this.y[i] -= .5 * (p[i+grid] - p[i-grid])
    }
  }

  turn(px:number, py:number, dx:number, dy:number, spin:number) {
    const cx = px * grid, cy = py * grid
    for (let y = max(1,floor(cy)-15); y <= min(grid-2,cy+15); y++) {
      for (let x = max(1,floor(cx)-15); x <= min(grid-2,cx+15); x++) {
        const u = x-cx, v = y-cy
        const falloff = Math.exp(-(u*u + v*v) / 24)
        const index = y*grid+x
        this.x[index] += (dx - spin * v) * falloff
        this.y[index] += (dy + spin * u) * falloff
      }
    }
  }
}

const inks = [
  ['#155bfd','#197bff','#308eff','#70eaff','#b4ffff','#cad6ff'],
  ['#ea360f','#fa4613','#ff6310','#ffab45','#ffc784','#ffe7bf']
]
const layers = 6
const perLayer = 145
const count = perLayer * layers
const pi2 = Math.PI * 2

class Wing {
  x = new Float32Array(count)
  y = new Float32Array(count)
  vx = new Float32Array(count)
  vy = new Float32Array(count)
  age = new Int16Array(count).fill(-1)
  last?: Point
  angle = 0
  seed: number
  constructor(readonly side: number) {
    this.seed = side ? 7319 : 18319
  }

  rand() {
    this.seed = Math.imul(1664525,this.seed) + 1013904223 | 0
    return (this.seed >>> 0) / 4294967296
  }

  move(field: Current, point: Point, frame: number, contact:number) {
    const prev = this.last ?? point
    const dx = point.x - prev.x, dy = point.y - prev.y
    const speed = Math.min(.035,Math.hypot(dx,dy))
    const side = this.side ? 1 : -1
    if (speed > .0001) this.angle = Math.atan2(dy,dx)
    else this.angle += side * .045
    this.last = point
    const ax = cos(this.angle), ay = sin(this.angle)
    const curl = .066 + speed * 1.6 + contact * .052
    for (const sign of [-1,1]) {
      const offset = sign * (.042 + .018 * sin(frame*.12))
      field.turn(point.x + ay*offset,point.y - ax*offset,
        ax*speed*9,ay*speed*9,sign*curl)
    }
    const span = .028 + .048 * (.5+.5*cos(frame*.135+side)) + speed * 1.32
    // The wing tips shed a continuous sheet of filaments. Threads which
    // entered a few frames apart can end up on opposite sides of a vortex.
    for (let j = 0; j < 31; j++) {
      const i = (frame * 31 + j) * 239 % count
      const t = 2 * this.rand() - 1
      const along = t * span
      const lift = .023 * cos(t*3 + frame*.095) + .002 * this.rand()
      this.x[i] = point.x + ay*along + ax*lift
      this.y[i] = point.y - ax*along + ay*lift
      const angle = this.angle + 1.5 * t + contact * this.rand() * pi2
      const kick = (.004 + speed * .20 + .009 * contact) * (.84 + .21 * this.rand())
      this.vx[i] = cos(angle) * kick
      this.vy[i] = sin(angle) * kick
      this.age[i] = 0
    }
  }

  paint(ctx:CanvasRenderingContext2D, field:Current, w:number, h:number, frame:number) {
    const unit = min(w,h)
    for (let l = 0; l < layers; l++) {
      ctx.strokeStyle = inks[this.side][l]
      ctx.lineWidth = (l < 2 ? .0016 : .00065) * unit
      ctx.globalAlpha = l < 2 ? .113 : l < 4 ? .127 : .09
      ctx.beginPath()
      for (let j = 0; j < perLayer; j++) {
        const i = l * perLayer + j
        const x = this.x[i], y = this.y[i]
        if (this.age[i] < 0 || this.age[i]++ > 35) continue
        const vx = this.vx[i], vy = this.vy[i]
        const currentX = read(field.x,x*grid,y*grid) / grid
        const currentY = read(field.y,x*grid,y*grid) / grid
        const spin = .08 * sin(i*42 + frame * .06)
        this.vx[i] = .80*vx + .18*currentX - spin*vy
        this.vy[i] = .80*vy + .18*currentY + spin*vx
        this.x[i] += this.vx[i]
        this.y[i] += this.vy[i]
        ctx.moveTo(x*w,y*h)
        ctx.lineTo(this.x[i]*w,this.y[i]*h)
      }
      ctx.stroke()
      ctx.fillStyle = ctx.strokeStyle
      ctx.beginPath()
      for (let j = 0; j < 10; j++) {
        const i = l*perLayer + floor(this.rand()*perLayer)
        if (this.age[i] < 0) continue
        const x = this.x[i] * w, y = this.y[i] * h
        const r = unit * .0012 * this.rand()
        ctx.moveTo(x+r,y)
        ctx.arc(x,y,r,0,pi2)
      }
      ctx.fill()
    }
  }
}

export const steps = 192

// Use only points known at the current beat. A saved replay and a live
// performance have identical inputs even when their display rates differ.
function position(points:Point[], frame:number) {
  const size = steps / samples
  const i = floor(frame / size)
  const t = ((frame % size) + 1) / size
  const a = points[max(0,i-1)], b = points[i]
  return { x: .112 + .776 * (a.x + (b.x-a.x)*t), y: .112 + .776 * (a.y + (b.y-a.y)*t) }
}

export function wake(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d', { alpha:false, willReadFrequently:true })!
  const w = canvas.width, h = canvas.height
  const field = new Current()
  const wings = [new Wing(0), new Wing(1)]
  let frame = 0
  ctx.fillStyle = '#030610'
  ctx.fillRect(0,0,w,h)

  return {
    get frame() { return frame },
    wings,
    draw(a: Point[], b: Point[], until: number) {
      while (frame < until) {
        const pa = position(a,frame)
        const pb = position(b,frame)
        const dx = pa.x - pb.x, dy = pa.y - pb.y
        const contact = clamp(1 - sqrt(dx*dx + dy*dy) / .16)
        field.step()
        wings[0].move(field,pa,frame,contact)
        wings[1].move(field,pb,frame,contact)
        if (frame % 16 === 0) {
          ctx.globalCompositeOperation = 'source-over'
          ctx.fillStyle = '#030610'
          ctx.globalAlpha = .045
          ctx.fillRect(0,0,w,h)
        }
        ctx.globalCompositeOperation = 'lighter'
        for (const wing of wings) wing.paint(ctx,field,w,h,frame)
        frame++
      }
    }
  }
}
