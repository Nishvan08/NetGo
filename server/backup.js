// Consistent SQLite snapshots (VACUUM INTO works while the server is running and never modifies the live
// database). Used by `npm run db:backup` and, when BACKUP_HOURS is set (default 24 in production), by the
// server itself. Snapshots go to BACKUP_DIR (default: a "backups" folder next to the database) and only the
// newest BACKUP_KEEP (default 7) are kept — older *snapshots* are removed, never the live database.
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { config } from './config.js'

export const backupDir = () => path.resolve(config.root, process.env.BACKUP_DIR || path.join(path.dirname(config.dbPath), 'backups'))
const keep = () => Math.max(1, Number(process.env.BACKUP_KEEP) || 7)
const PREFIX = 'netgo-'

export function backupNow() {
  const dir = backupDir()
  fs.mkdirSync(dir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 23)
  const file = path.join(dir, `${PREFIX}${stamp}.db`)
  const db = new DatabaseSync(config.dbPath, { readOnly: true })
  try { db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`) } finally { db.close() }
  // Prune old snapshots (only files this module created).
  const snaps = fs.readdirSync(dir).filter((f) => f.startsWith(PREFIX) && f.endsWith('.db')).sort()
  for (const f of snaps.slice(0, Math.max(0, snaps.length - keep()))) fs.rmSync(path.join(dir, f))
  return { file, bytes: fs.statSync(file).size, kept: Math.min(snaps.length, keep()) }
}

export function scheduleBackups(log = console.log) {
  const hours = Number(process.env.BACKUP_HOURS ?? (config.isProd ? 24 : 0))
  if (!hours) return
  const run = () => { try { const r = backupNow(); log(`Database backup written: ${r.file} (${Math.round(r.bytes / 1024)} KB)`) } catch (e) { log(`Database backup failed: ${e.message}`) } }
  setTimeout(run, 60_000).unref() // first one a minute after start
  setInterval(run, hours * 3_600_000).unref()
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/').replace(/^\//, '')}`) {
  const r = backupNow()
  console.log(`Backup written to ${r.file} (${Math.round(r.bytes / 1024)} KB). Keeping the newest ${keep()}.`)
}
