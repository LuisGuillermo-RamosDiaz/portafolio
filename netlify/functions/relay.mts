import { getDeployStore, getStore } from '@netlify/blobs'
import type { Config, Context } from '@netlify/functions'
import { opening, validPath, type Flight } from '../../src/gestures'

export const config: Config = {
  path: '/api/relay',
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ['ip', 'domain'] }
}

const storeName = 'guillermo-ramos-flight-relay-v1'
const uuid = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/
const maxBytes = 512
const historySize = 32

type Submission = { nonce: string, path: string, partnerId: number }
type State = { total: number, recent: { nonce: string, entry: Flight }[] }

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

function validSubmission(value: unknown): value is Submission {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 3) return false
  const { nonce, path, partnerId } = value as Partial<Submission>
  return typeof nonce === 'string' && uuid.test(nonce)
    && validPath(path)
    && typeof partnerId === 'number' && Number.isSafeInteger(partnerId) && partnerId >= 0
}

async function readSubmission(request: Request): Promise<Submission | Response> {
  const origin = new URL(request.url).origin
  if (request.headers.get('origin') !== origin) return reply({ error: 'origin' }, 403)
  const mime = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  if (mime !== 'application/json') return reply({ error: 'content-type' }, 415)
  if (Number(request.headers.get('content-length')) > maxBytes) return reply({ error: 'size' }, 413)
  if (!request.body) return reply({ error: 'body' }, 400)

  // Enforce the limit even for streamed requests without a declared length.
  const reader = request.body.getReader()
  const bytes = new Uint8Array(maxBytes)
  let length = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (length + value.length > maxBytes) {
      await reader.cancel()
      return reply({ error: 'size' }, 413)
    }
    bytes.set(value, length)
    length += value.length
  }

  try {
    const data: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, length)))
    if (validSubmission(data)) return data
  } catch {
    return reply({ error: 'json' }, 400)
  }
  return reply({ error: 'flight' }, 400)
}

export default async function relay(request: Request, context: Context): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'POST') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, POST' } })
  }

  try {
    const submission = request.method === 'POST' ? await readSubmission(request) : null
    if (submission instanceof Response) return submission

    // Only the published site carries its relay over to the next deployment.
    const store = context.deploy.published ? getStore(storeName) : getDeployStore(storeName)
    for (let attempt = 0; attempt < 5; attempt++) {
      const snapshot = await store.getWithMetadata('current', { type: 'json', consistency: 'strong' })
      const state: State = snapshot?.data ?? { total: 0, recent: [] }
      if (!submission) {
        return reply({ total: state.total, entries: state.recent.slice(0, 8).map(item => item.entry) })
      }

      const { nonce, path, partnerId } = submission
      const previous = state.recent.find(item => item.nonce === nonce)?.entry
      if (previous) {
        if (previous.path !== path || previous.partnerId !== partnerId) return reply({ error: 'nonce' }, 409)
        return reply(previous)
      }
      const partner = partnerId === 0 ? opening : state.recent.find(item => item.entry.id === partnerId)?.entry.path
      if (!partner) return reply({ error: 'expired' }, 409)

      // Commit the turn, its replay receipt and the counter in a single conditional write.
      const entry: Flight = { id: state.total + 1, path, partner, partnerId, time: Date.now() }
      const next: State = { total: entry.id, recent: [{ nonce, entry }, ...state.recent.slice(0, historySize - 1)] }
      const condition = snapshot ? { onlyIfMatch: snapshot.etag } : { onlyIfNew: true }
      const result = await store.setJSON('current', next, condition)
      if (result.modified) return reply(entry)
      if (attempt < 4) await new Promise(resolve => setTimeout(resolve, 10 * 2 ** attempt * Math.random()))
    }
    return reply({ error: 'busy' }, 503)
  } catch {
    return reply({ error: 'unavailable' }, 503)
  }
}
