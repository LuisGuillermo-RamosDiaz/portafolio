import { coastline } from './harbor'
import { gpuMeter, softwareMeter } from './meter'
import type { Light } from './light'
import { horizon } from './horizon'
import { randomSequence } from './formation'

export type Sky = {
  time: number
  signal: number
  day: number
  dawn: number
  dark: number
  storm: number
  flash: number
  boltX: number
  x: number
  y: number
  brightness: number
  waveX: number
  waveY: number
  age: number
}
export function initial(): Sky {
  return {
    time: 0,
    signal: -20,
    day: 0,
    dawn: 0,
    dark: 0,
    storm: 0,
    flash: 0,
    boltX: 0.67,
    x: 0.522,
    y: 0.823,
    brightness: 1,
    waveX: 0.5,
    waveY: 0.9,
    age: 20,
  }
}

type Surface = HTMLCanvasElement | OffscreenCanvas
// Cache a periodic six-octave density function. Reuse it at different depths
// instead of compiling a separate noise loop per cloud layer on every GPU.
function volume(rand: () => number) {
  const size = 512
  const density = new Float32Array(size * size)
  const smooth = (t: number) => t * t * (3 - 2 * t)
  for (let cells = 16; cells <= size; cells *= 2) {
    const lattice = Float32Array.from({ length: cells * cells }, rand)
    const frequency = cells / size
    for (let y = 0; y < size; y++) {
      const v = y * frequency,
        k = Math.floor(v)
      const p = k * cells,
        q = ((k + 1) % cells) * cells
      const b = smooth(v - k)
      for (let x = 0; x < size; x++) {
        const u = x * frequency,
          i = Math.floor(u),
          j = (i + 1) % cells
        const a = smooth(u - i)
        const value =
          (lattice[p + i] * (1 - a) + lattice[p + j] * a) * (1 - b) +
          (lattice[q + i] * (1 - a) + lattice[q + j] * a) * b
        density[y * size + x] += (value * 8.1) / cells
      }
    }
  }
  return Uint8Array.from(density, (x) => Math.min(255, x * 255))
}

export async function renderer(canvas: Surface, light: Light, offline = false) {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    preserveDrawingBuffer: true,
    depth: false,
  }) as WebGL2RenderingContext | null
  if (!gl) return software(canvas, light)
  const completion = gl.getExtension('KHR_parallel_shader_compile')
  const program = gl.createProgram()!
  function use(type: number, source: string) {
    const s = gl!.createShader(type)!
    gl!.shaderSource(s, source)
    gl!.compileShader(s)
    gl!.attachShader(program, s)
    gl!.deleteShader(s)
  }
  use(
    gl.VERTEX_SHADER,
    `#version 300 es
  void main(){
    gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);
  }`
  )
  use(gl.FRAGMENT_SHADER, horizon)
  gl.linkProgram(program)
  const pixels = new Uint8Array(256 * 256 * 4)
  const rand = randomSequence()
  for (let i = 0; i < pixels.length; i++) pixels[i] = rand() * 256
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 512, 512, 0, gl.RED, gl.UNSIGNED_BYTE, volume(rand))
  // A synchronous LINK_STATUS query can block other canvases sharing the GPU.
  if (completion) {
    while (!gl.isContextLost() && !gl.getProgramParameter(program, completion.COMPLETION_STATUS_KHR)) {
      await new Promise((resolve) => setTimeout(resolve, 16))
    }
  }
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!)
  gl.useProgram(program)
  const loc = (key: string) => gl.getUniformLocation(program, key)
  gl.uniform1i(loc('vapor'), 1)
  gl.uniform1i(loc('octaves'), 6)
  const measure = gpuMeter(gl, light, offline)
  const solar = loc('solar')
  const res = loc('resolution'),
    time = loc('clock'),
    dusk = loc('dusk'),
    storm = loc('storm')
  const sun = loc('sun'),
    flash = loc('flash'),
    strike = loc('strike'),
    ripple = loc('ripple')
  return (s: Sky, waterOnly = false) => {
    const { width: w, height: h } = canvas
    gl.viewport(0, 0, w, h)
    gl.uniform2f(res, w, h)
    gl.uniform2f(solar, s.day, s.dawn)
    gl.uniform1f(time, s.time)
    gl.uniform1f(dusk, s.dark)
    gl.uniform1f(storm, s.storm)
    gl.uniform1f(flash, s.flash)
    gl.uniform2f(strike, ((s.boltX - 0.5) * w) / h, 0.4)
    gl.uniform3f(sun, ((s.x - 0.5) * w) / h, 0.854 - s.y, s.brightness)
    gl.uniform3f(ripple, ((s.waveX - 0.5) * w) / h, 0.854 - s.waveY, s.age)
    if (waterOnly) {
      gl.enable(gl.SCISSOR_TEST)
      gl.scissor(0, 0, w, Math.ceil(0.146 * h))
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (waterOnly) gl.disable(gl.SCISSOR_TEST)
    else measure(s, w / h)
  }
}

// Built independently for browsers without hardware canvas support.
export function software(canvas: Surface, light: Light) {
  const measure = softwareMeter(canvas, light)
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true }) as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D
  return (s: Sky, waterOnly = false) => {
    const w = canvas.width,
      h = canvas.height,
      H = 0.854 * h
    const rand = randomSequence()
    const eclipse = s.y < 0.35 && s.dark < 0.5
    const wet = s.storm > 0.46,
      dark = s.dark > 0.46 || eclipse
    const hues = wet
      ? ['#0b263d', '#19364a', '#1b3244', '#0f273c', '#629fa9']
      : eclipse
        ? ['#160e20', '#29132a', '#3d1b27', '#59242b', '#d34b2c']
        : dark
          ? ['#020510', '#010314', '#04112a', '#023583', '#163667']
          : s.day > 0.45
            ? ['#5397c5', '#74b7dc', '#acd8ee', '#ffdec1', '#ffcca4']
            : s.dawn > 0.5
              ? ['#486493', '#ad9dc7', '#fdbfae', '#ffbf93', '#ffad53']
              : ['#626fa4', '#b497b5', '#efaca5', '#ff985c', '#fb5625']
    if (!waterOnly) {
      const fill = ctx.createLinearGradient(0, 0, 0, H)
      hues.forEach((c, i) => fill.addColorStop(i / 4, c))
      ctx.fillStyle = fill
      ctx.fillRect(0, 0, w, h)
      if (wet) {
        for (let i = 0; i < 160; i++) {
          const x = w * rand(),
            y = (rand() * 0.28 - 0.03) * h,
            r = h * (0.061 + 0.18 * rand())
          const mass = ctx.createRadialGradient(x, y, r * 0.15, x, y, r)
          mass.addColorStop(0, i % 3 ? '#03142a9c' : '#537d9b7d')
          mass.addColorStop(1, '#15273700')
          ctx.fillStyle = mass
          ctx.fillRect(x - r, y - r, r * 2, r * 2)
        }
      }
      if (dark && !wet) {
        ctx.fillStyle = '#fff'
        for (let i = 0; i < 520; i++) {
          ctx.globalAlpha = rand() ** 3
          ctx.fillRect(w * rand(), H * rand() * 0.86, 1.8, 1.8)
        }
        ctx.globalAlpha = 1
      }
      if (!wet) {
        const x = w * s.x,
          y = h * s.y
        const radius = h * (eclipse ? 0.058 : 0.011)
        const halo = ctx.createRadialGradient(x, y, radius, x, y, 0.2 * h)
        halo.addColorStop(0, eclipse ? '#ff934af6' : dark ? '#b0d1ffaf' : '#ffbd30da')
        if (eclipse) halo.addColorStop(0.31, '#fe622250')
        halo.addColorStop(1, dark ? '#10367300' : '#ff910000')
        ctx.fillStyle = halo
        ctx.fillRect(0, 0, w, H)
        ctx.beginPath()
        ctx.arc(x, y, radius, 0, 2 * Math.PI)
        if (eclipse) {
          ctx.strokeStyle = '#ffecc6'
          ctx.lineWidth = 3
          ctx.stroke()
        }
        ctx.fillStyle = eclipse ? '#090711' : '#fffbe6'
        ctx.fill()
      }
      ctx.beginPath()
      ctx.moveTo(0, H)
      for (let i = 0; i < w; i++) {
        const x = i / w
        const m = coastline(x, w / h)
        ctx.lineTo(i, H - h * m * (1 + 0.06 * rand() + 0.044 * Math.sin(x * 138)))
      }
      ctx.lineTo(w, H)
      ctx.fillStyle = '#111427'
      ctx.fill()
    }
    ctx.fillStyle = dark ? '#050919' : '#121829'
    ctx.fillRect(0, H, w, h - H)
    const fresh = randomSequence()
    for (let i = 0; i < 1600; i++) {
      const v = fresh()
      const x = w * fresh() + Math.sin(s.time + i) * v * 8
      ctx.globalAlpha = fresh() * 0.67
      ctx.fillStyle =
        Math.abs(x - w * s.x) < h * (0.027 + 0.042 * v) * fresh() && !wet
          ? dark && !eclipse
            ? '#dfeeff'
            : '#ff8d40'
          : wet
            ? '#75bccc'
            : '#64769c'
      ctx.fillRect(x, H + v * (h - H), w * (0.004 + v * 0.03) * fresh(), 0.55 + 1.15 * v)
    }
    ctx.globalAlpha = 1
    if (!waterOnly) measure(s, w / h)
  }
}
