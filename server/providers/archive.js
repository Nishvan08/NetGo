// Internet Archive provider — https://archive.org/developers/
// Uses the public Advanced Search and Metadata APIs (no key required). License status comes from the
// item's `licenseurl` field, which is set by the uploader: it is treated as *declared*, never verified.
import { fetchJson } from '../http.js'
import { classifyLicense, looksLikeExtract } from '../licensing.js'

const COLLECTIONS = ['feature_films', 'classic_tv', 'moviesandfilms', 'short_films', 'animationandcartoons', 'film_noir', 'sci-fi_horror', 'comedy_films', 'silent_films', 'documentaries', 'opensource_movies']
const VIDEO_FORMATS = { 'h.264': 'mp4', 'h.264 ia': 'mp4', 'mpeg4': 'mp4', '512kb mpeg4': 'mp4', 'webm': 'webm' }

const strip = (s = '') => String(Array.isArray(s) ? s.join('\n') : s).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim()
const parseLen = (v) => {
  if (v == null) return 0
  if (/^\d+(\.\d+)?$/.test(String(v))) return Number(v)
  const parts = String(v).replace(/[^\d:]/g, '').split(':').map(Number)
  return parts.reduce((a, n) => a * 60 + n, 0)
}
const dl = (id, name) => `https://archive.org/download/${encodeURIComponent(id)}/${name.split('/').map(encodeURIComponent).join('/')}`
const ID_RE = /^[A-Za-z0-9._-]{1,120}$/

// Discovery presets: curated Internet Archive film collections. Licences there are set by the uploader,
// so everything found here is "declared" and needs an admin's approval before it streams.
export const PRESETS = {
  'feature-films': { label: 'Feature Films collection', collections: ['feature_films'] },
  'silent': { label: 'Silent Films', collections: ['silent_films'] },
  'noir': { label: 'Film Noir', collections: ['film_noir'] },
  'scifi-horror': { label: 'Sci-Fi / Horror', collections: ['sci-fi_horror'] },
  'comedy': { label: 'Comedy Films', collections: ['comedy_films'] },
  'animation': { label: 'Animation & Cartoons', collections: ['animationandcartoons'] },
  'documentary': { label: 'Documentaries', collections: ['documentaries'] },
  'classic-tv': { label: 'Classic TV', collections: ['classic_tv'] },
  'cc-films': { label: 'Creative Commons films (Community Video)', collections: ['opensource_movies'], extra: 'licenseurl:*creativecommons* AND (subject:(film OR movie OR feature OR documentary) OR title:(film OR movie))' },
}

export const archive = {
  id: 'archive',
  name: 'Internet Archive',
  verifiesLicense: false,
  hosts: ['archive.org'],

  presets: Object.entries(PRESETS).map(([id, p]) => ({ id, label: p.label })),

  async search(query = '', { page = 1, rows = 30, licensedOnly = true, preset } = {}) {
    const pr = PRESETS[preset]
    const parts = [`mediatype:movies`, `collection:(${(pr?.collections || COLLECTIONS).join(' OR ')})`]
    if (pr?.extra) parts.push(`(${pr.extra})`)
    if (licensedOnly) parts.push('licenseurl:(*publicdomain* OR *creativecommons*)')
    const term = query.replace(/[^\p{L}\p{N}\s'-]/gu, ' ').trim()
    if (term) parts.push(`(title:(${term}) OR subject:(${term}) OR creator:(${term}))`)
    const params = new URLSearchParams({ q: parts.join(' AND '), rows: String(Math.min(rows, 50)), page: String(page), output: 'json' })
    ;['identifier', 'title', 'year', 'licenseurl', 'runtime', 'downloads', 'description', 'creator', 'collection'].forEach((f) => params.append('fl[]', f))
    params.append('sort[]', 'downloads desc')
    const data = await fetchJson(`https://archive.org/advancedsearch.php?${params}`, { ttl: 30 * 60_000 })
    return {
      hasMore: page * Math.min(rows, 50) < data.response.numFound,
      total: data.response.numFound,
      results: data.response.docs.map((d) => {
        const year = Number(String(d.year || '').slice(0, 4)) || null
        const durationSec = parseLen(d.runtime)
        return {
          provider: 'archive',
          externalId: d.identifier,
          title: strip(d.title),
          year,
          description: strip(d.description).slice(0, 400),
          durationSec,
          thumb: `https://archive.org/services/img/${d.identifier}`,
          pageUrl: `https://archive.org/details/${d.identifier}`,
          license: classifyLicense(d.licenseurl, { provider: 'archive', year }),
          isExtract: looksLikeExtract(strip(d.title), durationSec),
          popularity: d.downloads,
          collections: [].concat(d.collection || []),
        }
      }),
    }
  },

  async get(identifier) {
    if (!ID_RE.test(identifier)) throw Object.assign(new Error('Invalid Internet Archive identifier'), { status: 400 })
    const d = await fetchJson(`https://archive.org/metadata/${encodeURIComponent(identifier)}`, { ttl: 30 * 60_000 })
    if (!d.metadata) throw Object.assign(new Error('Item not found on the Internet Archive'), { status: 404 })
    const m = d.metadata
    const year = Number(String(m.year || m.date || '').slice(0, 4)) || null

    // Group derivative files under their original so each "video" lists its renditions.
    const groups = new Map()
    for (const f of d.files || []) {
      const fmt = VIDEO_FORMATS[String(f.format || '').toLowerCase()]
      if (!fmt) continue
      const key = f.source === 'derivative' && f.original ? f.original : f.name
      if (!groups.has(key)) groups.set(key, { key, name: key.replace(/\.[^.]+$/, ''), durationSec: 0, sources: [] })
      const g = groups.get(key)
      g.durationSec = Math.max(g.durationSec, parseLen(f.length))
      g.sources.push({
        url: dl(identifier, f.name),
        format: fmt,
        height: Number(f.height) || (String(f.format).startsWith('512Kb') ? 240 : null),
        label: f.format,
        bytes: Number(f.size) || null,
      })
    }
    const subs = (d.files || []).filter((f) => /\.(srt|vtt)$/i.test(f.name)).map((f) => {
      const asr = /\.asr\./i.test(f.name)
      const lang = (f.name.match(/\.([a-z]{2,3})(?:\.asr)?\.(?:srt|vtt)$/i)?.[1] || 'en').toLowerCase()
      return {
        lang: lang === 'asr' ? 'en' : lang,
        label: asr ? 'English (auto-generated)' : `${lang.toUpperCase()} subtitles`,
        url: dl(identifier, f.name),
        format: f.name.toLowerCase().endsWith('.vtt') ? 'vtt' : 'srt',
        forFile: f.name.replace(/(\.asr)?\.(srt|vtt)$/i, '').replace(/\.[a-z]{2,3}$/i, ''),
        origin: 'archive',
      }
    })
    const videos = [...groups.values()]
      .filter((g) => g.sources.length)
      .map((g) => ({ ...g, sources: g.sources.sort((a, b) => (b.height || 0) - (a.height || 0)), subtitles: subs.filter((s) => g.key.startsWith(s.forFile) || s.forFile.startsWith(g.name)) }))
      .sort((a, b) => b.durationSec - a.durationSec)

    const title = strip(m.title) || identifier
    const main = videos[0]
    return {
      provider: 'archive',
      externalId: identifier,
      title,
      year,
      description: strip(m.description),
      creator: strip(m.creator),
      durationSec: main?.durationSec || parseLen(m.runtime),
      thumb: `https://archive.org/services/img/${identifier}`,
      pageUrl: `https://archive.org/details/${identifier}`,
      embedUrl: `https://archive.org/embed/${identifier}`,
      license: classifyLicense(m.licenseurl, { provider: 'archive', year }),
      rightsText: strip(m.rights || m['possible-copyright-status'] || ''),
      attribution: `“${title}”${m.creator ? ` by ${strip(m.creator)}` : ''} — via the Internet Archive (archive.org/details/${identifier})`,
      isExtract: looksLikeExtract(title, main?.durationSec || 0),
      videos,
      sources: main?.sources || [],
      subtitles: main?.subtitles || [],
    }
  },
}
