import type { Message, Sketch } from './keepsake'

export const signature = 'Guillermo Ramos'

export function randomSequence() {
  let seed = 79009
  return () => {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0
    return (seed >>> 0) / 4294967296
  }
}

function wrap(text: string, narrow: boolean) {
  if (!narrow || text.length <= 7) return [text]
  const letters = Array.from(new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text), x => x.segment)
  if (letters.length < 8) return [text]
  const middle = letters.length / 2
  const spaces = letters.map((letter, i) => letter === ' ' ? i : -1).filter(i => i > middle * .55 && i < middle * 1.45)
  const split = spaces.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0] ?? Math.ceil(middle)
  return [letters.slice(0, split).join('').trim(), letters.slice(split).join('').trim()]
}

function letterMask(text: string, narrow: boolean) {
  const lines = wrap(text, narrow)
  const mask = document.createElement('canvas')
  const ctx = mask.getContext('2d', { willReadFrequently: true })!
  const font = '785 190px Manrope, sans-serif'
  ctx.font = font
  ctx.letterSpacing = '2px'
  const metrics = lines.map(line => ctx.measureText(line))
  const ascent = Math.max(...metrics.map(m => m.actualBoundingBoxAscent))
  const descent = Math.max(...metrics.map(m => m.actualBoundingBoxDescent))
  const leading = Math.max(ascent + descent + 14, 169)
  mask.width = Math.ceil(Math.max(...metrics.map(m => m.width))) + 50
  mask.height = Math.ceil((lines.length - 1) * leading + ascent + descent) + 24
  ctx.font = font
  ctx.letterSpacing = '2px'
  ctx.textAlign = 'center'
  lines.forEach((line, i) => ctx.fillText(line, mask.width / 2, 12 + ascent + leading * i))
  return mask
}

function inkMask(lines: Sketch) {
  const mask = document.createElement('canvas')
  const points = lines.flat()
  let minX = 1, minY = 1, maxX = 0, maxY = 0
  for (const [x,y] of points) {
    minX = Math.min(x,minX)
    minY = Math.min(y,minY)
    maxX = Math.max(x,maxX)
    maxY = Math.max(y,maxY)
  }
  mask.width = Math.ceil((maxX - minX) * 1160) + 60
  mask.height = Math.ceil((maxY - minY) * 580) + 60
  const ctx = mask.getContext('2d')!
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.lineWidth = 19
  for (const line of lines) {
    ctx.beginPath()
    const startX = (line[0][0] - minX) * 1160 + 30
    const startY = (line[0][1] - minY) * 580 + 30
    if (line.length === 1) {
      ctx.arc(startX,startY,9.5,0,Math.PI * 2)
      ctx.fill()
      continue
    }
    ctx.moveTo(startX,startY)
    for (const [x, y] of line) ctx.lineTo((x - minX) * 1160 + 30, (y - minY) * 580 + 30)
    ctx.stroke()
  }
  return mask
}

// The small mark at the top of the page also serves as a flight path.
export function swift(count: number) {
  const path = new Path2D('M0 7Q20 6 31 17Q40 5 60 0Q43 11 35 26L36 31L30 28L18 42L21 30L10 36L24 21Q18 13 0 7Z')
  const mask = document.createElement('canvas')
  mask.width = 480
  mask.height = 336
  const ctx = mask.getContext('2d')!
  ctx.scale(8,8)
  ctx.fill(path)
  const pixels = ctx.getImageData(0,0,mask.width,mask.height).data
  const rand = randomSequence()
  const points = new Float32Array(count * 2)
  let i = 0
  while (i < points.length) {
    const x = 60 * rand(), y = 42 * rand()
    const index = Math.floor(y * 8) * mask.width + Math.floor(x * 8)
    if (pixels[index * 4 + 3] > 127) {
      points[i++] = (x - 30) / 60
      points[i++] = (y - 21) / 60
    }
  }
  return points
}

export function layout(message: Message, width: number, height: number) {
  const drawn = 'sketch' in message
  const narrow = width / height < 1.12
  const mask = drawn ? inkMask(message.sketch) : letterMask(message.text, narrow)
  const { width: w, height: h } = mask
  const pixels = mask.getContext('2d')!.getImageData(0, 0, w, h).data
  const indices = new Uint32Array(w * h)
  let filled = 0
  for (let p = 3; p < pixels.length; p += 4) {
    if (pixels[p] > 90) indices[filled++] = p >> 2
  }
  const scale = Math.min(width * (narrow ? .91 : .83) / w, height * (drawn || narrow ? .43 : .29) / h)
  const center = height * .405
  const area = filled * scale * scale
  const count = Math.round(Math.min(19500, Math.max(450, Math.sqrt(area) * 68)))
  const span = Math.max(1.95, Math.sqrt(area / count) * 3.14)
  const points = new Float32Array(count * 2)
  const rand = randomSequence()
  for (let i = 0; i < count; i++) {
    const p = filled ? indices[Math.floor(rand() * filled)] : (h * w + w) >> 1
    const mist = Math.pow(rand(), 22) * span * 6
    points[i * 2] = width / 2 + (p % w + rand() - w / 2) * scale + mist * (rand() - .5)
    points[i * 2 + 1] = center + (Math.floor(p / w) + rand() - h / 2) * scale + mist * (rand() - .5)
  }
  return { points, count, span, bottom: center + h * scale / 2 }
}
