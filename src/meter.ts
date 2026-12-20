import { cols, rows, type Light } from './light'
import type { Sky } from './bay'

// The sky and the flock render independently. Meter only a changed sky,
// never a water-only pass. Flip the GL sample into top-left coordinates.
export function meter(read: () => void) {
  let last: Sky | undefined
  let aspect = 0
  return (s: Sky, ratio: number) => {
    if (
      last &&
      aspect === ratio &&
      last.day === s.day &&
      last.dawn === s.dawn &&
      last.dark === s.dark &&
      last.storm === s.storm &&
      last.x === s.x &&
      last.y === s.y &&
      Math.abs(last.flash - s.flash) < 0.09 &&
      last.boltX === s.boltX &&
      s.time - last.time < (s.storm ? 0.32 : 2.4)
    )
      return
    aspect = ratio
    last = { ...s }
    read()
  }
}

export function softwareMeter(canvas: HTMLCanvasElement | OffscreenCanvas, light: Light) {
  const small =
    typeof document === 'undefined' ? new OffscreenCanvas(cols, rows) : document.createElement('canvas')
  small.width = cols
  small.height = rows
  const ctx = small.getContext('2d', { willReadFrequently: true }) as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D
  return meter(() => {
    ctx.drawImage(canvas, 0, 0, cols, rows)
    light(new Uint8Array(ctx.getImageData(0, 0, cols, rows).data.buffer))
  })
}

export function gpuMeter(gl: WebGL2RenderingContext, light: Light, offline: boolean) {
  const frame = gl.createFramebuffer()
  const buffer = gl.createRenderbuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
  gl.bindRenderbuffer(gl.RENDERBUFFER, buffer)
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, cols, rows)
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, buffer)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  const pixels = new Uint8Array(cols * rows * 4)
  const pack = offline ? null : gl.createBuffer()
  if (pack) {
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack)
    gl.bufferData(gl.PIXEL_PACK_BUFFER, pixels.byteLength, gl.STREAM_READ)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
  }
  let pending = false,
    again = false
  function read() {
    if (pending) {
      again = true
      return
    }
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, frame)
    gl.blitFramebuffer(
      0,
      0,
      gl.drawingBufferWidth,
      gl.drawingBufferHeight,
      0,
      rows,
      cols,
      0,
      gl.COLOR_BUFFER_BIT,
      gl.LINEAR
    )
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, frame)
    // Export is deterministic. Live sampling can finish after the next paint.
    if (!pack) {
      gl.readPixels(0, 0, cols, rows, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
      light(pixels)
      return
    }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack)
    gl.readPixels(0, 0, cols, rows, gl.RGBA, gl.UNSIGNED_BYTE, 0)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!
    gl.flush()
    pending = true
    function collect() {
      if (gl.isContextLost()) return
      const status = gl.clientWaitSync(fence, 0, 0)
      if (status === gl.TIMEOUT_EXPIRED) {
        setTimeout(collect, 8)
        return
      }
      gl.deleteSync(fence)
      pending = false
      if (status !== gl.WAIT_FAILED) {
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack)
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, pixels)
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
        light(pixels)
      }
      if (again) {
        again = false
        read()
      }
    }
    setTimeout(collect, 8)
  }
  return meter(read)
}
