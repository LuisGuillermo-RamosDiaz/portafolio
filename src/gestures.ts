export type Point = { x: number; y: number }
export const samples = 32
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

export function validPath(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{64}$/.test(value)
}

export function clamp(t: number) {
  return Math.max(0, Math.min(1, t))
}

export function pack(points: Point[]) {
  const coordinate = (v: number) => alphabet[Math.round(63 * clamp(v))]
  return points.map((p) => coordinate(p.x) + coordinate(p.y)).join('')
}

export function unpack(path: string): Point[] {
  if (!validPath(path)) throw Error('Invalid flight')
  const points: Point[] = []
  for (let i = 0; i < path.length; i += 2) {
    points.push({ x: alphabet.indexOf(path[i]) / 63, y: alphabet.indexOf(path[i + 1]) / 63 })
  }
  return points
}

// Catmull-Rom interpolation keeps the velocity continuous through each sample.
export function at(points: Point[], fraction: number): Point {
  const u = clamp(fraction) * (points.length - 1)
  const i = Math.floor(u)
  const t = u - i
  const a = points[Math.max(0, i - 1)]
  const b = points[i]
  const c = points[Math.min(i + 1, points.length - 1)]
  const d = points[Math.min(i + 2, points.length - 1)]
  const axis = (k: 'x' | 'y') =>
    clamp(
      b[k] +
        0.5 *
          t *
          (c[k] - a[k] + t * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + t * (3 * (b[k] - c[k]) + d[k] - a[k])))
    )
  return { x: axis('x'), y: axis('y') }
}

// Sample by distance so the shape survives a slow turn or a fast flick.
export function resample(points: Point[]) {
  const lengths = [0]
  for (let i = 1; i < points.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y))
  }
  const total = lengths[lengths.length - 1]
  if (total < 0.083 || points.length < 2) return []
  let j = 1
  const reduced = Array.from({ length: samples }, (_, i) => {
    const d = (total * i) / (samples - 1)
    while (j < points.length - 1 && lengths[j] < d) j++
    const u = (d - lengths[j - 1]) / (lengths[j] - lengths[j - 1] || 1)
    return { x: points[j - 1].x * (1 - u) + points[j].x * u, y: points[j - 1].y * (1 - u) + points[j].y * u }
  })
  return unpack(pack(reduced))
}
