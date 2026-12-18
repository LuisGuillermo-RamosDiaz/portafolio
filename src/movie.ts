import {
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  WebMOutputFormat,
  canEncodeVideo,
} from 'mediabunny'
import { createFlock } from './flock'
import type { Message } from './keepsake'
import { renderer, type Sky } from './bay'
import { weather } from './weather'
import type { Point } from './gestures'

// Render against a fixed clock so encoding speed cannot change the flight.
export async function film(
  message: Message,
  sky: Sky,
  path: Point[],
  portrait: boolean,
  signal: AbortSignal,
  progress: (percent: number) => void
) {
  const scene = document.createElement('canvas')
  const birds = document.createElement('canvas')
  const width = (birds.width = scene.width = portrait ? 900 : 1600)
  const height = (birds.height = scene.height = portrait ? 1600 : 900)
  const ctx = scene.getContext('2d', { alpha: false })!
  const frameRate = 30
  const frames = frameRate * 7
  const bitrate = 9_000_000
  const mp4 = await canEncodeVideo('avc', { width, height, bitrate, frameRate })
  const output = new Output({
    format: mp4 ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(),
    target: new BufferTarget(),
  })
  const source = new CanvasSource(scene, { codec: mp4 ? 'avc' : 'vp9', bitrate })
  output.addVideoTrack(source, { frameRate })
  const flock = createFlock(birds, true)
  flock.form(message)
  flock.carry(path)
  const coast = document.createElement('canvas'),
    climate = document.createElement('canvas')
  coast.width = climate.width = width
  coast.height = climate.height = height
  const paint = await renderer(coast),
    effects = weather(climate)
  const night = sky.dark || sky.storm || sky.y < 0.35
  const start = sky.time
  await output.start()
  try {
    for (let i = 0; i < frames; i++) {
      signal.throwIfAborted()
      const seconds = i / frameRate
      flock.sample(seconds)
      sky.time = start + seconds
      sky.age += 1 / frameRate
      const first = seconds - 0.8
      const last = seconds - 4.93
      if (sky.storm) {
        sky.flash = first < 0 ? 0 : Math.min(1, 1.4 * Math.exp(-3 * (last >= 0 ? last : first)))
        sky.boltX = last >= 0 ? 0.27 : (path.at(-1)?.x ?? 0.72)
      }
      paint(sky, !sky.storm && i % 6 !== 0)
      const phase = first < 0 ? 3 : sky.storm ? 1 + first * 0.56 : first / 1.46
      effects(sky, path, phase)
      ctx.drawImage(coast, 0, 0)
      ctx.drawImage(climate, 0, 0)
      ctx.save()
      if (night) ctx.filter = 'invert(1)'
      ctx.drawImage(birds, 0, 0)
      ctx.restore()
      ctx.save()
      ctx.textAlign = 'center'
      ctx.fillStyle = '#fff'
      ctx.shadowColor = '#000'
      ctx.shadowBlur = 5
      ctx.font = '570 22px Figtree'
      ctx.fillText('guillermoramos.dev', width / 2, height * 0.955)
      ctx.restore()
      await source.add(seconds, 1 / frameRate)
      if (i % 4 === 0) {
        progress(Math.floor((i / frames) * 100))
        await new Promise((resolve) => setTimeout(resolve, 0))
      }
    }
    await output.finalize()
    signal.throwIfAborted()
    const blob = new Blob([output.target.buffer!], { type: mp4 ? 'video/mp4' : 'video/webm' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = mp4 ? 'flight.mp4' : 'flight.webm'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  } catch (error) {
    if (output.state !== 'finalized') await output.cancel()
    throw error
  } finally {
    coast.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()
    birds.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
