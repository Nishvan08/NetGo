// Admin authentication: one password from ADMIN_PASSWORD, exchanged for a short-lived HMAC-signed token.
import crypto from 'node:crypto'
import { config } from './config.js'

const TTL_MS = 8 * 60 * 60_000
const b64 = (s) => Buffer.from(s).toString('base64url')
const sign = (payload) => crypto.createHmac('sha256', config.sessionSecret).update(payload).digest('base64url')

export const adminEnabled = () => config.adminPassword.length >= 8

export function checkPassword(pw) {
  if (!adminEnabled()) return false
  const a = crypto.createHash('sha256').update(String(pw || '')).digest()
  const b = crypto.createHash('sha256').update(config.adminPassword).digest()
  return crypto.timingSafeEqual(a, b)
}

export function issueToken() {
  const payload = b64(JSON.stringify({ role: 'admin', exp: Date.now() + TTL_MS }))
  return { token: `${payload}.${sign(payload)}`, expiresAt: Date.now() + TTL_MS }
}

export function verifyToken(token) {
  const [payload, sig] = String(token || '').split('.')
  if (!payload || !sig) return false
  const expected = sign(payload)
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false
  try {
    const p = JSON.parse(Buffer.from(payload, 'base64url').toString())
    return p.role === 'admin' && p.exp > Date.now()
  } catch { return false }
}

export const isAdminRequest = (req) => verifyToken((req.get('authorization') || '').replace(/^Bearer\s+/i, ''))

export function requireAdmin(req, res, next) {
  if (!adminEnabled()) return res.status(503).json({ error: 'Admin is disabled. Set ADMIN_PASSWORD (8+ characters) in .env and restart the server.' })
  if (!isAdminRequest(req)) return res.status(401).json({ error: 'Admin sign-in required' })
  next()
}

// Simple in-memory limiter for the login endpoint.
const attempts = new Map()
export function loginLimiter(req, res, next) {
  const key = req.ip
  const now = Date.now()
  const a = (attempts.get(key) || []).filter((t) => now - t < 15 * 60_000)
  if (a.length >= 10) return res.status(429).json({ error: 'Too many sign-in attempts. Try again in 15 minutes.' })
  a.push(now); attempts.set(key, a)
  next()
}
