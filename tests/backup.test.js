// Tests for server/backup.js. Everything runs against throwaway databases in a temporary folder;
// DATABASE_PATH is set before the server config is loaded, so the real library database is never opened.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'

const root = path.resolve(import.meta.dirname, '..')
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'netgo backup test ')) // a space on purpose
const dbPath = path.join(tmp, 'live.db')
const dir = path.join(tmp, 'snaps')
process.env.DATABASE_PATH = dbPath
process.env.BACKUP_DIR = dir
delete process.env.BACKUP_KEEP
delete process.env.BACKUP_HOURS

let b
const env = (vars) => { for (const [k, v] of Object.entries(vars)) v === undefined ? delete process.env[k] : (process.env[k] = v) }
const snaps = () => (fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [])
const rows = (file) => { const d = new DatabaseSync(file, { readOnly: true }); try { return d.prepare('SELECT n FROM t ORDER BY n').all().map((r) => r.n) } finally { d.close() } }

before(async () => {
  const db = new DatabaseSync(dbPath)
  db.exec("PRAGMA journal_mode = WAL; CREATE TABLE t (n INTEGER); INSERT INTO t VALUES (1), (2), (3);")
  db.close()
  b = await import('../server/backup.js')
})
after(() => fs.rmSync(tmp, { recursive: true, force: true }))

test('VACUUM INTO snapshot is a complete, valid copy and leaves the live database untouched', () => {
  const before = fs.readFileSync(dbPath)
  const r = b.backupNow()
  assert.ok(fs.existsSync(r.file))
  assert.match(path.basename(r.file), /^netgo-\d{4}-\d{2}-\d{2}T[\d-]+\.db$/)
  assert.deepEqual(rows(r.file), [1, 2, 3])
  const d = new DatabaseSync(r.file, { readOnly: true })
  assert.equal(d.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
  d.close()
  assert.deepEqual(fs.readFileSync(dbPath), before)
  assert.ok(!snaps().some((f) => f.endsWith('.tmp')))
})

test('snapshot includes writes still in the WAL of an open connection', () => {
  const live = new DatabaseSync(dbPath)
  live.exec('INSERT INTO t VALUES (4)')
  const r = b.backupNow() // live connection still open, change not checkpointed
  live.close()
  assert.deepEqual(rows(r.file), [1, 2, 3, 4])
})

test('keeps the newest 7 by default and prunes only its own snapshots', () => {
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'notes.txt'), 'keep me')
  fs.writeFileSync(path.join(dir, 'netgo.db'), 'not a snapshot')
  fs.writeFileSync(path.join(dir, 'netgo-2000-01-01T00-00-00-000.db'), 'oldest snapshot')
  let last
  for (let i = 0; i < 9; i++) last = b.backupNow()
  const list = b.listBackups(dir)
  assert.equal(list.length, 7)
  assert.equal(last.kept, 7)
  assert.equal(list[0].file, last.file, 'newest first')
  assert.ok(!snaps().includes('netgo-2000-01-01T00-00-00-000.db'), 'oldest snapshot pruned')
  assert.ok(snaps().includes('notes.txt') && snaps().includes('netgo.db'), 'unrelated files untouched')
  assert.ok(fs.existsSync(dbPath))
})

test('BACKUP_KEEP is honoured; invalid values fall back to 7', () => {
  env({ BACKUP_KEEP: '2' }); b.backupNow()
  assert.equal(b.listBackups(dir).length, 2)
  for (const v of ['0', '-3', 'abc', '']) { env({ BACKUP_KEEP: v }); assert.equal(b.backupKeep(), 7, `BACKUP_KEEP=${v}`) }
  env({ BACKUP_KEEP: '3.9' }); assert.equal(b.backupKeep(), 3)
  env({ BACKUP_KEEP: undefined })
})

test('two backups in the same millisecond do not overwrite each other', () => {
  env({ BACKUP_KEEP: '50' })
  const a = b.backupNow(), c = b.backupNow(), d = b.backupNow()
  assert.equal(new Set([a.file, c.file, d.file]).size, 3)
  env({ BACKUP_KEEP: undefined })
})

test('BACKUP_HOURS parsing: production default 24 h, 0 = off, invalid values rejected', () => {
  env({ BACKUP_HOURS: undefined }) // NODE_ENV is not production in tests
  assert.equal(b.backupIntervalMs(), 0)
  env({ BACKUP_HOURS: '0' }); assert.equal(b.backupIntervalMs(), 0)
  env({ BACKUP_HOURS: '6' }); assert.equal(b.backupIntervalMs(), 6 * 3_600_000)
  env({ BACKUP_HOURS: '100000' }); assert.equal(b.backupIntervalMs(), 2_147_483_647, 'clamped to the largest safe timer')
  for (const v of ['-1', 'daily', 'NaN']) { env({ BACKUP_HOURS: v }); assert.throws(() => b.backupIntervalMs(), /BACKUP_HOURS/) }
  env({ BACKUP_HOURS: undefined })
  const r = spawnSync(process.execPath, ['--no-warnings', '-e', "import('./server/backup.js').then(b => console.log(b.backupIntervalMs()))"],
    { cwd: root, env: { ...process.env, NODE_ENV: 'production', BACKUP_HOURS: '' }, encoding: 'utf8' })
  assert.equal(r.stdout.trim(), String(24 * 3_600_000), 'production default')
})

test('a failed backup reports the error, leaves no partial file and does not prune good snapshots', () => {
  const good = b.listBackups(dir).map((s) => s.name)
  const corrupt = path.join(tmp, 'corrupt.db')
  fs.writeFileSync(corrupt, 'this is not a database'.repeat(100))
  const r = spawnSync(process.execPath, ['--no-warnings', 'server/backup.js'], { cwd: root, env: { ...process.env, DATABASE_PATH: corrupt }, encoding: 'utf8' })
  assert.equal(r.status, 1)
  assert.match(r.stderr, /Database backup failed/)
  assert.deepEqual(b.listBackups(dir).map((s) => s.name), good, 'existing snapshots kept')
  assert.ok(!snaps().some((f) => f.endsWith('.tmp')), 'no partial file left')

  const missing = spawnSync(process.execPath, ['--no-warnings', 'server/backup.js'], { cwd: root, env: { ...process.env, DATABASE_PATH: path.join(tmp, 'nope.db') }, encoding: 'utf8' })
  assert.equal(missing.status, 1)
  assert.match(missing.stderr, /Database not found/)
  assert.ok(!fs.existsSync(path.join(tmp, 'nope.db')), 'a missing database is not created')
})

test('npm run db:backup writes a snapshot', () => {
  const out = path.join(tmp, 'cli snaps')
  const r = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', '-s', 'db:backup'],
    { cwd: root, env: { ...process.env, BACKUP_DIR: out, BACKUP_KEEP: '7' }, encoding: 'utf8', shell: process.platform === 'win32' })
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /Backup written to/)
  assert.equal(fs.readdirSync(out).filter((f) => f.endsWith('.db')).length, 1)
})

test('CLI runs when the project is installed in a folder whose name has spaces or non-ASCII characters', () => {
  const app = path.join(tmp, 'My Projects', 'NetGö app')
  fs.mkdirSync(path.join(app, 'server'), { recursive: true })
  for (const f of ['backup.js', 'config.js']) fs.copyFileSync(path.join(root, 'server', f), path.join(app, 'server', f))
  const out = path.join(tmp, 'spaced snaps')
  const r = spawnSync(process.execPath, ['--no-warnings', path.join(app, 'server', 'backup.js')], { cwd: app, env: { ...process.env, BACKUP_DIR: out }, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /Backup written to/, 'the script must not silently do nothing')
  assert.equal(fs.readdirSync(out).filter((f) => f.endsWith('.db')).length, 1)
})

test('scheduleBackups: runs on schedule, records status, survives errors, never throws', async () => {
  const logs = []
  env({ BACKUP_HOURS: 'not-a-number' })
  assert.equal(b.scheduleBackups((m) => logs.push(m)), null)
  assert.match(logs.at(-1), /Backups disabled: BACKUP_HOURS/)

  env({ BACKUP_HOURS: '0' })
  assert.equal(b.scheduleBackups((m) => logs.push(m)), null, 'off')

  env({ BACKUP_HOURS: String(0.2 / 3600), BACKUP_DIR: path.join(tmp, 'sched') }) // every 200 ms
  const s = b.scheduleBackups((m) => logs.push(m), { firstDelayMs: 10 })
  await new Promise((r) => setTimeout(r, 700))
  s.stop()
  const made = fs.readdirSync(path.join(tmp, 'sched')).filter((f) => f.endsWith('.db')).length
  assert.ok(made >= 3, `expected several scheduled backups, got ${made}`)
  assert.equal(b.backupStatus.enabled, true)
  assert.ok(b.backupStatus.lastSuccess?.file)

  // Interval shorter than the start-up delay: runs must not double up (first run and interval together).
  const times = []
  const s2 = b.scheduleBackups((m) => { if (/written/.test(m)) times.push(Date.now()) }) // default 60 s first delay
  await new Promise((r) => setTimeout(r, 750))
  s2.stop()
  assert.ok(times.length >= 2, `expected scheduled runs, got ${times.length}`)
  for (let i = 1; i < times.length; i++) assert.ok(times[i] - times[i - 1] >= 150, `runs ${times[i] - times[i - 1]} ms apart`)

  // A failing run is logged and recorded; the next call still works.
  fs.writeFileSync(path.join(tmp, 'blocker'), 'a file where the backup folder should be')
  env({ BACKUP_DIR: path.join(tmp, 'blocker') })
  assert.doesNotThrow(() => s.run())
  assert.match(b.backupStatus.lastError, /^Database backup failed:/)
  assert.match(logs.at(-1), /^Database backup failed:/)
  assert.deepEqual(b.listBackups(), [], 'listing a broken backup folder does not throw')
  env({ BACKUP_DIR: dir, BACKUP_HOURS: undefined })
})
