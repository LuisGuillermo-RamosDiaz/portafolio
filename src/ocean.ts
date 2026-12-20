import type { Light } from './light'
import type { Hour } from './hours'
import { initial, type Sky } from './bay'
import { daylight } from './daylight'
import { clamp, type Point } from './gestures'
import { weather } from './weather'
import { thunder } from './sound'

export function sea(
  canvas: HTMLCanvasElement,
  climate: HTMLCanvasElement,
  orb: HTMLElement,
  impact: (x: number) => void,
  light: Light
) {
  const sky = initial()
  const bay = daylight(canvas, light)
  const effects = weather(climate)
  let moving = true,
    dim = 0,
    wet = 0,
    held = false,
    positioned = false
  let frame = 0,
    previous = 0,
    full = 0,
    next = 0
  let dirty = true,
    loaded = false
  let stroke: Point[] = []
  let since = -5,
    bolt = -5,
    preview: Point[] = []
  let lastSound = -2
  function trigger(x: number) {
    sky.boltX = x
    if (moving && !preview.length) impact(x)
    bolt = sky.time
    next = sky.time + 5.6 + Math.random() * 7
    if (moving && sky.time > lastSound + 1.4) {
      lastSound = sky.time
      thunder(x)
    }
    dirty = true
  }
  function place() {
    orb.style.left = sky.x * 100 + '%'
    orb.style.top = sky.y * 100 + '%'
  }
  let hour: Hour | undefined
  function rest() {
    sky.x = 0.5 + (canvas.width > canvas.height ? 0.022 : 0.008) * (1 - dim)
    sky.y = dim ? 0.811 : 0.823
    if (hour) {
      sky.x = hour.x
      sky.y = Math.max(hour.y, canvas.clientHeight < 530 ? 0.82 : 0.78)
    }
    place()
  }
  function paintFrame(now: number, dt: number) {
    sky.age += dt
    sky.time += dt
    const ease = 1 - Math.exp(-dt * 3.65)
    const blend = (v: number, target: number) =>
      Math.abs(v - target) < 0.004 ? target : v + (target - v) * ease
    const shifting =
      sky.storm !== wet ||
      sky.dark !== dim ||
      held ||
      sky.day !== (hour?.day ?? 0) ||
      sky.dawn !== (hour?.dawn ?? 0)
    if (!held) {
      sky.storm = blend(sky.storm, wet)
      sky.dark = blend(sky.dark, dim)
      sky.day = blend(sky.day, hour?.day ?? 0)
      sky.dawn = blend(sky.dawn, hour?.dawn ?? 0)
      sky.brightness = 1 - 0.81 * Math.sin(sky.dark * Math.PI)
    }
    if (wet && sky.storm > 0.52 && sky.time > next && !preview.length) trigger(0.2 + Math.random() * 0.6)
    const t = sky.time - bolt
    const age = (sky.time - since) / 1.46
    const writing = preview.length > 1
    if (writing) sky.boltX = preview[preview.length - 1].x
    sky.flash = wet ? (writing ? 0.75 : Math.min(1, 1.67 * Math.exp(-t * 3.14))) : 0
    const update = dirty || shifting || now - full > (wet ? 96 : 430) || (wet && t < 1.4)
    bay.render(sky, !update)
    if (update) full = now
    effects(sky, writing ? preview : stroke, writing ? 1 : wet ? 1 + Math.max(0, age) * 0.86 : age, !moving)
    dirty = false
  }
  function tick(now: number) {
    frame = 0
    if (!moving || document.hidden) return
    if (now - previous > 32) {
      const dt = Math.max(0, Math.min(0.12, (now - previous) / 1000))
      previous = now
      paintFrame(now, dt)
    }
    frame = requestAnimationFrame(tick)
  }
  function start() {
    if (!moving || frame || document.hidden || !loaded) return
    previous = performance.now()
    frame = requestAnimationFrame(tick)
  }
  function refresh() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const scale = Math.min(2, Math.max(1.16, devicePixelRatio), Math.sqrt(2_150_000 / (w * h)))
    canvas.width = climate.width = Math.round(w * scale)
    canvas.height = climate.height = Math.round(h * scale)
    loaded = true
    if (!held && !positioned) rest()
    dirty = true
    paintFrame(performance.now(), 0)
    start()
  }
  document.addEventListener('visibilitychange', start)
  return {
    refresh,
    setLight(night: boolean, storm: boolean, instant = false, at?: Hour) {
      hour = at
      held = false
      positioned = false
      dim = hour?.dark ?? Number(night)
      wet = Number(storm)
      rest()
      if (instant || !moving) {
        sky.dark = dim
        sky.day = hour?.day ?? 0
        sky.dawn = hour?.dawn ?? 0
        sky.brightness = 1 - 0.81 * Math.sin(dim * Math.PI)
        sky.storm = wet
      }
      stroke = []
      preview = []
      since = bolt = -5
      next = sky.time + 0.59
      if (!moving && wet) {
        sky.boltX = 0.68
        bolt = sky.time - 0.18
      }
      dirty = true
      if (loaded) paintFrame(performance.now(), 0)
    },
    drag(x: number, y: number) {
      positioned = true
      sky.x = clamp(x)
      sky.y = Math.min(0.868, Math.max(0.055, y))
      sky.brightness = 1
      held = true
      place()
      dirty = true
      if (!moving) paintFrame(performance.now(), 0)
    },
    drop() {
      held = false
      dirty = true
    },
    hit(x: number, y: number) {
      if (y > 0.845) {
        sky.waveX = x
        sky.waveY = y
        sky.age = 0
      } else if (wet && moving) trigger(x)
    },
    draw(points: Point[]) {
      preview = points
      dirty = true
    },
    signal() {
      if (moving) sky.signal = sky.time
    },
    play(points: Point[]) {
      stroke = points
      preview = []
      since = sky.time
      if (wet && points.length) trigger(points[points.length - 1].x)
    },
    snapshot(): Sky {
      return {
        ...sky,
        dark: dim,
        storm: wet,
        day: hour?.day ?? 0,
        dawn: hour?.dawn ?? 0,
        brightness: 1 - 0.81 * Math.sin(dim * Math.PI),
      }
    },
    move(enabled: boolean) {
      moving = enabled
      if (!enabled) {
        sky.storm = wet
        sky.dark = dim
        sky.day = hour?.day ?? 0
        sky.dawn = hour?.dawn ?? 0
        sky.brightness = 1 - 0.81 * Math.sin(dim * Math.PI)
        dirty = true
        if (loaded) paintFrame(performance.now(), 0)
      } else start()
    },
    async photograph(flock: HTMLCanvasElement) {
      const photo = document.createElement('canvas')
      const w = (photo.width = flock.width)
      const h = (photo.height = flock.height)
      const context = photo.getContext('2d')!
      context.drawImage(bay.view, 0, 0, w, h)
      context.drawImage(climate, 0, 0, w, h)
      context.drawImage(flock, 0, 0)
      context.textAlign = 'center'
      context.fillStyle = '#fff'
      context.shadowColor = '#000'
      context.shadowBlur = 5
      context.font = `560 ${Math.max(13, Math.min(w * 0.026, h * 0.023))}px Figtree`
      context.fillText('guillermoramos.dev', w / 2, h * 0.958)
      const file = await new Promise<Blob | null>((resolve) => photo.toBlob(resolve, 'image/jpeg', 0.96))
      if (!file) throw Error('Could not create image')
      const link = document.createElement('a')
      link.href = URL.createObjectURL(file)
      link.download = 'flight.jpg'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    },
  }
}
