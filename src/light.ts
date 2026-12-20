// The scene is sampled before the flock or UI is composited. A small linear
// field is sufficient for the broad changes in cloud, horizon and sun light.
export const cols = 128,
  rows = 72
export type Light = (pixels: Uint8Array) => void
export const palette = [0x07162c, 0x12132b, 0x32132c, 0x501a27, 0xb4e7ff, 0xe4f1ff, 0xffefd4, 0xffdb9d]
const { min, max, floor } = Math

export class Illumination {
  private luma = new Float32Array(cols * rows)
  private warmth = new Float32Array(cols * rows)
  constructor() {
    this.luma.fill(160)
    this.warmth.fill(1)
  }
  update(pixels: Uint8Array) {
    for (let i = 0; i < cols * rows; i++) {
      const r = pixels[i * 4],
        g = pixels[i * 4 + 1],
        b = pixels[i * 4 + 2]
      this.luma[i] = r * 0.24 + g * 0.65 + b * 0.11
      this.warmth[i] = 1 + (r - b) * 0.019
    }
  }
  shade(x: number, y: number, seed = 0.5) {
    const u = min(cols - 1.001, max(0, x * cols - 0.5)),
      v = min(rows - 1.001, max(0, y * rows - 0.5))
    const i = floor(v) * cols + floor(u)
    const a = u - floor(u),
      b = v - floor(v)
    const light = sample(this.luma, i, a, b)
    const heat = sample(this.warmth, i, a, b)
    // Never blend through middle grey. Stagger the change across a flock
    // while preserving the contrast of each individual silhouette.
    const pale = light < 119 + (seed - 0.5) * 14
    return (pale ? 4 : 0) + min(3, max(0, heat + (seed - 0.5) * 0.56))
  }
}

function sample(data: Float32Array, i: number, a: number, b: number) {
  return (
    (1 - b) * (data[i] * (1 - a) + data[i + 1] * a) + b * (data[i + cols] * (1 - a) + data[i + cols + 1] * a)
  )
}
