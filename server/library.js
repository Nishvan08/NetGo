// Library service: serialising titles for the app, the playback resolver and the importer.
import { db, q, tx, isCleared } from './db.js'
import { provider, isAllowedMediaUrl } from './providers/index.js'
import { LARGE_ORIGINALS } from './providers/commons.js'
import { probeMedia, fetchText, TtlCache, UpstreamError } from './http.js'
import { tmdbMetadata, tmdbSeason } from './tmdb.js'
import { tmdbConfigured } from './config.js'
import { invalidateLibrary } from './cache.js'

const RECHECK_MS = 30 * 60_000
const MIME = { mp4: 'video/mp4', webm: 'video/webm', ogg: 'video/ogg', hls: 'application/vnd.apple.mpegurl', dash: 'application/dash+xml' }
// Wikimedia's `*.mpeg4.mov` transcodes carry MPEG-4 Part 2 video (`mp4v`). Chrome, Edge and Firefox
// can't decode it (sound with a black picture), Safari can. Declaring the codec lets each browser's
// canPlayType() skip what it can't show.
const mimeFor = (s) => (/\.mpeg4\.mov$/i.test(s.url) ? 'video/mp4; codecs="mp4v.20.8, mp4a.40.2"' : MIME[s.format])
const err = (message, status, code) => Object.assign(new Error(message), { status, code })

// ── serialisation ───────────────────────────────────────────────────────────
const streamable = (m) => isCleared(m) && m.availability !== 'unavailable'

export function publicItem(t, { withEpisodes = false } = {}) {
  const media = q.mediaByTitle(t.id)
  const playableMedia = media.filter(streamable)
  const episodes = t.kind === 'series' ? q.episodes(t.id) : []
  const epPlayable = new Set(playableMedia.filter((m) => m.episode_id).map((m) => m.episode_id))
  const seasons = [...new Set(episodes.map((e) => e.season))]
  const primary = media.find((m) => !m.episode_id) || media[0]
  const item = {
    id: t.tmdb_id ? `${t.tmdb_type}-${t.tmdb_id}` : `lib-${t.id}`,
    libraryId: t.id,
    tmdbId: t.tmdb_id || undefined,
    source: t.tmdb_id ? 'tmdb' : 'library',
    mediaType: t.kind === 'movie' ? 'movie' : 'tv',
    isAnime: t.genres.includes('Animation') && false,
    title: t.title,
    overview: t.description || '',
    genres: t.genres,
    year: t.year,
    releaseDate: t.year ? `${t.year}-01-01` : '',
    rating: t.rating || 0,
    voteCount: t.vote_count || 0,
    popularity: 0,
    poster: t.poster,
    backdrop: t.backdrop || t.poster,
    logo: t.logo,
    certification: t.certification,
    runtime: t.runtime_min || (primary?.duration_sec ? Math.round(primary.duration_sec / 60) : null),
    seasons: seasons.length || undefined,
    cast: t.cast.map((c, i) => ({ id: `person-${c.tmdbId || i}`, tmdbId: c.tmdbId, name: c.name, character: c.character, photo: c.photo })),
    director: t.director,
    playable: playableMedia.length > 0,
    free: true,
    license: primary ? { type: primary.license_type, url: primary.license_url, attribution: primary.attribution, page: primary.page_url, provider: primary.provider } : null,
    playableEpisodes: episodes.filter((e) => epPlayable.has(e.id)).map((e) => `${e.season}-${e.episode}`),
    addedAt: t.created_at,
  }
  if (withEpisodes && t.kind === 'series') {
    item.seasonList = seasons.map((n) => ({ number: n, name: `Season ${n}`, episodes: episodes.filter((e) => e.season === n).length }))
    item.libraryEpisodes = episodes.map((e) => ({
      id: `lib-${t.id}-s${e.season}e${e.episode}`, season: e.season, episode: e.episode, name: e.name || `Episode ${e.episode}`,
      overview: e.description, runtime: e.runtime_min, still: e.still || t.backdrop, playable: epPlayable.has(e.id),
    }))
  }
  return item
}

export function listPublished() {
  return q.titles("status = 'published'").map((t) => publicItem(t)).filter((i) => i.playable)
}

export function findTitle(itemId) {
  const lib = /^lib-(\d+)$/.exec(itemId)
  if (lib) return q.title(Number(lib[1]))
  const tm = /^(movie|tv)-(\d+)$/.exec(itemId)
  if (tm) return q.titleByTmdb(tm[1], Number(tm[2]))
  return null
}

// ── availability ────────────────────────────────────────────────────────────
export async function checkMedia(m, { force = false } = {}) {
  const fresh = m.last_checked && Date.now() - new Date(m.last_checked + 'Z').getTime() < RECHECK_MS
  if (!force && fresh && m.availability !== 'unknown') return m.availability === 'available'
  const sources = q.sources(m.id).filter((s) => isAllowedMediaUrl(s.url))
  let ok = false, error = sources.length ? null : 'No playable sources stored'
  for (const s of sources.slice(0, 3)) {
    const r = await probeMedia(s.url, { retries: 0 })
    if (r.rateLimited) return m.availability !== 'unavailable' // inconclusive: keep the last known state
    if (r.ok) { ok = true; error = null; break }
    error = r.error
  }
  db.prepare("UPDATE media SET availability = ?, last_checked = datetime('now'), check_error = ? WHERE id = ?").run(ok ? 'available' : 'unavailable', error, m.id)
  if ((m.availability === 'unavailable') !== !ok) invalidateLibrary()
  return ok
}

// Libraries imported before a file was added to LARGE_ORIGINALS keep only its unplayable transcode, and a
// manifest restore skips titles already present — so add the reviewed original to those records at start-up.
// Idempotent; touches only the listed Commons files, and only adds a missing source row.
export function addReviewedOriginals() {
  let added = 0
  for (const [externalId, o] of Object.entries(LARGE_ORIGINALS)) {
    for (const m of db.prepare("SELECT id FROM media WHERE provider = 'commons' AND external_id = ?").all(externalId)) {
      if (db.prepare('SELECT 1 FROM sources WHERE media_id = ? AND url = ?').get(m.id, o.url)) continue
      db.prepare("INSERT INTO sources (media_id, url, format, height, label, bytes) VALUES (?, ?, 'webm', ?, 'original', ?)").run(m.id, o.url, o.height, o.bytes)
      added++
    }
  }
  return added
}

// ── resolver ────────────────────────────────────────────────────────────────
export async function resolvePlayback(itemId, { season, episode, admin = false } = {}) {
  const t = findTitle(itemId)
  if (!t) throw err('This title isn’t in the NetGo library, so there is no licensed video to play. You can still watch its trailer from the details page.', 404, 'NOT_IN_LIBRARY')
  if (t.status !== 'published' && !admin) throw err('This title hasn’t been approved for streaming yet.', 403, 'NOT_PUBLISHED')

  let ep = null
  if (t.kind === 'series') {
    const eps = q.episodes(t.id)
    const usable = eps.filter((e) => { const m = q.mediaFor(t.id, e.id); return m && (admin || isCleared(m)) })
    ep = season && episode ? eps.find((e) => e.season === Number(season) && e.episode === Number(episode)) : usable[0]
    if (!ep) throw err(`Season ${season}, episode ${episode} isn’t in the NetGo library.`, 404, 'EPISODE_NOT_IN_LIBRARY')
  }
  const m = q.mediaFor(t.id, ep?.id ?? null)
  if (!m) throw err('No licensed video is attached to this ' + (ep ? 'episode' : 'title') + '.', 404, 'NO_MEDIA')
  if (!isCleared(m) && !admin) throw err('The rights for this video haven’t been approved yet.', 403, 'RIGHTS_PENDING')

  // Known-good sources play immediately and are re-checked in the background; only unknown or
  // previously failing sources are probed before answering.
  let ok
  if (m.availability === 'available') { ok = true; checkMedia(m).catch(() => {}) } else ok = await checkMedia(m)
  const fresh = q.media(m.id)
  const sources = q.sources(m.id).filter((s) => isAllowedMediaUrl(s.url)).map((s) => ({ url: s.url, format: s.format, mime: mimeFor(s), height: s.height, label: s.height ? `${s.height}p` : s.label }))
  let type = sources.some((s) => s.format === 'hls') ? 'hls' : 'file'
  if (!ok) {
    if (fresh.embed_url) type = 'embed'
    else throw err(`The video source is currently unavailable (${fresh.check_error || 'unreachable'}). It may have been moved or the host may be down — try again later.`, 503, 'SOURCE_UNAVAILABLE')
  }

  // next episode
  let next = null
  if (ep) {
    const eps = q.episodes(t.id)
    const idx = eps.findIndex((e) => e.id === ep.id)
    next = eps.slice(idx + 1).find((e) => { const mm = q.mediaFor(t.id, e.id); return mm && (admin || streamable(mm)) }) || null
    if (next) next = { season: next.season, episode: next.episode, name: next.name }
  }

  return {
    item: publicItem(t, { withEpisodes: true }),
    mediaId: m.id,
    episode: ep ? { season: ep.season, episode: ep.episode, name: ep.name, overview: ep.description } : null,
    type,
    embedUrl: type === 'embed' ? fresh.embed_url : null,
    sources: type === 'embed' ? [] : sources,
    subtitles: q.subtitles(m.id).map((s) => ({ id: s.id, lang: s.lang, label: s.label, src: `/api/subtitles/${s.id}.vtt` })),
    audio: JSON.parse(m.audio_json || '[]'),
    durationSec: m.duration_sec,
    intro: m.intro_start != null && m.intro_end != null ? { start: m.intro_start, end: m.intro_end } : null,
    creditsStart: m.credits_start,
    license: { type: m.license_type, url: m.license_url, attribution: m.attribution, page: m.page_url, provider: m.provider, verification: m.verification },
    next,
    preview: t.status !== 'published' || !isCleared(m),
  }
}

// ── subtitles ───────────────────────────────────────────────────────────────
const subCache = new TtlCache(200)
/** Fetch and sanity-check a remote subtitle file before it is attached to a video. */
export async function validateSubtitleUrl(url, lang) {
  const text = await fetchText(url, { lang }).catch((e) => { throw err(`Subtitle file could not be fetched: ${e.message}`, 422) })
  if (!/\d{2}:\d{2}[:.,]\d{2}.*-->/.test(text)) throw err('That file is not a valid .srt or .vtt subtitle file.', 422)
  return text
}

export function srtToVtt(text) {
  const body = String(text).replace(/^﻿/, '').replace(/\r/g, '')
  if (body.trimStart().startsWith('WEBVTT')) return body
  return 'WEBVTT\n\n' + body.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2').replace(/^\d+\n(?=\d{2}:\d{2})/gm, '')
}

export async function subtitleVtt(id) {
  const s = q.subtitle(id)
  if (!s) throw err('Subtitle not found', 404)
  if (s.content) return srtToVtt(s.content)
  if (!s.url || !isAllowedMediaUrl(s.url)) throw err('Subtitle source not allowed', 400)
  const hit = subCache.get(s.url)
  if (hit) return hit
  const vtt = srtToVtt(await fetchText(s.url, { lang: s.lang }))
  subCache.set(s.url, vtt, 6 * 60 * 60_000)
  return vtt
}

// ── importer ────────────────────────────────────────────────────────────────
function upsertTitleFromTmdb(meta, kind) {
  const existing = q.titleByTmdb(meta.tmdb_type, meta.tmdb_id)
  const vals = [meta.title, meta.description, meta.poster, meta.backdrop, meta.logo, meta.year, JSON.stringify(meta.genres), meta.runtime_min, meta.rating, meta.vote_count, meta.certification, JSON.stringify(meta.cast), meta.director]
  if (existing) {
    db.prepare(`UPDATE titles SET title=?, description=?, poster=?, backdrop=?, logo=?, year=?, genres=?, runtime_min=?, rating=?, vote_count=?, certification=?, cast_json=?, director=?, updated_at=datetime('now') WHERE id=?`).run(...vals, existing.id)
    return existing.id
  }
  return Number(db.prepare(`INSERT INTO titles (kind, tmdb_id, tmdb_type, title, description, poster, backdrop, logo, year, genres, runtime_min, rating, vote_count, certification, cast_json, director)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(kind, meta.tmdb_id, meta.tmdb_type, ...vals).lastInsertRowid)
}

export async function importCandidate(input) {
  const { providerId, externalId, videoKey, kind = 'movie', tmdb, seriesId, season, episode, overrides = {}, approve = false, rightsNotes = '', subtitleUrls } = input
  if (!['movie', 'episode'].includes(kind)) throw err('kind must be movie or episode', 400)
  const p = provider(providerId)
  const c = await p.get(externalId) // re-fetch: never trust URLs sent by the client
  const video = videoKey ? c.videos.find((v) => v.key === videoKey) : c.videos[0]
  if (!video) throw err('That video file was not found in the item.', 404)
  if (!c.license.eligible) throw err(`Not importable: ${c.license.reasons.join(' ') || 'rights unclear.'}`, 422, 'RIGHTS_UNCLEAR')
  if (c.isExtract && kind === 'movie' && video.durationSec < 8 * 60) throw err('This looks like a trailer or clip, not a full-length work.', 422, 'NOT_FULL_LENGTH')
  const sources = video.sources.filter((s) => isAllowedMediaUrl(s.url))
  if (!sources.length) throw err('No playable files from an allowed host.', 422)
  if (c.license.verification === 'declared' && approve && !rightsNotes.trim()) throw err('Add a short rights note (why you are confident this can be streamed) before approving.', 400)

  const meta = tmdb?.id && tmdbConfigured() ? await tmdbMetadata(kind === 'movie' ? 'movie' : 'tv', tmdb.id) : null
  const epMeta = kind === 'episode' && meta ? (await tmdbSeason(meta.tmdb_id, season).catch(() => [])).find((e) => e.episode === Number(episode)) : null

  const verification = c.license.verification === 'license-verified' ? 'license-verified' : approve ? 'admin-approved' : 'declared'
  const extId = videoKey && c.videos.length > 1 ? `${externalId}#${videoKey}` : externalId

  return tx(() => {
    let titleId
    if (kind === 'movie') {
      if (meta) titleId = upsertTitleFromTmdb(meta, 'movie')
      else titleId = Number(db.prepare(`INSERT INTO titles (kind, title, description, poster, backdrop, year, runtime_min, genres) VALUES ('movie',?,?,?,?,?,?,?)`)
        .run(overrides.title || c.title, overrides.description || c.description, c.thumb, c.thumb, overrides.year || c.year, Math.round(video.durationSec / 60) || null, JSON.stringify(overrides.genres || [])).lastInsertRowid)
    } else {
      if (seriesId) titleId = Number(seriesId)
      else if (meta) titleId = upsertTitleFromTmdb(meta, 'series')
      else titleId = Number(db.prepare(`INSERT INTO titles (kind, title, description, poster, backdrop, year, genres) VALUES ('series',?,?,?,?,?,?)`)
        .run(overrides.seriesTitle || c.title, overrides.description || c.description, c.thumb, c.thumb, overrides.year || c.year, JSON.stringify(overrides.genres || [])).lastInsertRowid)
      if (!q.title(titleId) || q.title(titleId).kind !== 'series') throw err('Series not found', 404)
    }

    let episodeId = null
    if (kind === 'episode') {
      if (!Number(season) || !Number(episode)) throw err('Season and episode numbers are required', 400)
      db.prepare(`INSERT INTO episodes (title_id, season, episode, name, description, runtime_min, still, tmdb_episode_id) VALUES (?,?,?,?,?,?,?,?)
        ON CONFLICT(title_id, season, episode) DO UPDATE SET name=excluded.name, description=excluded.description, runtime_min=excluded.runtime_min, still=excluded.still, tmdb_episode_id=excluded.tmdb_episode_id`)
        .run(titleId, Number(season), Number(episode), epMeta?.name || overrides.episodeName || video.name, epMeta?.description || overrides.description || '', epMeta?.runtime_min || Math.round(video.durationSec / 60) || null, epMeta?.still || c.thumb, epMeta?.tmdb_episode_id || null)
      episodeId = db.prepare('SELECT id FROM episodes WHERE title_id = ? AND season = ? AND episode = ?').get(titleId, Number(season), Number(episode)).id
    }

    const existing = q.mediaFor(titleId, episodeId)
    if (existing) db.prepare('DELETE FROM media WHERE id = ?').run(existing.id)
    const mediaId = Number(db.prepare(`INSERT INTO media (title_id, episode_id, provider, external_id, page_url, license_type, license_url, license_ref, attribution, territories, territory_note, verification, rights_notes, approved_at, duration_sec, embed_url)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      titleId, episodeId, providerId, extId, c.pageUrl, c.license.shortName || c.license.type, c.license.licenseUrl, c.pageUrl, c.attribution,
      c.license.territories, c.license.territoryNote, verification, rightsNotes || c.license.reasons.join(' ') || null,
      verification === 'admin-approved' ? new Date().toISOString() : null, video.durationSec || null, c.embedUrl || null,
    ).lastInsertRowid)

    const ins = db.prepare('INSERT INTO sources (media_id, url, format, height, label, bytes) VALUES (?,?,?,?,?,?)')
    for (const s of sources) ins.run(mediaId, s.url, s.format, s.height, s.label, s.bytes)
    const subs = (video.subtitles || c.subtitles || []).filter((s) => isAllowedMediaUrl(s.url) && (!subtitleUrls || subtitleUrls.includes(s.url)))
    const insSub = db.prepare('INSERT INTO subtitles (media_id, lang, label, url, format, origin) VALUES (?,?,?,?,?,?)')
    for (const s of subs) insSub.run(mediaId, s.lang, s.label, s.url, s.format, s.origin)

    const cleared = verification !== 'declared'
    if (cleared) db.prepare("UPDATE titles SET status = 'published', updated_at = datetime('now') WHERE id = ?").run(titleId)
    invalidateLibrary()
    return { titleId, mediaId, episodeId, verification, status: q.title(titleId).status }
  })
}

export function refreshTitleStatus(titleId) {
  const media = q.mediaByTitle(titleId)
  const t = q.title(titleId)
  if (!t) return
  const anyCleared = media.some(isCleared)
  const next = !media.length ? 'draft' : anyCleared ? (media.filter(isCleared).every((m) => m.availability === 'unavailable') ? 'unavailable' : 'published') : 'draft'
  if (t.status !== next) { db.prepare("UPDATE titles SET status = ?, updated_at = datetime('now') WHERE id = ?").run(next, titleId); invalidateLibrary() }
}

export function adminTitle(id) {
  const t = q.title(id)
  if (!t) throw err('Title not found', 404)
  const episodes = q.episodes(id)
  return {
    ...t,
    item: publicItem(t, { withEpisodes: true }),
    media: q.mediaByTitle(id).map((m) => ({
      ...m,
      episode: episodes.find((e) => e.id === m.episode_id) || null,
      sources: q.sources(m.id),
      subtitles: q.subtitles(m.id),
      audio: JSON.parse(m.audio_json || '[]'),
    })),
    episodes,
  }
}

export { UpstreamError }

export function languageLabel(lang) {
  try { const n = new Intl.DisplayNames([lang, 'en'], { type: 'language' }).of(lang) || lang; return n.charAt(0).toLocaleUpperCase(lang) + n.slice(1) } catch { return lang }
}
