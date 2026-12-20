import { harbor } from './harbor'
import { clamp, at, type Point } from './gestures'
import { type Sky } from './bay'

// Subdivide a discharge in its own frame. A fork inherits direction,
// remaining length and charge from the point where its parent split.
function discharge(points: Point[], seed: number, w: number, h: number) {
  const rand = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) | 0
    return (seed >>> 0) / 4294967296
  }
  const branches = [new Path2D(), new Path2D(), new Path2D()]
  function split(x: number, y: number, u: number, v: number, level: number, energy: number) {
    const dx = u - x,
      dy = v - y
    if (level === 0 || dx * dx + dy * dy < 3) {
      const path = branches[energy]
      path.moveTo(x, y)
      path.lineTo(u, v)
      return
    }
    const bend = (rand() - 0.5) * 0.57
    const mx = (x + u) / 2 + dy * bend
    const my = (y + v) / 2 - dx * bend
    if (energy > 0 && level >= 3 && rand() < 0.26) {
      const tilt = (rand() > 0.5 ? 1 : -1) * (0.38 + rand() * 0.7)
      const reach = 0.26 + 0.6 * rand()
      split(mx, my, mx + reach * dx + tilt * dy, my + reach * dy - tilt * dx, level - 1, energy - 1)
    }
    split(x, y, mx, my, level - 1, energy)
    split(mx, my, u, v, level - 1, energy)
  }
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i]
    split(a.x * w, a.y * h, b.x * w, b.y * h, 8, 2)
  }
  return branches
}

export function weather(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  let cached: Path2D[] = []
  let last = -1
  const { sin, cos, exp } = Math
  function burst(s: Sky, energy: number, points: Point[]) {
    const w = canvas.width,
      h = canvas.height
    const seed = 97 + Math.floor(19373 * s.boltX) + points.length * 7
    if (seed !== last || points.length > 2) {
      const landing = Math.min(0.83, Math.max(0.18, s.boltX))
      const path =
        points.length > 1
          ? points
          : [
              { x: landing - 0.075, y: 0.142 },
              { x: landing, y: 0.847 },
            ]
      cached = discharge(path, seed, w, h)
      last = seed
    }
    ctx.save()
    ctx.lineCap = 'round'
    ctx.globalCompositeOperation = 'lighter'
    for (const [width, opacity, color, layer] of [
      [32, 0.042, '#589dff', 2],
      [12, 0.108, '#6bbaff', 2],
      [5, 0.26, '#87c5ff', 2],
      [0.55, 0.49, '#94caff', 0],
      [0.97, 0.89, '#cde8ff', 1],
      [1.65, 1, '#f4fcff', 2],
    ] as const) {
      ctx.globalAlpha = clamp(energy * opacity)
      ctx.strokeStyle = color
      ctx.lineWidth = Math.max(0.6, (width * h) / 885)
      ctx.stroke(cached[layer])
    }
    ctx.restore()
  }

  function shower(s: Sky) {
    const w = canvas.width,
      h = canvas.height
    const t = s.time
    const gust = 0.16 + 0.125 * sin(t * 1.41) + 0.068 * cos(t * 0.82)
    const layers = 3
    for (let l = 0; l < layers; l++) {
      ctx.beginPath()
      const speed = 0.71 + 0.39 * l
      const length = (0.012 + 0.012 * l) * h
      for (let i = 0; i < Math.min(1250, w * 0.79) / (1 + l * 2); i++) {
        const y = (((i * 0.5467732 + t * (speed + 0.18 * sin(i * 51))) % 1.15) - 0.07) * h
        const x = ((i * 0.713587 + sin(i * 0.7) + t * 0.12 + 5) % 1) * (w + 0.52 * h) + gust * (y - h) - 0.1 * h
        ctx.moveTo(x, y)
        ctx.lineTo(x + gust * length, y + length)
      }
      ctx.strokeStyle = 'rgba(191,224,250,' + s.storm * (0.106 - 0.016 * l) + ')'
      ctx.lineWidth = ((0.56 + 0.375 * l) * h) / 947
      ctx.stroke()
    }
  }

  function meteor(a: Point, b: Point, strength: number, width: number) {
    const w = canvas.width,
      h = canvas.height
    const g = ctx.createLinearGradient(a.x * w, a.y * h, b.x * w, b.y * h)
    g.addColorStop(0, '#90caff00')
    g.addColorStop(0.7, '#89d9ff88')
    g.addColorStop(1, '#fffef6')
    ctx.strokeStyle = g
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.moveTo(a.x * w, a.y * h)
    ctx.lineTo(b.x * w, b.y * h)
    ctx.globalAlpha = clamp(strength)
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  function trail(s: Sky, points: Point[], progress: number) {
    if (progress >= 1.6 || points.length < 2) return
    const h = canvas.height,
      w = canvas.width
    const strength = clamp((1.6 - progress) / 0.6)
    const count = Math.max(2, Math.ceil(clamp(progress) * 94))
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    for (let i = 0; i < count; i++) {
      const a = at(points, i / 94)
      const d = progress - i / 94
      const v = exp(-d * 2.5)
      ctx.globalAlpha = strength * (0.08 + 0.35 * v)
      const twist = sin(i * 0.127 + d * 2.56 + s.time * 0.7)
      const y = h * (a.y - 0.012 * d)
      const x = w * a.x
      const len = (0.046 + 0.06 * twist * twist) * h
      const glow = ctx.createLinearGradient(x, y, x, y - len)
      glow.addColorStop(0, s.dark > 0.5 ? '#7dffe4' : '#ffedac')
      glow.addColorStop(0.29, s.dark > 0.5 ? '#3aefff65' : '#ffbd7456')
      glow.addColorStop(1, '#617bff00')
      ctx.fillStyle = glow
      ctx.save()
      ctx.translate(x, y)
      ctx.transform(1, 0, 0.15 * twist, 1, 0, 0)
      ctx.translate(-x, -y)
      ctx.fillRect(x, y - len, h * (0.003 + 0.009 * v), len)
      ctx.restore()
      ctx.fillStyle = '#fff9d8'
      for (let j = 0; j < 5; j++) {
        ctx.beginPath()
        ctx.arc(
          x + sin(i * j * 42.6 + d) * h * d * 0.058,
          y + cos(i + j * 49) * h * d * 0.037,
          h * (0.00045 + 0.0012 * v),
          0,
          6.29
        )
        ctx.fill()
      }
    }
    ctx.restore()
  }

  let clearAll = true
  return (s: Sky, points: Point[] = [], progress = 2, still = false) => {
    // On fair days only the harbor changes on this layer. Clear the
    // entire surface once when the last trail or weather system leaves.
    const full = s.storm > 0.012 || s.dark > 0.28 || (points.length > 1 && progress < 2)
    const y = full || clearAll ? 0 : Math.floor(canvas.height * 0.62)
    ctx.clearRect(0, y, canvas.width, canvas.height - y)
    clearAll = full
    harbor(ctx,s,still)
    if (s.storm > 0.012) {
      if (!still) shower(s)
      if (s.flash > 0.013)
        burst(
          s,
          s.flash,
          points.length > 1 && progress < 1.6
            ? points.slice(0, Math.max(2, Math.ceil(points.length * progress)))
            : []
        )
    } else {
      if (s.dark > 0.28 && !still) {
        for (let j = 0; j < 4; j++) {
          const t = (s.time + 6.35 * j + 2.7) % 10.31
          if (t > 1.06) continue
          const x =
            0.07 + 0.86 * (0.5 + 0.5 * sin(Math.floor((s.time + 6.35 * j + 2.7) / 10.31) * 6.84 + j * 5))
          const y = 0.06 + 0.16 * (1 + sin(j + 34.64 * x))
          meteor(
            { x: x + 0.04 - 0.31 * t, y: y - 0.042 + 0.24 * t },
            { x: x - 0.31 * t, y: y + 0.24 * t },
            sin(t * 2.95) * s.dark,
            1.8
          )
        }
      }
      trail(s, points, progress)
    }
  }
}
