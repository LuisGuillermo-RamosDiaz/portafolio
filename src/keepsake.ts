export type Point = [number, number]
export type Sketch = Point[][]
export type Message = { text: string } | { sketch: Sketch }

// Three bytes become four URL characters. Leave room for the version tag.
const maxPoints = 399
const maxStrokes = 24
const maxX = 4095
const maxY = 2047
const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

export function cleanText(input: string): string {
  const normalized = input.slice(0, 4096)
    .replace(/\s/gu, ' ')
    .replace(/(?![\u200c\u200d])[\p{Cc}\p{Cf}\p{Cs}]/gu, '')
    .normalize('NFC')
  const parts: string[] = []
  let bytes = 0
  for (const { segment } of graphemes.segment(normalized)) {
    if (parts.length === 20) break
    const value = segment.startsWith(' ') ? ' ' : segment
    if (value === ' ' && (!parts.length || parts.at(-1) === ' ')) continue
    if (!/[^\p{M}\p{Cf}]/u.test(value)) continue
    bytes += encoder.encode(value).length
    if (bytes > maxPoints * 3) break
    parts.push(value)
  }
  return parts.join('').trimEnd()
}

type Span = { stroke: Point[], first: number, last: number, split: number, error: number }

// Keep all endpoints, then spend the remaining points on the largest bends
// across the whole drawing. Distances are in the quantized 2:1 canvas.
function simplify(lines: Sketch): Sketch {
  if (lines.reduce((count, stroke) => count + stroke.length, 0) <= maxPoints) return lines
  const spans: Span[] = []
  const keep = new Set<Point>()

  function measure(stroke: Point[], first: number, last: number) {
    const [x, y] = stroke[first]
    const dx = stroke[last][0] - x
    const dy = stroke[last][1] - y
    const lengthSq = dx * dx + dy * dy
    let split = first
    let error = 0
    for (let i = first + 1; i < last; i++) {
      const u = stroke[i][0] - x
      const v = stroke[i][1] - y
      const t = lengthSq ? Math.max(0, Math.min(1, (u * dx + v * dy) / lengthSq)) : 0
      const distanceSq = (u - t * dx) ** 2 + (v - t * dy) ** 2
      if (distanceSq > error) {
        error = distanceSq
        split = i
      }
    }
    if (error > 1) spans.push({ stroke, first, last, split, error })
  }

  for (const stroke of lines) {
    keep.add(stroke[0])
    keep.add(stroke[stroke.length - 1])
    measure(stroke, 0, stroke.length - 1)
  }
  while (keep.size < maxPoints && spans.length) {
    spans.sort((a, b) => a.error - b.error)
    const { stroke, first, last, split } = spans.pop()!
    keep.add(stroke[split])
    measure(stroke, first, split)
    measure(stroke, split, last)
  }
  return lines.map(stroke => stroke.filter(point => keep.has(point)))
}

function pack(sketch: Sketch): Uint8Array {
  if (!sketch.length || sketch.length > maxStrokes) throw new RangeError('Invalid stroke count')
  const lines = sketch.map(stroke => {
    if (!stroke.length) throw new RangeError('Empty stroke')
    return stroke.map(([x, y]): Point => {
      if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) throw new RangeError('Invalid point')
      return [Math.round(x * maxX), Math.round(y * maxY)]
    })
  })

  // One pen-lift bit, twelve horizontal bits and eleven vertical bits.
  const bytes: number[] = []
  for (const stroke of simplify(lines)) {
    let previous = -1
    for (const [x, y] of stroke) {
      const point = (x << 11) | y
      if (point === previous) continue
      bytes.push((previous < 0 ? 128 : 0) | (point >> 16), point >> 8, point)
      previous = point
    }
  }
  return Uint8Array.from(bytes)
}

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function encodeMessage(message: Message): string {
  if ('sketch' in message) return '#s1' + base64url(pack(message.sketch))
  const text = cleanText(message.text)
  if (!text) throw new RangeError('Empty text')
  return '#t1' + base64url(encoder.encode(text))
}

export function decodeMessage(hash: string): Message | null {
  if (hash.length > 3 + maxPoints * 4 || !/^#[st]1[\w-]+$/.test(hash)) return null
  try {
    const payload = hash.slice(3).replace(/-/g, '+').replace(/_/g, '/')
    const bytes = Uint8Array.from(atob(payload), char => char.charCodeAt(0))
    if (base64url(bytes) !== hash.slice(3)) return null
    if (hash.startsWith('#t')) {
      const text = decoder.decode(bytes)
      return text && cleanText(text) === text ? { text } : null
    }

    if (bytes.length % 3 || !(bytes[0] & 128)) return null
    const sketch: Sketch = []
    let previous = -1
    for (let i = 0; i < bytes.length; i += 3) {
      if (bytes[i] & 128) {
        if (sketch.length >= maxStrokes) return null
        sketch.push([])
        previous = -1
      }
      const point = ((bytes[i] & 127) << 16) | (bytes[i + 1] << 8) | bytes[i + 2]
      if (point === previous) return null
      previous = point
      sketch[sketch.length - 1].push([(point >> 11) / maxX, (point & maxY) / maxY])
    }
    return { sketch }
  } catch {
    return null
  }
}
