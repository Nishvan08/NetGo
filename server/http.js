// Outbound HTTP with timeouts, a polite User-Agent, a small TTL cache and in-flight de-duplication.
import { config } from './config.js'

export class UpstreamError extends Error {
  constructor(message, status = 502) { super(message); this.status = status }
}

export class TtlCache {
  constructor(max = 500) { this.max = max; this.map = new Map() }
  get(k) {
    const e = this.map.get(k)
    if (!e) return undefined
    if (e.exp < Date.now()) { this.map.delete(k); return undefined }
    this.map.delete(k); this.map.set(k, e) // LRU bump
    return e.v
  }
  set(k, v, ttlMs) {
    this.map.set(k, { v, exp: Date.now() + ttlMs })
    if (this.map.size > this.max) this.map.delete(this.map.keys().next().value)
  }
}

const cache = new TtlCache(800)
const inflight = new Map()

// Per-host politeness: at most one request at a time per host, spaced by a minimum gap.
const GAP_MS = { 'commons.wikimedia.org': 500, 'upload.wikimedia.org': 1000, 'archive.org': 300, 'api.themoviedb.org': 0 }
const queues = new Map()
function throttled(url, run) {
  const host = new URL(url).hostname
  const gap = GAP_MS[host] ?? 100
  if (!gap) return run()
  const prev = queues.get(host) || Promise.resolve()
  const next = prev.catch(() => {}).then(async () => { try { return await run() } finally { await new Promise((r) => setTimeout(r, gap)) } })
  queues.set(host, next)
  return next
}

export async function fetchJson(url, { ttl = 10 * 60_000, headers = {}, timeout = 15_000 } = {}) {
  const key = url + JSON.stringify(headers)
  const hit = cache.get(key)
  if (hit !== undefined) return hit
  if (inflight.has(key)) return inflight.get(key)
  const p = (async () => {
    let res
    // Back off and retry when a source rate-limits us (honours Retry-After, up to ~45 s in total).
    for (let attempt = 0; ; attempt++) {
      res = await throttled(url, () => fetch(url, { headers: { 'User-Agent': config.userAgent, Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(timeout) }))
        .catch((e) => { throw new UpstreamError(`Could not reach ${new URL(url).host}: ${e.name === 'TimeoutError' ? 'timed out' : e.cause?.code || e.cause?.message || e.message}`) })
      if (res.status !== 429 || attempt >= 3) break
      res.body?.cancel().catch(() => {})
      const wait = Math.min(20_000, (Number(res.headers.get('retry-after')) || 0) * 1000 || 4000 * 2 ** attempt)
      await new Promise((r) => setTimeout(r, wait))
    }
    if (res.status === 429) throw new UpstreamError(`${new URL(url).host} is rate-limiting requests — wait a minute and try again.`, 503)
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      throw new UpstreamError(body.status_message || body.error?.info || `${new URL(url).host} responded ${res.status}`, res.status === 404 ? 404 : 502)
    }
    const json = await res.json()
    if (ttl) cache.set(key, json, ttl)
    return json
  })().finally(() => inflight.delete(key))
  inflight.set(key, p)
  return p
}

// Legacy single-byte code pages commonly used by old .srt files, by language.
const LEGACY = { ar: 'windows-1256', fa: 'windows-1256', ur: 'windows-1256', he: 'windows-1255', ru: 'windows-1251', bg: 'windows-1251', uk: 'windows-1251', mk: 'windows-1251', sr: 'windows-1251', el: 'windows-1253', gr: 'windows-1253', tr: 'windows-1254', cs: 'windows-1250', cz: 'windows-1250', pl: 'windows-1250', hu: 'windows-1250', hr: 'windows-1250', sk: 'windows-1250', ro: 'windows-1250', vi: 'windows-1258', th: 'windows-874', ja: 'shift_jis', jp: 'shift_jis', zh: 'gbk', ko: 'euc-kr' }

/** Decode subtitle bytes: UTF-8/UTF-16 when valid, otherwise the usual legacy code page for the language. */
export function decodeText(buf, lang = '') {
  const b = new Uint8Array(buf)
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b)
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b)
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b) } catch { /* not UTF-8 */ }
  const enc = LEGACY[String(lang).toLowerCase().split('-')[0]] || 'windows-1252'
  try { return new TextDecoder(enc).decode(b) } catch { return new TextDecoder('windows-1252').decode(b) }
}

export async function fetchText(url, { timeout = 20_000, maxBytes = 2_000_000, lang } = {}) {
  const res = await throttled(url, () => fetch(url, { headers: { 'User-Agent': config.userAgent }, signal: AbortSignal.timeout(timeout), redirect: 'follow' }))
    .catch((e) => { throw new UpstreamError(`Could not reach ${new URL(url).host}: ${e.cause?.code || e.message}`) })
  if (!res.ok) throw new UpstreamError(`${new URL(url).host} responded ${res.status}`, res.status === 404 ? 404 : 502)
  const len = Number(res.headers.get('content-length') || 0)
  if (len > maxBytes) throw new UpstreamError('File too large', 413)
  const buf = await res.arrayBuffer()
  if (buf.byteLength > maxBytes) throw new UpstreamError('File too large', 413)
  return decodeText(buf, lang)
}

/** Probe a media URL with a 1-byte range request (cheaper than downloading). */
export async function probeMedia(url, { timeout = 12_000, retries = 2 } = {}) {
  try {
    let res
    for (let attempt = 0; ; attempt++) {
      res = await throttled(url, () => fetch(url, { headers: { 'User-Agent': config.userAgent, Range: 'bytes=0-0' }, redirect: 'follow', signal: AbortSignal.timeout(timeout) }))
      res.body?.cancel().catch(() => {})
      if (res.status !== 429 || attempt >= retries) break
      await new Promise((r) => setTimeout(r, Math.min(20_000, (Number(res.headers.get('retry-after')) || 0) * 1000 || 5000 * 2 ** attempt)))
    }
    // Rate limiting says nothing about whether the file exists.
    if (res.status === 429) return { ok: false, rateLimited: true, status: 429, type: '', error: 'Rate-limited by the host' }
    const type = res.headers.get('content-type') || ''
    const ok = (res.status === 200 || res.status === 206) && /video|mpegurl|octet-stream|quicktime|ogg|dash/i.test(type)
    return { ok, status: res.status, type, error: ok ? null : `HTTP ${res.status}${type ? ` (${type})` : ''}` }
  } catch (e) {
    return { ok: false, status: 0, type: '', error: e.name === 'TimeoutError' ? 'Timed out' : e.message }
  }
}
