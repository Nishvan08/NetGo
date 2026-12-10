// Portable library manifest (catalog/library.json, safe to commit).
//
// The SQLite file holds the live library but is not in git. The manifest records *what* the library
// contains — source IDs, TMDB links, admin approvals, markers, extra subtitles — so another server can
// rebuild the same catalogue. Importing re-fetches every title from its source and re-runs the licence
// checks, so a manifest can't smuggle in unverified content: uploader-declared items are only cleared if
// the manifest carries an admin approval with its rights note.
import fs from 'node:fs'
import path from 'node:path'
import { db, q } from './db.js'
import { config } from './config.js'
import { importCandidate, refreshTitleStatus } from './library.js'
import { isAllowedMediaUrl } from './providers/index.js'
import { invalidateLibrary } from './cache.js'

export const MANIFEST_PATH = path.join(config.root, 'catalog', 'library.json')

export function exportManifest() {
  const entries = []
  for (const m of db.prepare("SELECT * FROM media WHERE verification != 'rejected' ORDER BY id").all()) {
    const t = q.title(m.title_id)
    const ep = m.episode_id ? db.prepare('SELECT * FROM episodes WHERE id = ?').get(m.episode_id) : null
    const [externalId, videoKey] = m.external_id.split('#')
    const e = {
      provider: m.provider, externalId, ...(videoKey ? { videoKey } : {}),
      kind: ep ? 'episode' : 'movie', status: t.status,
      ...(t.tmdb_id ? { tmdb: { type: t.tmdb_type, id: t.tmdb_id } } : { title: { name: t.title, year: t.year, genres: t.genres, description: t.description } }),
      ...(ep ? { season: ep.season, episode: ep.episode, episodeName: ep.name, episodeDescription: ep.description } : {}),
    }
    if (m.verification === 'admin-approved') e.approval = { rightsNotes: m.rights_notes, approvedAt: m.approved_at }
    const markers = { introStart: m.intro_start, introEnd: m.intro_end, creditsStart: m.credits_start }
    if (Object.values(markers).some((v) => v != null)) e.markers = markers
    const extra = q.subtitles(m.id).filter((s) => s.origin === 'url' || s.origin === 'upload')
    if (extra.length) e.subtitles = extra.map((s) => ({ lang: s.lang, label: s.label, format: s.format, ...(s.url ? { url: s.url } : { content: q.subtitle(s.id).content }) }))
    entries.push(e)
  }
  return { version: 1, exportedAt: new Date().toISOString(), territory: config.territory, entries }
}

export function writeManifest(file = MANIFEST_PATH) {
  const data = exportManifest()
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(data, null, 1) + '\n')
  return { file, count: data.entries.length }
}

/** Rebuild a library from a manifest. Already-present sources are skipped. */
export async function importManifest(file = MANIFEST_PATH, { log = console.log } = {}) {
  if (!fs.existsSync(file)) return { imported: 0, skipped: 0, failed: 0, missing: true }
  const { entries = [] } = JSON.parse(fs.readFileSync(file, 'utf8'))
  const have = new Set(db.prepare('SELECT provider, external_id FROM media').all().map((m) => `${m.provider}:${m.external_id}`))
  const seriesIds = new Map()
  const stats = { imported: 0, skipped: 0, failed: 0 }
  for (const e of entries) {
    const ext = e.videoKey ? `${e.externalId}#${e.videoKey}` : e.externalId
    if (have.has(`${e.provider}:${ext}`) || have.has(`${e.provider}:${e.externalId}`)) { stats.skipped++; continue }
    try {
      const seriesKey = e.kind === 'episode' ? (e.tmdb ? `tmdb:${e.tmdb.id}` : `title:${e.title?.name}`) : null
      const r = await importCandidate({
        providerId: e.provider, externalId: e.externalId, videoKey: e.videoKey, kind: e.kind,
        tmdb: e.tmdb ? { id: e.tmdb.id } : null, seriesId: seriesKey ? seriesIds.get(seriesKey) : undefined,
        season: e.season, episode: e.episode,
        overrides: e.title ? { title: e.title.name, seriesTitle: e.title.name, year: e.title.year, genres: e.title.genres, description: e.episodeDescription || e.title.description, episodeName: e.episodeName } : { episodeName: e.episodeName },
        approve: Boolean(e.approval), rightsNotes: e.approval?.rightsNotes || '',
      })
      if (seriesKey) seriesIds.set(seriesKey, r.titleId)
      if (e.kind === 'episode' && e.episodeDescription) db.prepare('UPDATE episodes SET description = ? WHERE id = ?').run(e.episodeDescription, r.episodeId)
      if (e.markers) db.prepare('UPDATE media SET intro_start = ?, intro_end = ?, credits_start = ? WHERE id = ?').run(e.markers.introStart ?? null, e.markers.introEnd ?? null, e.markers.creditsStart ?? null, r.mediaId)
      for (const s of e.subtitles || []) {
        if (s.url && !isAllowedMediaUrl(s.url)) continue
        db.prepare('INSERT INTO subtitles (media_id, lang, label, url, content, format, origin) VALUES (?,?,?,?,?,?,?)').run(r.mediaId, s.lang, s.label, s.url || null, s.content || null, s.format || 'vtt', s.url ? 'url' : 'upload')
      }
      // Respect an unpublished state recorded by the admin.
      if (e.status === 'draft' && q.title(r.titleId).status === 'published' && e.kind === 'movie') db.prepare("UPDATE titles SET status = 'draft' WHERE id = ?").run(r.titleId)
      else refreshTitleStatus(r.titleId)
      stats.imported++
      log(`✓ ${e.provider}:${e.externalId}`)
    } catch (err) {
      stats.failed++
      log(`✗ ${e.provider}:${e.externalId} — ${err.message}`)
    }
    invalidateLibrary()
  }
  return stats
}
