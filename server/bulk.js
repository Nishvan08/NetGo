// Bulk discovery and import.
//
//   scan   → pages through a provider preset, screens every result (licence, full-length, extract,
//            duplicates) and returns a list the admin can review.
//   import → for each chosen item: re-fetch from the source, re-screen with exact file data, check the
//            video is reachable, match TMDB when the match is unambiguous, and import. Licence-verified
//            titles are published; uploader-declared ones are only stored as drafts (if asked).
//
// Jobs run in the background, one request at a time per host (see http.js), and report progress.
import { randomUUID } from 'node:crypto'
import { db } from './db.js'
import { provider } from './providers/index.js'
import { probeMedia } from './http.js'
import { suggestMatches } from './tmdb.js'
import { importCandidate, refreshTitleStatus } from './library.js'
import { FEATURE_MINUTES, workKind } from './licensing.js'
import { tmdbConfigured } from './config.js'

db.exec(`
CREATE TABLE IF NOT EXISTS import_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id      TEXT,
  provider    TEXT NOT NULL,
  external_id TEXT NOT NULL,
  title       TEXT,
  outcome     TEXT NOT NULL,   -- imported | draft | skipped | failed
  reason      TEXT,
  title_id    INTEGER,
  at          TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS import_log_src ON import_log(provider, external_id);
`)

// ── duplicate detection ────────────────────────────────────────────────────
export const norm = (s = '') => String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/&/g, ' and ').replace(/^(the|a|an)\s+/, '').replace(/[^a-z0-9]+/g, '')
const key = (title, year) => `${norm(title)}|${year || ''}`

function libraryIndex() {
  const media = new Set(db.prepare('SELECT provider, external_id FROM media').all().map((m) => `${m.provider}:${m.external_id.split('#')[0]}`))
  const titles = new Map()
  const tmdb = new Map()
  for (const t of db.prepare('SELECT id, title, year, tmdb_id, tmdb_type FROM titles').all()) {
    titles.set(key(t.title, t.year), t.id)
    if (t.tmdb_id) tmdb.set(`${t.tmdb_type}:${t.tmdb_id}`, t.id)
  }
  return {
    media, titles, tmdb,
    findTitle(title, year) {
      if (!year) return titles.get(key(title, null)) || null
      for (const y of [year, year - 1, year + 1]) { const id = titles.get(key(title, y)); if (id) return id }
      return null
    },
  }
}

// ── screening ──────────────────────────────────────────────────────────────
/**
 * @returns {{ status: string, reason: string }}
 *  ready          licence verified by the source, full length → imported and published
 *  needs-approval eligible but uploader-declared → imported as a draft (admin approves)
 *  duplicate | too-short | extract | rights-unclear | not-film | unknown-duration
 */
export function screen(c, { minMinutes = FEATURE_MINUTES, idx, requireFilm = true } = {}) {
  if (idx?.media.has(`${c.provider}:${c.externalId}`)) return { status: 'duplicate', reason: 'This file is already in the library.' }
  const existing = idx?.findTitle(c.title, c.year)
  if (existing) return { status: 'duplicate', reason: `Already in the library as title #${existing}.`, titleId: existing }
  if (!c.license?.eligible) return { status: 'rights-unclear', reason: c.license?.reasons?.join(' ') || 'No usable licence statement.' }
  const kind = workKind(c.title, c.durationSec)
  if (kind === 'extract') return { status: 'extract', reason: 'Titled as a trailer, clip, excerpt or reel — not a complete work.' }
  if (kind === 'unknown') return { status: 'unknown-duration', reason: 'Duration not published by the source; checked from the file at import.' }
  if (c.durationSec < minMinutes * 60) return { status: 'too-short', reason: `${Math.round(c.durationSec / 60)} min — a short, serial chapter or clip; under the ${minMinutes}-minute minimum.` }
  // Every browser must be able to show at least one rendition (Commons `*.mpeg4.mov` = MPEG-4 Part 2,
  // which only Safari decodes). Sources may be absent at scan time; the import re-screens with full data.
  if (c.sources?.length && !c.sources.some((x) => !/\.mpeg4\.mov$/i.test(x.url))) return { status: 'not-playable', reason: 'Only an MPEG-4 Part 2 (.mov) rendition — Chrome, Edge and Firefox can’t show the picture.' }
  if (requireFilm && c.isFilm === false) return { status: 'not-film', reason: 'Not categorised as a film on the source (could be a lecture, raw footage or a recording).' }
  if (c.license.verification === 'license-verified') return { status: 'ready', reason: c.license.reasons?.[0] || `${c.license.type}, verified by ${c.provider === 'commons' ? 'Wikimedia Commons' : c.provider}.` }
  return { status: 'needs-approval', reason: c.license.reasons?.[0] || 'Licence declared by the uploader — review before publishing.' }
}

const rank = { ready: 0, 'needs-approval': 1, 'unknown-duration': 2 }

// ── jobs ───────────────────────────────────────────────────────────────────
const jobs = new Map()
const MAX_JOBS = 20

function newJob(kind, params) {
  const job = { id: randomUUID().slice(0, 8), kind, params, status: 'running', startedAt: new Date().toISOString(), finishedAt: null, total: 0, done: 0, counts: {}, items: [], message: '', cancel: false, error: null }
  jobs.set(job.id, job)
  while (jobs.size > MAX_JOBS) jobs.delete(jobs.keys().next().value)
  return job
}
const bump = (job, k) => { job.counts[k] = (job.counts[k] || 0) + 1 }
const finish = (job, error) => { job.status = error ? 'failed' : job.cancel ? 'cancelled' : 'done'; job.error = error?.message || null; job.finishedAt = new Date().toISOString(); job.message = error ? error.message : job.message }

export const publicJob = (j) => j && ({ ...j, cancel: undefined })
export const getJob = (id) => publicJob(jobs.get(id))
export const listJobs = () => [...jobs.values()].reverse().map((j) => ({ ...publicJob(j), items: undefined }))
export function cancelJob(id) { const j = jobs.get(id); if (j && j.status === 'running') j.cancel = true; return publicJob(j) }

export function startScan({ providerId, preset, query = '', minMinutes = FEATURE_MINUTES, limit = 100, maxPages = 10, requireFilm = true }) {
  const p = provider(providerId)
  const job = newJob('scan', { providerId, preset, query, minMinutes, limit, maxPages })
  ;(async () => {
    const idx = libraryIndex()
    const seen = new Map()
    let eligible = 0
    for (let page = 1; page <= maxPages && eligible < limit && !job.cancel; page++) {
      job.message = `Searching ${p.name}, page ${page}…`
      const { results, total, hasMore } = await p.search(query, { preset, page, rows: 50, minMinutes })
      job.total = total
      for (let c of results) {
        if (job.cancel || eligible >= limit) break
        let s = screen(c, { minMinutes, idx, requireFilm })
        // Internet Archive search rarely includes a runtime: read the item's file list to get it.
        if (s.status === 'unknown-duration' && p.id === 'archive') {
          try { c = { ...c, ...(await p.get(c.externalId)) }; s = screen(c, { minMinutes, idx, requireFilm }) } catch (e) { s = { status: 'failed', reason: e.message } }
        }
        const item = {
          provider: c.provider, externalId: c.externalId, title: c.title, year: c.year, durationSec: Math.round(c.durationSec || 0),
          thumb: c.thumb, pageUrl: c.pageUrl, creator: c.creator || null, hasCaptions: Boolean(c.hasCaptions || c.subtitles?.length),
          license: { type: c.license?.type, verification: c.license?.verification, territoryNote: c.license?.territoryNote },
          ...s,
        }
        // The same film often exists as several uploads: keep the best one (verified first, then longest).
        if (rank[item.status] != null) {
          const k = key(c.title, c.year)
          const prevIdx = seen.get(k)
          if (prevIdx == null) { eligible++; seen.set(k, job.items.length) }
          else {
            const prev = job.items[prevIdx]
            const better = rank[item.status] < rank[prev.status] || (rank[item.status] === rank[prev.status] && item.durationSec > prev.durationSec)
            const loser = better ? prev : item
            Object.assign(loser, { status: 'duplicate', reason: `Another upload of “${c.title}” in this scan is better.` })
            if (better) seen.set(k, job.items.length)
          }
        }
        job.items.push(item)
        job.done++
      }
      // recount (dedupe above may have changed earlier items)
      job.counts = job.items.reduce((a, i) => ({ ...a, [i.status]: (a[i.status] || 0) + 1 }), {})
      if (!hasMore) break
    }
    job.items.sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9))
    job.message = `Scanned ${job.items.length} results: ${job.counts.ready || 0} verified, ${job.counts['needs-approval'] || 0} need approval.`
  })().then(() => finish(job), (e) => finish(job, e))
  return publicJob(job)
}

/** Only accept a TMDB match when title and year agree — a wrong match would show the wrong film's details. */
async function confidentTmdbMatch(c) {
  if (!tmdbConfigured()) return null
  const results = await suggestMatches(c.title, c.year, 'movie').catch(() => [])
  const k = norm(c.title)
  return results.find((m) => norm(m.title) === k && (!c.year || (m.year && Math.abs(m.year - c.year) <= 1))) || null
}

function log(job, item, outcome, reason, titleId = null) {
  db.prepare('INSERT INTO import_log (job_id, provider, external_id, title, outcome, reason, title_id) VALUES (?,?,?,?,?,?,?)')
    .run(job.id, item.provider, item.externalId, item.title || null, outcome, reason || null, titleId)
}

export function startImport({ items, minMinutes = FEATURE_MINUTES, importDeclared = false, matchTmdb = true, requireFilm = true }) {
  const list = (items || []).slice(0, 500).map((i) => ({ provider: String(i.provider), externalId: String(i.externalId), title: i.title ? String(i.title).slice(0, 200) : '' }))
  const job = newJob('import', { count: list.length, minMinutes, importDeclared, matchTmdb })
  job.total = list.length
  ;(async () => {
    for (const it of list) {
      if (job.cancel) break
      const row = { ...it, outcome: 'failed', reason: '', titleId: null }
      job.items.push(row)
      job.message = `Importing “${it.title || it.externalId}” (${job.done + 1}/${list.length})…`
      try {
        const p = provider(it.provider)
        const c = await p.get(it.externalId) // never trust data from the client: re-read the source
        row.title = c.title
        const video = c.videos?.[0]
        const exact = { ...c, durationSec: video?.durationSec || c.durationSec }
        const s = screen(exact, { minMinutes, idx: libraryIndex(), requireFilm })
        row.durationSec = Math.round(exact.durationSec || 0)
        if (s.status === 'duplicate') { Object.assign(row, { outcome: 'skipped', reason: s.reason }) }
        else if (!['ready', 'needs-approval'].includes(s.status)) { Object.assign(row, { outcome: 'skipped', reason: s.reason }) }
        else if (s.status === 'needs-approval' && !importDeclared) { Object.assign(row, { outcome: 'skipped', reason: 'Licence is uploader-declared; enable “also import drafts that need approval”.' }) }
        else {
          const src = video?.sources?.find((x) => x.height && x.height <= 480) || video?.sources?.[0]
          const probe = src ? await probeMedia(src.url, { retries: 1 }) : { ok: false, error: 'No playable files' }
          // A 429 from the media host is inconclusive (the source API has just listed the file); the
          // player re-checks availability on first play. Anything else is a real failure.
          if (!probe.ok && !probe.rateLimited) throw new Error(`Source unreachable: ${probe.error}`)
          const match = matchTmdb ? await confidentTmdbMatch(exact) : null
          if (match && libraryIndex().tmdb.has(`movie:${match.tmdbId}`)) {
            Object.assign(row, { outcome: 'skipped', reason: `Already in the library (TMDB ${match.tmdbId}).` })
          } else {
            const r = await importCandidate({ providerId: it.provider, externalId: it.externalId, kind: 'movie', tmdb: match ? { id: match.tmdbId } : null })
            if (probe.ok) db.prepare("UPDATE media SET availability = 'available', last_checked = datetime('now'), check_error = NULL WHERE id = ?").run(r.mediaId)
            Object.assign(row, {
              outcome: r.status === 'published' ? 'imported' : 'draft', titleId: r.titleId, tmdbId: match?.tmdbId || null,
              reason: `${r.status === 'published' ? 'Published' : 'Draft — needs rights approval'}${match ? ` · matched TMDB “${match.title}” (${match.year})` : ' · no confident TMDB match'}`,
            })
          }
        }
      } catch (e) {
        Object.assign(row, { outcome: 'failed', reason: e.message })
      }
      log(job, row, row.outcome, row.reason, row.titleId)
      bump(job, row.outcome)
      job.done++
    }
    job.message = `Imported ${job.counts.imported || 0}, drafts ${job.counts.draft || 0}, skipped ${job.counts.skipped || 0}, failed ${job.counts.failed || 0}.`
  })().then(() => finish(job), (e) => finish(job, e))
  return publicJob(job)
}

/** Approve several uploader-declared videos at once. A rights note is required, as for single approvals. */
export function bulkApprove(mediaIds, rightsNotes) {
  const note = String(rightsNotes || '').trim()
  if (note.length < 10) throw Object.assign(new Error('Write a rights note (at least a sentence) explaining why these can be streamed.'), { status: 400 })
  const ids = [...new Set((mediaIds || []).map(Number).filter(Number.isInteger))].slice(0, 500)
  const titles = new Set()
  let approved = 0
  for (const id of ids) {
    const m = db.prepare("SELECT id, title_id FROM media WHERE id = ? AND verification = 'declared'").get(id)
    if (!m) continue
    db.prepare("UPDATE media SET verification = 'admin-approved', rights_notes = ?, approved_at = ? WHERE id = ?").run(note, new Date().toISOString(), id)
    titles.add(m.title_id); approved++
  }
  titles.forEach(refreshTitleStatus)
  return { approved, titles: titles.size }
}

/**
 * Import history. For `failed`, only sources whose most recent attempt failed and that are still not in
 * the library are listed (a 429 that later succeeded is not a failure); `history: true` lists every attempt.
 */
export function importReport({ outcome, limit = 200, history = false } = {}) {
  if (outcome === 'failed' && !history) {
    return db.prepare(`SELECT l.*, (SELECT count(*) FROM import_log x WHERE x.provider = l.provider AND x.external_id = l.external_id) AS attempts
      FROM import_log l
      WHERE l.outcome = 'failed'
        AND l.id = (SELECT max(id) FROM import_log x WHERE x.provider = l.provider AND x.external_id = l.external_id)
        AND NOT EXISTS (SELECT 1 FROM media m WHERE m.provider = l.provider AND (m.external_id = l.external_id OR m.external_id LIKE l.external_id || '#%'))
      ORDER BY l.id DESC LIMIT ?`).all(limit)
  }
  const where = outcome ? 'WHERE outcome = ?' : ''
  return db.prepare(`SELECT * FROM import_log ${where} ORDER BY id DESC LIMIT ?`).all(...(outcome ? [outcome, limit] : [limit]))
}
