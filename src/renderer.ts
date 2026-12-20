import { createPainter, type Painter } from './wings'

export type FrameData = {
  birds: Float32Array
  count: number
  width: number
  height: number
  pixelsX: number
  pixelsY: number
}

// Keep a single frame in flight. If the GPU falls behind, skip directly to
// the newest positions rather than accumulating a queue of old gestures.
export function livePainter(canvas: HTMLCanvasElement): Painter {
  if (!window.Worker || !window.OffscreenCanvas || !OffscreenCanvas.prototype.transferToImageBitmap) {
    canvas.classList.add('painted')
    return createPainter(canvas)
  }
  let worker: Worker
  try {
    worker = new Worker('/flight-worker.js', { type: 'module' })
  } catch {
    canvas.classList.add('painted')
    return createPainter(canvas)
  }
  let latest: FrameData
  let revision = 0
  let pending = false
  let recycled: Float32Array | undefined
  let surface: ImageBitmapRenderingContext | CanvasRenderingContext2D | null = null
  let fallback: Painter | undefined

  function post() {
    pending = true
    const birds = recycled?.length === latest.birds.length ? recycled : new Float32Array(latest.birds.length)
    birds.set(latest.birds)
    recycled = undefined
    worker.postMessage({ ...latest, birds, revision }, [birds.buffer])
  }

  worker.onmessage = ({ data }) => {
    pending = false
    recycled = data.birds
    const image: ImageBitmap = data.frame
    if (canvas.width === image.width && canvas.height === image.height) {
      surface ??= canvas.getContext('bitmaprenderer') ?? canvas.getContext('2d')!
      if ('transferFromImageBitmap' in surface) surface.transferFromImageBitmap(image)
      else {
        surface.clearRect(0, 0, canvas.width, canvas.height)
        surface.drawImage(image, 0, 0)
      }
      canvas.classList.add('painted')
    }
    image.close()
    if (revision !== data.revision) post()
  }

  worker.onerror = () => {
    worker.terminate()
    // A canvas can only have one context type. If the worker fails after
    // painting, draw into a fresh surface with the existing canvas's size.
    if (surface) {
      const local = document.createElement('canvas')
      const paint = createPainter(local)
      fallback = (birds, count, w, h) => {
        if (local.width !== canvas.width || local.height !== canvas.height) {
          local.width = canvas.width
          local.height = canvas.height
        }
        paint(birds, count, w, h)
        if (surface && 'transferFromImageBitmap' in surface) {
          createImageBitmap(local).then((image) =>
            (surface as ImageBitmapRenderingContext).transferFromImageBitmap(image)
          )
        } else if (surface) {
          surface.clearRect(0, 0, canvas.width, canvas.height)
          surface.drawImage(local, 0, 0)
        }
      }
    } else {
      fallback = createPainter(canvas)
    }
    if (latest) fallback(latest.birds, latest.count, latest.width, latest.height)
    canvas.classList.add('painted')
  }

  const draw: Painter = (birds, count, width, height) => {
    if (fallback) return fallback(birds, count, width, height)
    latest = { birds, count, width, height, pixelsX: canvas.width, pixelsY: canvas.height }
    revision++
    if (!pending) post()
  }
  draw.busy = () => !fallback && pending
  return draw
}
