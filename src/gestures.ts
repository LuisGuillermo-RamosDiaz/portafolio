export type Point = { x: number; y: number }
export type Flight = {
  id: number
  path: string
  partner: string
  partnerId: number
  time: number
}

export const opening = 'HjImKoNoQmTjWfaafVlRqPvPzR2V4a4g3m2rzuxvuursnoijdfYbSZOYKZIcHfHj'
export const samples = 32
export const interval = 250
export const duration = samples * interval
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

export function validPath(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{64}$/.test(value)
}

export function clamp(t: number) {
  return Math.max(0,Math.min(1,t))
}

export function pack(points: Point[]) {
  const coordinate = (v:number) => alphabet[Math.round(63 * clamp(v))]
  return points.map(p => coordinate(p.x) + coordinate(p.y)).join('')
}

export function unpack(path: string): Point[] {
  if (!validPath(path)) throw Error('Invalid flight')
  const points: Point[] = []
  for (let i = 0; i < path.length; i += 2) {
    points.push({ x: alphabet.indexOf(path[i]) / 63, y: alphabet.indexOf(path[i+1]) / 63 })
  }
  return points
}

// Catmull-Rom interpolation keeps the velocity continuous through each sample.
export function at(points: Point[], fraction: number): Point {
  const u = clamp(fraction) * (points.length - 1)
  const i = Math.floor(u)
  const t = u - i
  const a = points[Math.max(0,i-1)]
  const b = points[i]
  const c = points[Math.min(i+1,points.length-1)]
  const d = points[Math.min(i+2,points.length-1)]
  const axis = (k: 'x'|'y') => clamp(b[k] + .5 * t * (c[k] - a[k] + t *
    (2*a[k] - 5*b[k] + 4*c[k] - d[k] + t * (3*(b[k]-c[k]) + d[k]-a[k]))))
  return { x: axis('x'), y: axis('y') }
}

export function traceURL(duet: Flight) {
  const url = new URL(location.pathname, location.origin)
  url.hash = 'duet.' + duet.partner + '.' + duet.path
  return url.href
}

export function readDuet(hash: string): Flight | null {
  const parts = hash.split('.')
  if (parts.length !== 3 || parts[0] !== '#duet' || !validPath(parts[1]) || !validPath(parts[2])) return null
  return { partner:parts[1], path:parts[2], id:0, partnerId:0, time:0 }
}

