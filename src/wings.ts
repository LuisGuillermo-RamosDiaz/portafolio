import { palette } from './light'
// A wingbeat is rendered into a small atlas once, at several angles of bank.
// Each bird steers and beats its wings independently at draw time.
const poses = 24
const banks = 8
const cell = 64
export const stride = 7

function atlas() {
  const sheet =
    typeof document === 'undefined'
      ? new OffscreenCanvas(poses * cell, banks * cell)
      : document.createElement('canvas')
  sheet.width = poses * cell
  sheet.height = banks * cell
  const pen = sheet.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
  pen.fillStyle = '#111425'
  for (let bank = 0; bank < banks; bank++) {
    for (let frame = 0; frame < poses; frame++) {
      const flap = Math.sin((frame * Math.PI * 2) / poses)
      const elbow = Math.sin(((frame + 3) * Math.PI * 2) / poses)
      const view = (bank - 3.5) / 3.5
      pen.setTransform(cell / 96, 0, 0, cell / 96, (frame + 0.5) * cell, (bank + 0.5) * cell)
      pen.beginPath()
      pen.moveTo(-3, 1)
      pen.quadraticCurveTo(-2.6, -9, 0, -12)
      pen.quadraticCurveTo(3, -10, 3.5, 1)
      pen.lineTo(2, 9)
      pen.lineTo(6, 19)
      pen.lineTo(0, 14)
      pen.lineTo(-5, 19)
      pen.lineTo(-1.8, 8)
      pen.fill()
      for (const side of [-1, 1]) {
        const fold = Math.abs(view) * 0.4
        const tipX = 44 - flap * flap * 9 - fold * 17 - view * side * 7
        const tipY = 4 - 27 * flap + side * view * 10
        const bend = -9 - 12 * elbow + side * view * 3
        pen.save()
        pen.scale(side, 1)
        pen.beginPath()
        pen.moveTo(0, -4)
        pen.bezierCurveTo(9, -7, 13, bend, 19, bend)
        pen.quadraticCurveTo(28, bend + 1, tipX, tipY)
        pen.quadraticCurveTo(29, bend + 9, 20, bend + 8)
        pen.bezierCurveTo(12, bend + 12, 10, 6, 0, 5)
        pen.fill()
        pen.restore()
      }
    }
  }
  return sheet
}

export type Painter = {
  (data: Float32Array, count: number, w: number, h: number): void
  busy?: () => boolean
}

type Surface = HTMLCanvasElement | OffscreenCanvas

function canvasPainter(target: Surface, sheet: Surface): Painter {
  const ctx = target.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
  const colors: Surface[] = []
  function tint(index: number) {
    if (colors[index]) return colors[index]
    const layer =
      typeof document === 'undefined'
        ? new OffscreenCanvas(sheet.width / 2, sheet.height / 2)
        : document.createElement('canvas')
    layer.width = sheet.width / 2
    layer.height = sheet.height / 2
    const pen = layer.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
    pen.drawImage(sheet, 0, 0, layer.width, layer.height)
    pen.globalCompositeOperation = 'source-in'
    pen.fillStyle = '#' + palette[index].toString(16).padStart(6, '0')
    pen.fillRect(0, 0, layer.width, layer.height)
    colors[index] = layer
    return layer
  }
  return (data, count, w) => {
    const scale = target.width / w
    ctx.resetTransform()
    ctx.clearRect(0, 0, target.width, target.height)
    for (let i = 0; i < count * stride; i += stride) {
      const size = data[i + 2] * scale
      const angle = data[i + 3]
      const sx = (Math.floor(data[i + 4] * poses) % poses) * cell
      const sy = Math.floor(data[i + 5] * banks) * cell
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      ctx.setTransform(cos, sin, -sin, cos, data[i] * scale, data[i + 1] * scale)
      ctx.drawImage(
        tint(Math.round(data[i + 6])),
        sx / 2,
        sy / 2,
        cell / 2,
        cell / 2,
        -size / 2,
        -size / 2,
        size,
        size
      )
    }
  }
}

export function createPainter(target: Surface): Painter {
  const gl = target.getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    preserveDrawingBuffer: true,
    premultipliedAlpha: true,
  }) as WebGL2RenderingContext | null
  if (!gl) return canvasPainter(target, atlas())

  const program = gl.createProgram()!
  function shader(type: number, code: string) {
    const shader = gl!.createShader(type)!
    gl!.shaderSource(shader, '#version 300 es\nprecision highp float;\n' + code)
    gl!.compileShader(shader)
    if (!gl!.getShaderParameter(shader, gl!.COMPILE_STATUS)) throw Error(gl!.getShaderInfoLog(shader)!)
    gl!.attachShader(program, shader)
    gl!.deleteShader(shader)
  }
  shader(
    gl.VERTEX_SHADER,
    `
    layout(location=0) in vec4 bird;
    layout(location=1) in vec2 pose;
    layout(location=2) in float tint;
    uniform vec3 palette[8];
    flat out vec3 feather;
    uniform vec2 viewport;
    uniform vec2 grid;
    out vec2 tex;
    void main() {
      int i = int(tint);
      feather = mix(palette[i], palette[min(7,i+1)],fract(tint));
      vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
      float c = cos(bird.w), s = sin(bird.w);
      vec2 pos = bird.xy + mat2(c,s,-s,c) * ((corner - 0.5) * bird.z);
      gl_Position = vec4((pos / viewport - 0.5) * vec2(2.,-2.), 0., 1.);
      tex = (floor(fract(pose) * grid) + corner) / grid;
    }`
  )
  shader(
    gl.FRAGMENT_SHADER,
    `
    uniform sampler2D sheet;
    flat in vec3 feather;
    in vec2 tex;
    out vec4 color;
    void main() {
      float coverage = texture(sheet, tex).a;
      float a = smoothstep(0.015, 0.69, coverage);
      color = vec4(feather * a, a);
    }`
  )
  gl.linkProgram(program)
  const sheet = atlas()
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!)
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  for (const loc of [0, 1, 2]) {
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, [4, 2, 1][loc], gl.FLOAT, false, stride * 4, [0, 16, 24][loc])
    gl.vertexAttribDivisor(loc, 1)
  }
  gl.uniform3fv(
    gl.getUniformLocation(program, 'palette[0]'),
    palette.flatMap((c) => [c >> 16, (c >> 8) & 255, c & 255]).map((v) => v / 255)
  )
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 4)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.uniform2f(gl.getUniformLocation(program, 'grid'), poses, banks)
  const viewport = gl.getUniformLocation(program, 'viewport')
  return (data, count, w, h) => {
    gl.viewport(0, 0, target.width, target.height)
    gl.uniform2f(viewport, w, h)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW, 0, count * stride)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
  }
}
