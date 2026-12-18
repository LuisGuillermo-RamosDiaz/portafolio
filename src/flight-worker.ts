import { createPainter } from './wings'
import type { FrameData } from './renderer'

const surface = new OffscreenCanvas(1,1)
let paint = createPainter(surface)
surface.addEventListener('webglcontextlost', e => e.preventDefault())
surface.addEventListener('webglcontextrestored', () => { paint = createPainter(surface) })

self.onmessage = ({ data }: MessageEvent<FrameData & { revision:number }>) => {
  const { birds, count, width, height, pixelsX, pixelsY, revision } = data
  if (surface.width !== pixelsX || surface.height !== pixelsY) {
    surface.width = pixelsX
    surface.height = pixelsY
  }
  paint(birds, count, width, height)
  const frame = surface.transferToImageBitmap()
  self.postMessage({ birds, revision, frame }, { transfer: [frame, birds.buffer] })
}
