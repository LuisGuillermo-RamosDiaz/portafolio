import type { Sky } from './bay'

const { min, max, sin, cos, exp } = Math
const bell = (x: number) => exp(-x * x)

// Match the coordinates and long wavelengths of hills() even while the
// hardware renderer is compiling, so the beacon stays rooted to a ridge.
function ridgeScale(aspect: number) {
  return min(1.92, max(1.45 / aspect, 1)) * aspect
}

export function coastline(x: number, aspect: number) {
  const u = (x - 0.5) * ridgeScale(aspect)
  const island =
    0.035 * bell((u - 0.37) / 0.103) +
    0.052 * bell((u - 0.74) / 0.114) +
    0.028 * bell((u - 0.94) / 0.26) +
    0.014 * bell((u - 0.58) / 0.062) -
    0.002
  const rock =
    0.021 * bell((u + 0.63) / 0.012) +
    0.013 * bell((u + 0.649) / 0.012) +
    0.006 * bell((u + 0.663) / 0.016) -
    0.0015
  return max(0, island, rock)
}

type Pen = CanvasRenderingContext2D
const shapes = new Map<string, Path2D>()
function shape(c: Pen, paint: string, path: string, weight = 0) {
  let outline = shapes.get(path)
  if (!outline) {
    outline = new Path2D(path)
    shapes.set(path, outline)
  }
  if (weight) {
    c.lineWidth = weight
    c.strokeStyle = paint
    c.stroke(outline)
  } else {
    c.fillStyle = paint
    c.fill(outline)
  }
}

function glow(c: Pen, x: number, y: number, radius: number, intensity: number) {
  const light = c.createRadialGradient(x, y, 0, x, y, radius)
  light.addColorStop(0, '#ffffda')
  light.addColorStop(0.1, '#ffda72d9')
  light.addColorStop(0.29, '#ffb33868')
  light.addColorStop(0.62, '#ff8c241e')
  light.addColorStop(1, '#ff732100')
  c.globalAlpha = intensity
  c.fillStyle = light
  c.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  c.globalAlpha = 1
}

// Each little patch of light rides a different wave. Further down the
// image the streaks get wider, separate, and drift further off axis.
function glints(c: Pen, x: number, y: number, t: number, light: number, length: number) {
  c.fillStyle = '#ffb34a'
  for (let i = 0; i < 40; i++) {
    const v = i / 40
    const swell = 0.6 * sin(t * 2.5 + i * 1.76) + 0.4 * sin(i * 11.1 - t * 0.9)
    if (swell < -0.27) continue
    const u = sin(14.4 * i + t) * (1.5 + v * 7)
    const span = (4.5 + 10 * v) * (0.84 + 0.34 * cos(t * 1.4 + i))
    c.globalAlpha = light * (0.23 + 0.77 * swell) * (1 - v)
    c.fillRect(x + u - span / 2, y + v * length + 1.4 * swell, span, 0.95 + v * 0.6)
  }
  c.globalAlpha = 1
}

// The horizontal projection of a rotating lantern contracts towards the
// viewer at the same instant the lens flares. Mist catches the beam.
function lighthouse(c: Pen, t: number, horizon: number, night: number, lamp: number, slope: boolean) {
  const angle = t * 0.61 - 1.47
  const across = sin(angle),
    toward = cos(angle)
  const flare = max(0, toward) ** 58
  const dark = night > 0.6 ? '#080e1d' : '#1a1724'
  c.save()
  c.translate(0, -35)
  const reach = 280 + 55 * night
  const rise = toward * 0.052 - 0.013
  c.rotate(Math.atan2(rise, across))
  const length = reach * Math.hypot(across, rise)
  const ray = c.createLinearGradient(0, 0, length, 0)
  ray.addColorStop(0, '#ffedac')
  ray.addColorStop(0.25, '#ffce71a3')
  ray.addColorStop(0.66, '#ffb35e37')
  ray.addColorStop(1, '#ff9f4900')
  c.fillStyle = ray
  c.globalAlpha = (0.037 + 0.024 * night) * lamp * (0.77 + 0.2 * toward) * min(length / 60, 1)
  for (let i = 0; i < 9; i++) {
    const spread = 2.5 + 2.4 * i
    c.beginPath()
    c.moveTo(0, -1.3)
    c.lineTo(length, -spread)
    c.lineTo(length, spread)
    c.lineTo(0, 1.3)
    c.fill()
  }
  c.restore()
  // Keeper's cottage, stone plinth and an octagonal tower with a gallery.
  c.save()
  if (slope) c.scale(-1, 1)
  shape(c, dark, 'M-17 1V-4L-12 -7H-6L-2 -4V1Z')
  const rock = c.createLinearGradient(0, 0, 0, 12)
  rock.addColorStop(0, dark)
  rock.addColorStop(1, dark + '00')
  c.fillStyle = rock
  c.beginPath()
  c.moveTo(-27, 12)
  c.lineTo(-22, 5)
  c.lineTo(-17, 0)
  c.lineTo(-7, -1)
  c.lineTo(7, -2)
  c.lineTo(12, 0)
  c.lineTo(16, 5)
  c.lineTo(19, 12)
  c.fill()
  c.fillStyle = '#ffe09e'
  c.globalAlpha = lamp
  c.fillRect(-13, -3.8, 1.5, 1.8)
  c.fillRect(-10, -3.8, 1.1, 1.8)
  c.restore()
  shape(c, dark, 'M-6 2L-3.6 -29L-6 -31V-32H6V-31L3.6 -29L6 2Z')
  c.globalAlpha = 0.4 - night * 0.29
  shape(c, '#dee0d6', 'M-5.6 -2L-3.6 -29H-1L-2 -2Z')
  c.globalAlpha = 1
  shape(c, dark, 'M-5.6 -32V-35H5.6V-32M-3 -32V-38H3V-32M0 -39V-45', 0.8)
  shape(c, dark, 'M-4.4 -37L0 -42L4.4 -37Z')
  c.fillStyle = '#ffe09e'
  c.globalAlpha = lamp
  c.fillRect(-1.6, -22, 1.2, 2.5)
  c.fillRect(-1.6, -12, 1.2, 2.2)
  c.fillRect(-2.6, -36.9, 5.2, 4.7)
  glow(c, 0, -35, 17 + flare * 26, lamp * (0.7 + 0.3 * flare))
  glow(c, 0, -35, 6.2 + flare * 5, lamp)
  glints(c, 0, horizon + 1, t, lamp * (0.48 + 0.52 * flare), 55)
}

// A low-slung working boat lying to its anchor. The mast and deck pitch
// together but the foam and lamp reflections stay in the water plane.
function trawler(c: Pen, t: number, rough: number, light: number) {
  const hull = '#0c1323'
  const swell = 1 + rough * 1.9
  const heave = (sin(t * 1.76) + 0.53 * cos(t * 3.13)) * swell
  const heel = (0.019 * sin(t * 1.42 + 0.3) + 0.011 * cos(t * 2.73)) * swell
  c.save()
  c.translate(0, heave)
  c.rotate(heel)
  // Raked bow, wheelhouse, radar mast and a pair of stern outriggers.
  shape(c, hull, 'M-39 -12Q-26 -8 3 -8L33 -8L31 -3L26 0L-23 1Q-35 -1 -39 -12Z')
  shape(c, '#863831', 'M-38 -11L-19 -8.8L3 -8L32 -8L31 -6.4H-18L-37 -9Z')
  shape(c, hull, 'M-24 -8V-13L-18 -14L-19 -21H-3L-4 -14L1 -13V-7Z')
  shape(c, '#aba69e', 'M-21 -22H-2V-20.8H-21ZM-18 -14H-4V-13H-18Z')
  shape(c, hull, 'M-11 -21V-40M-17 -33H-6M8 -8L10 -28M9 -25L28 -33M10 -21L32 -21', 1.3)
  shape(
    c,
    hull,
    'M-36 -11L-11 -35L9 -18M-8 -21L-11 -32M28 -33L29 -13M10 -27L31 -21L32 -9M29 -17L22 -7M8 -7L8 -26L1 -9',
    0.65
  )
  shape(c, '#b8c2d9', 'M-35 -11V-15L-23 -14V-9M4 -8V-11H30V-8M19 -8V-11', 0.66)
  c.fillStyle = '#ffd78d'
  c.globalAlpha = light
  for (let i = 0; i < 3; i++) c.fillRect(-17.1 + i * 4.3, -19.5, 3.1, 4.4)
  c.fillRect(-12, -41, 2, 1.8)
  glow(c, -11, -17, 12, light * 0.48)
  glow(c, 10, -23, 7, light)
  c.fillStyle = '#ff5130'
  c.fillRect(-20, -21, 2.6, 2)
  // A deckhand tending the line beneath the derrick.
  c.translate(17, -8)
  c.rotate(-0.16 - 0.21 * sin(t * 1.8 + sin(t * 0.85)))
  shape(c, hull, 'M-1.3 0L-1.3 -4L-0.5 -5H0.6L1.5 -3L4 -2L3 -1L1 -2L1.2 0Z')
  c.fillStyle = hull
  c.fillRect(-1, -6.3, 1.8, 1.8)
  c.restore()
  c.fillStyle = '#e1e9fa'
  for (let i = 0; i < 30; i++) {
    const chop = sin(i * 18 - t * 2.71)
    c.globalAlpha = 0.1 + 0.09 * chop
    c.fillRect(-38 + i * 3 + 4 * chop, heave + sin(i * 7 + t) * swell + i * 0.09, 6, 0.88)
  }
  glints(c, -11 + heel * 17, 1 + heave, t + 2, light * 0.88, 47)
  glints(c, 10 + heel * 23, 1 + heave, t + 1, light * 0.49, 25)
}

// The first signal is G (--.), answered across the water with R (.-.).
// Round off the transitions so this reads as a lantern coming up to heat.
export function signal(t: number, reply: boolean) {
  const beat = t / 0.24 - (reply ? 12 : 0)
  const until = reply ? 1 : 3
  const pulse = (a: number, b: number) => min(1, max(0, min(beat - a, b - beat) * 3))
  return max(pulse(0, until), pulse(until + 1, until + 4), pulse(until + 5, until + 6))
}

export function harbor(c: Pen, sky: Sky, still: boolean) {
  const { width: w, height: h } = c.canvas
  // The shared clock freezes on pause, preserving the last position.
  const t = sky.time
  const aspect = w / h
  const stretch = ridgeScale(aspect)
  const scale = min(h / 1000, w / 710)
  const eclipse = min(1, max(0, (0.48 - sky.y) / 0.26))
  const night = max(sky.dark, sky.storm, eclipse)
  const age = still ? -1 : sky.time - sky.signal
  const lamp = 0.88 + 0.12 * night - 0.71 * sky.day * (1 - night)
  // On a phone the outer crest sits beyond the right edge. Use the
  // nearest visible summit, in the same frame as the terrain shader.
  const peak = stretch > 1.69 ? 0.731 : stretch > 1.36 ? 0.59 : min(0.358, stretch * 0.425)
  const x = 0.5 + peak / stretch
  const rise = coastline(x, aspect) * h
  c.save()
  c.translate(x * w, 0.854 * h - rise)
  c.scale(scale, scale)
  lighthouse(c, t, rise / scale, night, lamp, peak < 0.355 || peak === 0.59)
  const blink = signal(age, false)
  if (blink) {
    glow(c, 0, -35, 36, blink)
    glow(c, 0, -35, 14, blink)
    glints(c, 0, rise / scale + 1, t, blink, 92)
  }
  c.restore()
  const drift = 0.025 * sin(t * 0.061 + 2.4) + 0.009 * cos(t * 0.083 + 1.2)
  c.save()
  c.translate(w * (0.245 + drift), 0.854 * h + 9 * scale)
  c.scale(scale, scale)
  trawler(c, t, sky.storm, lamp)
  const reply = signal(age, true)
  if (reply) {
    glow(c, -11, -38, 24, reply)
    glow(c, -11, -38, 9, reply)
    glints(c, -11, 1, t + 2, reply, 73)
  }
  c.restore()
}
