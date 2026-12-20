import { bayTime, sunTimes, lightAt, parseTime, stamp } from '../src/hours.ts'
import { Illumination, cols, rows } from '../src/light.ts'
import { Choreography } from '../src/choreography.ts'
import { Draft } from '../src/draft.ts'
import { signal } from '../src/harbor.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { at, pack, unpack, resample, validPath, samples } from '../src/gestures.ts'
import { Current } from '../src/wake.ts'
import { decodeMessage, encodeMessage } from '../src/keepsake.ts'

test('a fast flick and the same line drawn slowly give the same flight', () => {
  const a = { x: 0, y: 1 },
    b = { x: 1, y: 0 }
  const flick = resample([a, b])
  const drag = resample([a, a, { x: 0.12, y: 0.88 }, { x: 0.8, y: 0.2 }, b])
  assert.equal(flick.length, samples)
  assert.equal(pack(flick), pack(drag))
  assert.deepEqual(unpack(pack(flick)), flick)
  assert.deepEqual(at(flick, 0), a)
  assert.deepEqual(at(flick, 1), b)
  assert.deepEqual(resample([a, a]), [])
})

test('the link format is bounded and cannot escape the sea plane', () => {
  for (const invalid of ['.', 'x'.repeat(65), 'x'.repeat(63) + '%', undefined]) {
    assert.equal(validPath(invalid), false)
    assert.throws(() => unpack(invalid))
  }
  const data = unpack('_A_AA_A_'.repeat(8))
  for (let i = 0; i < 513; i++) {
    const { x, y } = at(data, i / 512)
    assert.ok(x >= 0 && x <= 1 && y >= 0 && y <= 1)
  }
})

test('existing text and sketch fragments survive an appended gesture', () => {
  for (const message of [
    { text: 'Qué cielo 🌒' },
    {
      sketch: [
        [
          [0, 0],
          [1, 1],
        ],
      ],
    },
  ]) {
    const hash = encodeMessage(message) + '.' + '_A'.repeat(32)
    const [fragment, path] = hash.split('.')
    assert.deepEqual(decodeMessage(fragment), message)
    assert.ok(validPath(path))
  }
})

test('the air carries a disturbance and returns to rest', () => {
  const flow = new Current()
  flow.turn(0.52, 0.4, 0.6, 0.5, 0.4)
  flow.step()
  const peak = () => Math.max(...flow.x.map(Math.abs), ...flow.y.map(Math.abs))
  const start = peak()
  assert.ok(start > 0.05)
  for (let i = 0; i < 135; i++) flow.step()
  assert.ok(Number.isFinite(peak()) && peak() < 0.05 * start)
})

test('the bay clock crosses midnight in Mazatlán and follows the season', () => {
  assert.deepEqual(bayTime(new Date('2026-01-01T06:59:00Z')), { minutes: 1439, index: 365 })
  assert.deepEqual(bayTime(new Date('2026-01-01T07:00:00Z')), { minutes: 0, index: 1 })
  assert.ok(sunTimes(172).set > sunTimes(355).set)
  for (const index of [1, 80, 172, 266, 355, 366]) {
    const t = sunTimes(index)
    assert.equal(lightAt(t.noon, index).day, 1)
    assert.equal(lightAt(0, index).dark, 1)
    assert.equal(lightAt(t.rise, index).dawn, 1)
    assert.equal(lightAt(t.set, index).day, 0)
    for (let m = 0; m < 1440; m++) {
      const light = lightAt(m, index)
      assert.ok(Object.values(light).every((v) => v >= 0 && v <= 1))
      assert.equal(parseTime(stamp(m).replace(':', '')), m)
    }
  }
  for (const value of ['123', '2400', '1260', '-100', '12:54', null]) assert.equal(parseTime(value), null)
})

test('local illumination changes shade even within a single flight', () => {
  const sample = new Uint8Array(cols * rows * 4)
  const field = new Illumination()
  for (let i = 0; i < sample.length; i += 4) {
    const x = (i / 4) % cols
    if (x >= cols / 2) sample.set(x >= cols * 0.75 ? [240, 178, 134, 255] : [135, 194, 230, 255], i)
  }
  field.update(sample)
  for (const seed of [0, 0.5, 1]) {
    assert.ok(field.shade(-0.1, 1, seed) >= 4)
    assert.ok(field.shade(0.63, 0.5, seed) < 4)
    assert.ok(field.shade(1, 0, seed) > field.shade(0.63, 0.5, seed))
  }
})

test('the cursor wakes the flock, then the letter closes even if the pointer stays', () => {
  for (const hz of [15, 30, 60, 120]) {
    const draft = new Draft(1)
    const bird = new Float32Array(7)
    let peak = 0
    for (let i = 0; i < hz * 3; i++) {
      draft.advance(i < 3 ? 120 : 300, 200, 1 / hz, 110)
      bird.set([285, 184, 10, 0, 0, 0.31, 0])
      if (draft.active) draft.steer(bird, 0, 0, i / hz)
      peak = Math.max(peak, Math.hypot(bird[0] - 285, bird[1] - 184))
    }
    assert.ok(peak > 2 && peak < 125)
    assert.equal(draft.active, false)
    assert.equal(bird[0], 285)
    assert.equal(bird[1], 184)
  }
})

test('different flights settle on the same letters without a jump', () => {
  const passes = new Set()
  for (let seed = 0; seed < 4; seed++) {
    const path = new Choreography(seed)
    const seat = [412, 282]
    const state = [0.32, 0.79, 0.72, 0.91]
    for (let i = 0; i <= 342; i++) {
      path.begin(i / 60, 1280, 720)
      path.arrive(...seat, ...state)
      if (i === 150) assert.deepEqual([path.x, path.y, path.scale], [...seat, 1])
      path.pass(...seat, 0.321, ...state)
      if (i === 90) passes.add(Math.round(path.x))
      if (i === 342) assert.deepEqual([path.x, path.y, path.scale], [...seat, 1])
      assert.ok([path.x, path.y, path.bank, path.scale].every(Number.isFinite) && path.scale > 0)
    }
  }
  assert.equal(passes.size, 4)
})

test('the light on shore and the lamp at sea answer in sequence', () => {
  const read = (n, reply) => Array.from({ length: n }, (_, i) => signal((i + 0.5) * 0.24, reply)).join('')
  assert.equal(read(12, false), '111011101000')
  assert.equal(read(19, true), '0000000000001011101')
})
