// Viewing-state sync: keeps profiles, watch progress, history, My List and settings on the server so they
// survive a new browser, another device or a move to a new domain. There are no accounts: a random sync
// code (shown in Account → Sync) is the credential, and only its SHA-256 hash is stored.
import crypto from 'node:crypto'
import { db } from './db.js'

db.exec(`
CREATE TABLE IF NOT EXISTS sync_state (
  key_hash   TEXT PRIMARY KEY,
  payload    TEXT NOT NULL DEFAULT '{}',
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
`)

const MAX_BYTES = 1_000_000
const hash = (key) => crypto.createHash('sha256').update(key).digest('hex')
const KEY_RE = /^[A-Za-z0-9_-]{32,64}$/
const err = (message, status) => Object.assign(new Error(message), { status })

function keyFrom(req) {
  const k = (req.get('authorization') || '').replace(/^Sync\s+/i, '').trim()
  if (!KEY_RE.test(k)) throw err('Missing or malformed sync code', 401)
  return k
}

// Basic abuse protection: per-IP budget for sync calls.
const hits = new Map()
export function syncLimiter(req, res, next) {
  const now = Date.now()
  const a = (hits.get(req.ip) || []).filter((t) => now - t < 10 * 60_000)
  if (a.length >= 300) return res.status(429).json({ error: 'Too many sync requests — try again shortly.' })
  a.push(now); hits.set(req.ip, a)
  if (hits.size > 5000) hits.delete(hits.keys().next().value)
  next()
}

export function createSync() {
  const key = crypto.randomBytes(24).toString('base64url')
  db.prepare('INSERT INTO sync_state (key_hash) VALUES (?)').run(hash(key))
  return { key }
}

export function getSync(req) {
  const row = db.prepare('SELECT payload, updated_at FROM sync_state WHERE key_hash = ?').get(hash(keyFrom(req)))
  if (!row) throw err('Unknown sync code', 404)
  return { state: JSON.parse(row.payload), updatedAt: row.updated_at }
}

/** Store the client's state. Each section carries its own timestamp; newer sections win. */
export function putSync(req) {
  const h = hash(keyFrom(req))
  const row = db.prepare('SELECT payload FROM sync_state WHERE key_hash = ?').get(h)
  if (!row) throw err('Unknown sync code', 404)
  const incoming = req.body?.state
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) throw err('Invalid state', 400)
  const current = JSON.parse(row.payload)
  const merged = mergeState(current, incoming)
  const text = JSON.stringify(merged)
  if (text.length > MAX_BYTES) throw err('Sync data too large', 413)
  db.prepare("UPDATE sync_state SET payload = ?, updated_at = datetime('now') WHERE key_hash = ?").run(text, h)
  return { state: merged }
}

const sec = (v) => v && typeof v === 'object' && Number.isFinite(v.at) && 'value' in v
const newer = (a, b) => (sec(b) && (!sec(a) || b.at > a.at) ? b : a)

/** state = { profiles: {at, value}, settings: {at, value}, data: { [profileId]: {at, value} } } */
export function mergeState(a = {}, b = {}) {
  const out = { profiles: newer(a.profiles, b.profiles), settings: newer(a.settings, b.settings), data: { ...(a.data || {}) } }
  for (const [pid, v] of Object.entries(b.data || {})) {
    if (!/^[\w-]{1,40}$/.test(pid)) continue
    out.data[pid] = newer(out.data[pid], v)
  }
  for (const k of ['profiles', 'settings']) if (!sec(out[k])) delete out[k]
  return out
}
