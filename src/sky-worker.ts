import { renderer, type Sky } from './bay'

type Scene = { surface?: OffscreenCanvas; w: number; h: number; state: Sky; water: boolean }
let screen: OffscreenCanvas
let paint: ReturnType<typeof renderer>
let latest: Scene

function draw(scene: Scene, force = false) {
  const changed = screen.width !== scene.w || screen.height !== scene.h
  if (changed) {
    screen.width = scene.w
    screen.height = scene.h
  }
  paint(scene.state, scene.water && !changed && !force)
  postMessage('painted')
}
self.onmessage = ({ data }: MessageEvent<Scene>) => {
  if (data.surface) {
    screen = data.surface
    paint = renderer(screen)
    screen.addEventListener('webglcontextlost', (event) => event.preventDefault())
    screen.addEventListener('webglcontextrestored', () => {
      paint = renderer(screen)
      if (latest) draw(latest, true)
    })
    postMessage('ready')
    return
  }
  latest = data
  draw(data)
}
