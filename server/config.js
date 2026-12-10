// Server configuration. Secrets are read from the process environment (or a local .env file)
// and are NEVER sent to the browser.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

const root = path.resolve(import.meta.dirname, '..')
// Variables already set by the host (Docker, Render, the shell) take precedence over .env files.
const preset = { ...process.env }
for (const f of ['.env', '.env.local']) {
  const p = path.join(root, f)
  if (fs.existsSync(p)) { try { process.loadEnvFile(p) } catch { /* ignore malformed */ } }
}
Object.assign(process.env, preset)

const env = process.env
export const config = {
  root,
  // In dev (--dev) the API always uses API_PORT/8787 so it never collides with Vite's PORT.
  port: Number(process.argv.includes('--dev') ? env.API_PORT || 8787 : env.PORT || env.API_PORT || 8787),
  isProd: env.NODE_ENV === 'production',
  // TMDB: server-side only. The legacy VITE_* names are accepted so existing .env files keep working,
  // but the frontend no longer reads them, so they are not bundled into the client.
  tmdbToken: (env.TMDB_READ_TOKEN || env.VITE_TMDB_READ_TOKEN || '').trim(),
  tmdbKey: (env.TMDB_API_KEY || env.VITE_TMDB_API_KEY || '').trim(),
  region: (env.TMDB_REGION || env.VITE_TMDB_REGION || 'US').trim().toUpperCase(),
  // Streaming territory used for licensing checks (ISO 3166-1). Defaults to the TMDB region.
  territory: (env.STREAM_TERRITORY || env.TMDB_REGION || env.VITE_TMDB_REGION || 'US').trim().toUpperCase(),
  adminPassword: env.ADMIN_PASSWORD || '',
  sessionSecret: env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  dbPath: path.resolve(root, env.DATABASE_PATH || 'data/netgo.db'),
  allowedOrigins: (env.ALLOWED_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173').split(',').map((s) => s.trim()).filter(Boolean),
  // Wikimedia and the Internet Archive ask API clients to identify themselves with a contact.
  userAgent: `NetGo/1.0 (personal streaming catalogue${env.CONTACT_URL ? `; ${env.CONTACT_URL}` : ''})`,
}

export const tmdbConfigured = () => Boolean(config.tmdbToken || config.tmdbKey)
