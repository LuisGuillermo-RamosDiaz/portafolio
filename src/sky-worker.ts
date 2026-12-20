import { renderer, type Sky } from './bay'

type Scene = { surface?: OffscreenCanvas; w: number; h: number; state: Sky; water: boolean }
let screen: OffscreenCanvas
let paint: Awaited<ReturnType<typeof renderer>>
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
async function compile() {
  try {
    paint = await renderer(screen, (pixels) => postMessage(pixels))
    postMessage('ready')
    if (latest) draw(latest, true)
  } catch {
    postMessage('fallback')
  }
}
self.onmessage = ({ data }: MessageEvent<Scene>) => {
  if (data.surface) {
    screen = data.surface
    screen.addEventListener('webglcontextlost', (event) => event.preventDefault())
    screen.addEventListener('webglcontextrestored', compile)
    void compile()
    return
  }
  latest = data
  draw(data)
}
