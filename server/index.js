// NetGo API + static server.
//   npm run dev    → Vite (5173) + this API (8787), Vite proxies /api
//   npm start      → this server serves the built app from dist/ and the API on one port
import fs from 'node:fs'
import path from 'node:path'
import express from 'express'
import { config, tmdbConfigured } from './config.js'
import { db, q, isCleared } from './db.js'
import { tmdb, suggestMatches, tmdbMetadata } from './tmdb.js'
import { providers, provider, isAllowedMediaUrl } from './providers/index.js'
import { listPublished, findTitle, publicItem, resolvePlayback, subtitleVtt, importCandidate, adminTitle, checkMedia, refreshTitleStatus, validateSubtitleUrl, languageLabel } from './library.js'
import { adminEnabled, checkPassword, issueToken, requireAdmin, loginLimiter, isAdminRequest } from './auth.js'

const app = express()
app.disable('x-powered-by')
app.set('trust proxy', 'loopback')
app.use(express.json({ limit: '1mb' }))

// Security headers
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'SAMEORIGIN',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  })
  next()
})

// CORS: the app is same-origin in production; only listed dev origins get CORS headers.
app.use('/api', (req, res, next) => {
  const origin = req.get('origin')
  if (origin && config.allowedOrigins.includes(origin)) {
    res.set({ 'Access-Control-Allow-Origin': origin, Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE' })
  }
  if (req.method === 'OPTIONS') return res.sendStatus(origin && config.allowedOrigins.includes(origin) ? 204 : 403)
  next()
})

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)
const int = (v, d = null) => (Number.isInteger(Number(v)) && v !== '' && v != null ? Number(v) : d)

// ── public ────────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  const count = db.prepare("SELECT COUNT(*) n FROM titles WHERE status = 'published'").get().n
  res.json({ ok: true, tmdb: tmdbConfigured(), region: config.region, territory: config.territory, admin: adminEnabled(), libraryTitles: count, providers: Object.values(providers).map((p) => ({ id: p.id, name: p.name })) })
})

app.get(/^\/api\/tmdb(\/.*)$/, wrap(async (req, res) => {
  const data = await tmdb(req.params[0], req.query)
  res.set('Cache-Control', 'public, max-age=600').json(data)
}))

app.get('/api/library', (req, res) => {
  res.set('Cache-Control', 'no-cache').json({ items: listPublished() })
})

app.get('/api/library/:id', (req, res) => {
  const t = findTitle(req.params.id)
  if (!t || (t.status !== 'published' && !isAdminRequest(req))) return res.status(404).json({ error: 'Not in library', code: 'NOT_IN_LIBRARY' })
  res.json(publicItem(t, { withEpisodes: true }))
})

app.get('/api/play/:id', wrap(async (req, res) => {
  const r = await resolvePlayback(req.params.id, { season: int(req.query.s), episode: int(req.query.e), admin: isAdminRequest(req) })
  res.set('Cache-Control', 'no-store').json(r)
}))

app.get('/api/subtitles/:id.vtt', wrap(async (req, res) => {
  const s = q.subtitle(int(req.params.id))
  if (!s) return res.status(404).send('Not found')
  const m = q.media(s.media_id)
  if (!isCleared(m) && !isAdminRequest(req)) return res.status(403).send('Not available')
  const vtt = await subtitleVtt(s.id)
  res.type('text/vtt; charset=utf-8').set('Cache-Control', 'public, max-age=3600').send(vtt)
}))

// ── admin ─────────────────────────────────────────────────────────────────
app.post('/api/admin/login', loginLimiter, (req, res) => {
  if (!adminEnabled()) return res.status(503).json({ error: 'Admin is disabled. Set ADMIN_PASSWORD (8+ characters) in .env and restart the server.' })
  if (!checkPassword(req.body?.password)) return res.status(401).json({ error: 'Wrong password' })
  res.json(issueToken())
})

const admin = express.Router()
admin.use(requireAdmin)

admin.get('/discover', wrap(async (req, res) => {
  const p = provider(String(req.query.provider || 'archive'))
  const data = await p.search(String(req.query.q || '').slice(0, 120), { page: Math.max(1, int(req.query.page, 1)), rows: 24 })
  const imported = new Set(db.prepare('SELECT provider, external_id FROM media').all().map((m) => `${m.provider}:${m.external_id.split('#')[0]}`))
  data.results = data.results.map((r) => ({ ...r, imported: imported.has(`${r.provider}:${r.externalId}`) }))
  res.json(data)
}))

admin.get('/candidate', wrap(async (req, res) => {
  const p = provider(String(req.query.provider))
  const c = await p.get(String(req.query.id))
  // live availability of the best rendition
  const probe = c.sources[0] ? await import('./http.js').then((h) => h.probeMedia(c.sources[0].url)) : { ok: false, error: 'No playable files' }
  res.json({ ...c, availability: probe })
}))

admin.get('/tmdb/search', wrap(async (req, res) => {
  res.json({ results: await suggestMatches(String(req.query.title || ''), int(req.query.year), req.query.type === 'tv' ? 'tv' : 'movie') })
}))

admin.get('/tmdb/:type/:id', wrap(async (req, res) => {
  const type = req.params.type === 'tv' ? 'tv' : 'movie'
  res.json(await tmdbMetadata(type, int(req.params.id)))
}))

admin.post('/import', wrap(async (req, res) => {
  const b = req.body || {}
  const r = await importCandidate({
    providerId: String(b.provider), externalId: String(b.externalId), videoKey: b.videoKey ? String(b.videoKey) : undefined,
    kind: b.kind === 'episode' ? 'episode' : 'movie', tmdb: b.tmdbId ? { id: int(b.tmdbId) } : null,
    seriesId: int(b.seriesId), season: int(b.season), episode: int(b.episode), approve: b.approve === true,
    rightsNotes: String(b.rightsNotes || '').slice(0, 2000), overrides: b.overrides || {},
    subtitleUrls: Array.isArray(b.subtitleUrls) ? b.subtitleUrls.map(String) : undefined,
  })
  res.status(201).json({ ...r, title: adminTitle(r.titleId) })
}))

admin.get('/titles', (req, res) => {
  const rows = q.titles().map((t) => {
    const media = q.mediaByTitle(t.id)
    return { id: t.id, title: t.title, kind: t.kind, year: t.year, poster: t.poster, status: t.status, tmdb_id: t.tmdb_id, tmdb_type: t.tmdb_type, updated_at: t.updated_at,
      mediaCount: media.length, pending: media.filter((m) => m.verification === 'declared').length, unavailable: media.filter((m) => m.availability === 'unavailable').length,
      licenses: [...new Set(media.map((m) => m.license_type))] }
  })
  res.json({ titles: rows })
})

admin.get('/titles/:id', (req, res) => res.json(adminTitle(int(req.params.id))))

admin.patch('/titles/:id', wrap(async (req, res) => {
  const id = int(req.params.id)
  const t = q.title(id)
  if (!t) return res.status(404).json({ error: 'Not found' })
  const b = req.body || {}
  if (b.tmdbId !== undefined) {
    if (b.tmdbId === null) db.prepare('UPDATE titles SET tmdb_id = NULL, tmdb_type = NULL WHERE id = ?').run(id)
    else {
      const type = t.kind === 'movie' ? 'movie' : 'tv'
      const clash = q.titleByTmdb(type, int(b.tmdbId))
      if (clash && clash.id !== id) return res.status(409).json({ error: `TMDB ${type} ${b.tmdbId} is already linked to “${clash.title}”.` })
      const m = await tmdbMetadata(type, int(b.tmdbId))
      db.prepare(`UPDATE titles SET tmdb_id=?, tmdb_type=?, title=?, description=?, poster=?, backdrop=?, logo=?, year=?, genres=?, runtime_min=?, rating=?, vote_count=?, certification=?, cast_json=?, director=? WHERE id=?`)
        .run(m.tmdb_id, type, m.title, m.description, m.poster, m.backdrop, m.logo, m.year, JSON.stringify(m.genres), m.runtime_min, m.rating, m.vote_count, m.certification, JSON.stringify(m.cast), m.director, id)
    }
  }
  const fields = { title: 'title', description: 'description', year: 'year', poster: 'poster', backdrop: 'backdrop', runtime_min: 'runtime_min', certification: 'certification' }
  for (const [k, col] of Object.entries(fields)) {
    if (b[k] === undefined) continue
    if ((k === 'poster' || k === 'backdrop') && b[k] && !/^https:\/\/(image\.tmdb\.org|archive\.org|upload\.wikimedia\.org|commons\.wikimedia\.org)\//.test(b[k])) return res.status(400).json({ error: `${k} must be an https image from TMDB, archive.org or Wikimedia` })
    db.prepare(`UPDATE titles SET ${col} = ? WHERE id = ?`).run(b[k] === '' ? null : b[k], id)
  }
  if (Array.isArray(b.genres)) db.prepare('UPDATE titles SET genres = ? WHERE id = ?').run(JSON.stringify(b.genres.map(String).slice(0, 10)), id)
  if (b.status === 'draft' || b.status === 'published') {
    if (b.status === 'published' && !q.mediaByTitle(id).some(isCleared)) return res.status(400).json({ error: 'Approve the rights for at least one video before publishing.' })
    db.prepare('UPDATE titles SET status = ? WHERE id = ?').run(b.status, id)
  }
  db.prepare("UPDATE titles SET updated_at = datetime('now') WHERE id = ?").run(id)
  res.json(adminTitle(id))
}))

admin.delete('/titles/:id', (req, res) => {
  db.prepare('DELETE FROM titles WHERE id = ?').run(int(req.params.id))
  res.json({ ok: true })
})

admin.patch('/media/:id', (req, res) => {
  const m = q.media(int(req.params.id))
  if (!m) return res.status(404).json({ error: 'Not found' })
  const b = req.body || {}
  const num = (v) => (v === null || v === '' ? null : Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : undefined)
  for (const k of ['intro_start', 'intro_end', 'credits_start']) {
    if (b[k] === undefined) continue
    const v = num(b[k])
    if (v === undefined) return res.status(400).json({ error: `${k} must be seconds` })
    db.prepare(`UPDATE media SET ${k} = ? WHERE id = ?`).run(v, m.id)
  }
  if (b.verification === 'admin-approved' || b.verification === 'rejected' || b.verification === 'declared') {
    if (b.verification === 'admin-approved' && !String(b.rightsNotes || m.rights_notes || '').trim()) return res.status(400).json({ error: 'Add a rights note before approving.' })
    if (m.verification === 'license-verified' && b.verification === 'declared') return res.status(400).json({ error: 'Already license-verified' })
    db.prepare('UPDATE media SET verification = ?, rights_notes = COALESCE(?, rights_notes), approved_at = ? WHERE id = ?')
      .run(b.verification, b.rightsNotes ? String(b.rightsNotes).slice(0, 2000) : null, b.verification === 'admin-approved' ? new Date().toISOString() : null, m.id)
    refreshTitleStatus(m.title_id)
  }
  res.json(adminTitle(m.title_id))
})

admin.post('/media/:id/check', wrap(async (req, res) => {
  const m = q.media(int(req.params.id))
  if (!m) return res.status(404).json({ error: 'Not found' })
  await checkMedia(m, { force: true })
  refreshTitleStatus(m.title_id)
  res.json(adminTitle(m.title_id))
}))

admin.post('/check-all', wrap(async (req, res) => {
  const all = db.prepare('SELECT * FROM media').all()
  let ok = 0
  for (const m of all) { if (await checkMedia(m, { force: true })) ok++; refreshTitleStatus(m.title_id) }
  res.json({ checked: all.length, available: ok })
}))

admin.post('/media/:id/subtitles', wrap(async (req, res) => {
  const m = q.media(int(req.params.id))
  if (!m) return res.status(404).json({ error: 'Not found' })
  const { lang, label, url, content } = req.body || {}
  if (!/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(String(lang || ''))) return res.status(400).json({ error: 'Language must be a code like en, ar or pt-BR' })
  if (url) {
    if (!isAllowedMediaUrl(url)) return res.status(400).json({ error: 'Subtitle URLs must be https links on an allowed host (archive.org, Wikimedia, download.blender.org). Upload the file instead for other sources.' })
    await validateSubtitleUrl(url, lang)
  } else if (!content || String(content).length > 1_500_000 || !/-->/.test(content)) {
    return res.status(400).json({ error: 'Provide a .vtt or .srt file (max 1.5 MB)' })
  }
  const fmt = url ? (/\.srt($|\?)/i.test(url) ? 'srt' : 'vtt') : String(content).trimStart().startsWith('WEBVTT') ? 'vtt' : 'srt'
  db.prepare('INSERT INTO subtitles (media_id, lang, label, url, content, format, origin) VALUES (?,?,?,?,?,?,?)')
    .run(m.id, lang, String(label || languageLabel(lang)).slice(0, 60), url || null, url ? null : String(content), fmt, url ? 'url' : 'upload')
  res.json(adminTitle(m.title_id))
}))

admin.delete('/subtitles/:id', (req, res) => {
  const s = q.subtitle(int(req.params.id))
  if (!s) return res.status(404).json({ error: 'Not found' })
  db.prepare('DELETE FROM subtitles WHERE id = ?').run(s.id)
  res.json(adminTitle(q.media(s.media_id).title_id))
})

admin.delete('/media/:id', (req, res) => {
  const m = q.media(int(req.params.id))
  if (!m) return res.status(404).json({ error: 'Not found' })
  db.prepare('DELETE FROM media WHERE id = ?').run(m.id)
  if (m.episode_id) db.prepare('DELETE FROM episodes WHERE id = ?').run(m.episode_id)
  refreshTitleStatus(m.title_id)
  res.json(adminTitle(m.title_id))
})

app.use('/api/admin', admin)
app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown API route' }))

// ── static app (production) ───────────────────────────────────────────────
const dist = path.join(config.root, 'dist')
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { index: false, maxAge: '1y', setHeaders: (res, p) => { if (p.endsWith('.html')) res.set('Cache-Control', 'no-cache') } }))
  app.get(/^(?!\/api\/).*/, (req, res) => res.set('Cache-Control', 'no-cache').sendFile(path.join(dist, 'index.html')))
}

// ── errors ────────────────────────────────────────────────────────────────
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500
  if (status >= 500 && status !== 503) console.error('[api]', req.method, req.path, err.message)
  res.status(status).json({ error: status === 500 ? 'Something went wrong on the server.' : err.message, code: err.code })
})

app.listen(config.port, () => {
  console.log(`NetGo API on http://localhost:${config.port}  (TMDB ${tmdbConfigured() ? 'on' : 'off'}, territory ${config.territory}, admin ${adminEnabled() ? 'on' : 'off — set ADMIN_PASSWORD'})`)
})
