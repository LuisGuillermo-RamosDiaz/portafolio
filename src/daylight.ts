import type { Light } from './light'
import { renderer, software, type Sky } from './bay'

// Give the first frame to a lightweight renderer. Expensive GPU compilation
// runs off the main thread while navigation and the flock are already live.
export function daylight(base: HTMLCanvasElement, light: Light) {
  let first: ReturnType<typeof software> | undefined = software(base, light)
  let view = base
  // Older Safari builds may expose WebGL 2 without transferring the canvas.
  if (!window.Worker || !window.OffscreenCanvas || !('transferControlToOffscreen' in base)) {
    const local = document.createElement('canvas')
    local.id = 'scenery'
    local.setAttribute('aria-hidden', 'true')
    let current = first
    let last: Sky | undefined
    renderer(local, light)
      .then((paint) => {
        current = paint
        base.after(local)
        view = local
        if (last) frame(last, false)
      })
      .catch(() => local.remove())
    function frame(state: Sky, waterOnly: boolean) {
      if (local.width !== base.width || local.height !== base.height) {
        local.width = base.width
        local.height = base.height
        waterOnly = false
      }
      last = state
      current(state, waterOnly)
    }
    return {
      get view() {
        return view
      },
      render: frame,
    }
  }
  let worker: Worker | undefined
  let latest: Sky | undefined
  let busy = true,
    pending = false,
    full = true
  const send = () => {
    if (!worker || !latest || busy) return
    busy = true
    pending = false
    worker.postMessage({ state: latest, w: base.width, h: base.height, water: !full })
    full = false
  }
  let front: HTMLCanvasElement | undefined
  function fallback() {
    worker?.terminate()
    worker = undefined
    front?.remove()
    first = software(base, light)
    view = base
    if (latest) first(latest)
  }
  if (window.Worker && window.OffscreenCanvas && 'transferControlToOffscreen' in base) {
    try {
      front = document.createElement('canvas')
      front.id = 'scenery'
      front.setAttribute('aria-hidden', 'true')
      front.style.opacity = '0'
      base.after(front)
      worker = new Worker('/sky-worker.js', { type: 'module' })
      worker.onerror = fallback
      worker.onmessage = ({ data }) => {
        if (data instanceof Uint8Array) return light(data)
        if (data === 'fallback') return fallback()
        if (data === 'painted' && front && first) {
          first = undefined
          front.style.opacity = '1'
          view = front
        }
        busy = false
        if (pending) send()
      }
      const surface = front.transferControlToOffscreen()
      worker.postMessage({ surface }, [surface])
    } catch {
      fallback()
    }
  }
  return {
    get view() {
      return view
    },
    render(state: Sky, waterOnly: boolean) {
      latest = state
      if (!waterOnly) full = true
      if (first) first(state, waterOnly)
      if (worker) {
        pending = true
        send()
      }
    },
  }
}
