import assert from 'node:assert/strict'
import { test } from 'node:test'
import { at, pack, unpack, resample, validPath, samples } from '../src/gestures.ts'
import { Current } from '../src/wake.ts'
import { decodeMessage, encodeMessage } from '../src/keepsake.ts'

test('a fast flick and the same line drawn slowly give the same flight', () => {
  const a = { x: 0, y: 1 }, b = { x: 1, y: 0 }
  const flick = resample([a,b])
  const drag = resample([a,a,{ x:.12, y:.88 },{ x:.8, y:.2 },b])
  assert.equal(flick.length, samples)
  assert.equal(pack(flick), pack(drag))
  assert.deepEqual(unpack(pack(flick)), flick)
  assert.deepEqual(at(flick,0), a)
  assert.deepEqual(at(flick,1), b)
  assert.deepEqual(resample([a,a]), [])
})

test('the link format is bounded and cannot escape the sea plane', () => {
  for (const invalid of ['.', 'x'.repeat(65), 'x'.repeat(63)+'%', undefined]) {
    assert.equal(validPath(invalid), false)
    assert.throws(() => unpack(invalid))
  }
  const data = unpack('_A_AA_A_'.repeat(8))
  for(let i=0;i<513;i++) {
    const {x,y} = at(data,i/512)
    assert.ok(x>=0 && x<=1 && y>=0 && y<=1)
  }
})

test('existing text and sketch fragments survive an appended gesture', () => {
  for (const message of [{text:'Qué cielo 🌒'},{sketch:[[[0,0],[1,1]]]}]) {
    const hash = encodeMessage(message) + '.' + '_A'.repeat(32)
    const [fragment,path] = hash.split('.')
    assert.deepEqual(decodeMessage(fragment),message)
    assert.ok(validPath(path))
  }
})

test('the air carries a disturbance and returns to rest', () => {
  const flow = new Current()
  flow.turn(.52,.4,.6,.5,.4)
  flow.step()
  const peak = () => Math.max(...flow.x.map(Math.abs), ...flow.y.map(Math.abs))
  const start = peak()
  assert.ok(start > .05)
  for(let i=0;i<135;i++) flow.step()
  assert.ok(Number.isFinite(peak()) && peak() < .05*start)
})
