// Consistent SQLite snapshots. `VACUUM INTO` reads the live database through a read-only connection
// (safe while the server is running and writing, thanks to WAL) and writes a compact copy; the live
// database is never modified. Used by `npm run db:backup` and, when enabled, by the server itself:
//
//   BACKUP_HOURS  interval in hours (default 24 when NODE_ENV=production, otherwise off; 0 = off)
//   BACKUP_DIR    where snapshots go (default: a "backups" folder next to the database file)
//   BACKUP_KEEP   how many snapshots to keep (default 7). Only files named netgo-*.db in BACKUP_DIR are
//                 ever pruned — never the live database or anything else.
//
// Each snapshot is written to a temporary file, checked with PRAGMA quick_check, and only then renamed
// into place, so a failed or interrupted backup can never replace (or prune away) a good one.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { config } from './config.js'

const PREFIX = 'netgo-'
const SNAPSHOT = /^netgo-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}\.db$/
const MAX_TIMER_MS = 2_147_483_647 // Node clamps larger (or negative) delays to 1 ms — never pass one

export const backupDir = () => path.resolve(config.root, process.env.BACKUP_DIR || path.join(path.dirname(config.dbPath), 'backups'))

export function backupKeep() {
  const n = Math.floor(Number(process.env.BACKUP_KEEP))
  return Number.isFinite(n) && n >= 1 ? n : 7
}

/** Backup interval in ms, or 0 when backups are off. Throws on a value that can't be a schedule. */
export function backupIntervalMs() {
  const raw = process.env.BACKUP_HOURS
  if (raw === undefined || raw.trim() === '') return config.isProd ? 24 * 3_600_000 : 0
  const hours = Number(raw)
  if (!Number.isFinite(hours) || hours < 0) throw new Error(`BACKUP_HOURS must be a number of hours ≥ 0 (got "${raw}")`)
  return Math.min(Math.round(hours * 3_600_000), MAX_TIMER_MS)
}

/** Snapshots in the backup folder, newest first. */
export function listBackups(dir = backupDir()) {
  if (!fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory()) return []
  return fs.readdirSync(dir).filter((f) => SNAPSHOT.test(f)).sort().reverse()
    .map((name) => { const st = fs.statSync(path.join(dir, name)); return { name, file: path.join(dir, name), bytes: st.size, at: st.mtime.toISOString() } })
}

export function backupNow() {
  const dir = backupDir()
  if (!fs.existsSync(config.dbPath)) throw new Error(`Database not found at ${config.dbPath}`)
  // Names sort by time; if one is taken (two backups in the same millisecond) use the next millisecond.
  const name = (t) => path.join(dir, `${PREFIX}${new Date(t).toISOString().replace(/[:.]/g, '-').slice(0, 23)}.db`)
  let t = Date.now(), file = name(t)
  while (fs.existsSync(file)) file = name(++t)
  const tmp = `${file}.tmp`

  try {
    fs.mkdirSync(dir, { recursive: true })
    const src = new DatabaseSync(config.dbPath, { readOnly: true })
    try { src.exec(`VACUUM INTO '${tmp.replace(/'/g, "''")}'`) } finally { src.close() }
    const check = new DatabaseSync(tmp, { readOnly: true })
    let result
    try { result = check.prepare('PRAGMA quick_check').get()?.quick_check } finally { check.close() }
    if (result !== 'ok') throw new Error(`snapshot failed its integrity check (${result})`)
    fs.renameSync(tmp, file)
  } catch (e) {
    fs.rmSync(tmp, { force: true })
    throw new Error(`Database backup failed: ${e.message}`)
  }

  // Prune only after a good snapshot exists, and only our own snapshot files.
  const keep = backupKeep()
  const snaps = listBackups(dir)
  for (const s of snaps.slice(keep)) fs.rmSync(s.file, { force: true })
  for (const f of fs.readdirSync(dir)) if (/^netgo-.*\.db\.tmp$/.test(f) && f !== path.basename(tmp)) fs.rmSync(path.join(dir, f), { force: true })
  return { file, bytes: fs.statSync(file).size, kept: Math.min(snaps.length, keep) }
}

export const backupStatus = { enabled: false, intervalHours: 0, dir: null, keep: 0, lastSuccess: null, lastError: null, lastErrorAt: null }

/** Called once by the server at start-up. Never throws: a backup problem must not stop the app. */
export function scheduleBackups(log = console.log, { firstDelayMs = 60_000 } = {}) {
  let interval
  try { interval = backupIntervalMs() } catch (e) { log(`Backups disabled: ${e.message}`); backupStatus.lastError = e.message; return null }
  if (!interval) return null
  Object.assign(backupStatus, { enabled: true, intervalHours: +(interval / 3_600_000).toFixed(3), dir: backupDir(), keep: backupKeep() })
  const run = () => {
    try {
      const r = backupNow()
      backupStatus.lastSuccess = { file: path.basename(r.file), bytes: r.bytes, at: new Date().toISOString() }
      log(`Database backup written: ${r.file} (${Math.round(r.bytes / 1024)} KB, keeping ${backupKeep()})`)
    } catch (e) {
      backupStatus.lastError = e.message; backupStatus.lastErrorAt = new Date().toISOString()
      log(e.message)
    }
  }
  log(`Database backups every ${backupStatus.intervalHours} h to ${backupStatus.dir} (newest ${backupStatus.keep} kept)`)
  // One timer at a time: the first run after firstDelayMs (or sooner, for intervals shorter than that),
  // then each next run is scheduled when the previous one finishes, so runs can never overlap or double up.
  let timer, stopped = false
  const tick = () => { run(); if (!stopped) { timer = setTimeout(tick, interval); timer.unref() } }
  timer = setTimeout(tick, Math.min(firstDelayMs, interval)); timer.unref()
  return { stop: () => { stopped = true; clearTimeout(timer) }, run }
}

// `npm run db:backup` / `node server/backup.js`. Compare real file URLs (paths with spaces or non-ASCII
// characters are percent-encoded in import.meta.url).
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const r = backupNow()
    console.log(`Backup written to ${r.file} (${Math.round(r.bytes / 1024)} KB). Keeping the newest ${backupKeep()} in ${backupDir()}.`)
  } catch (e) {
    console.error(e.message)
    process.exitCode = 1
  }
}
