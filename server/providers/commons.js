// Wikimedia Commons provider — https://commons.wikimedia.org/w/api.php
// Commons only hosts freely licensed or public-domain media and every file carries machine-readable
// license metadata reviewed by the community, so CC/CC0 files are treated as license-verified.
// (Public-domain claims are still territory-dependent and go through review.)
import { fetchJson } from '../http.js'
import { classifyLicense, looksLikeExtract } from '../licensing.js'

const API = 'https://commons.wikimedia.org/w/api.php'
const strip = (s = '') => String(s).replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/\s+/g, ' ').trim()
const VI = 'url|size|mediatype|extmetadata|derivatives'
const META = 'LicenseShortName|LicenseUrl|Artist|ImageDescription|DateTimeOriginal|ObjectName|Credit|AttributionRequired'

function cleanName(fileTitle) {
  return fileTitle.replace(/^File:/, '').replace(/\.(webm|ogv|ogg|mp4|mpg|mpeg)$/i, '').replace(/[_]+/g, ' ')
    .replace(/\b(4k|1080p|720p|full movie|hd)\b/gi, '').replace(/\s*[-–]\s*(Blender Fo?undation)\s*$/i, '').replace(/\s{2,}/g, ' ').trim()
}

function toCandidate(page) {
  const vi = page.videoinfo?.[0]
  if (!vi) return null
  const em = vi.extmetadata || {}
  const v = (k) => strip(em[k]?.value || '')
  const year = Number((v('DateTimeOriginal').match(/(18|19|20)\d{2}/) || [])[0]) || null
  const licenseRaw = v('LicenseUrl') || v('LicenseShortName')
  const license = classifyLicense(licenseRaw.includes('creativecommons') || licenseRaw.includes('publicdomain') ? licenseRaw : v('LicenseShortName'), { provider: 'commons', verifiedBySource: true, year })
  license.shortName = v('LicenseShortName')
  const title = v('ObjectName') && !/\.(webm|ogv)$/i.test(v('ObjectName')) ? cleanName(v('ObjectName')) : cleanName(page.title)
  const durationSec = Number(vi.duration) || 0
  const sources = (vi.derivatives || [])
    .map((d) => {
      const k = d.transcodekey || ''
      const m = k.match(/^(\d+)p\.(vp9|vp8)\.webm$/) || k.match(/^(\d+)p\.mpeg4\.(mov|mp4)$/)
      if (!m) return null
      return { url: d.src, format: k.includes('webm') ? 'webm' : 'mp4', height: Number(m[1]), label: k, bytes: null }
    })
    .filter(Boolean)
  // Originals can be several GB (4K masters); only offer them when they're a reasonable size.
  if (/\.webm$/i.test(page.title) && vi.url && (vi.size || 0) < 1.5e9) sources.push({ url: vi.url.split('?')[0], format: 'webm', height: vi.height || null, label: 'original', bytes: vi.size })
  // Prefer webm per height; keep one mp4 fallback for Safari.
  const byHeight = new Map()
  for (const s of sources.sort((a, b) => (a.format === 'webm' ? -1 : 1) - (b.format === 'webm' ? -1 : 1))) {
    const k = `${s.height}-${s.format}`
    if (!byHeight.has(k)) byHeight.set(k, s)
  }
  // Commons "Artist" fields often carry wiki footnotes and archive notes — keep the credit itself.
  const artist = v('Artist').replace(/\[\d+\]/g, '').replace(/\([^()]*(archived|archive\.org|about page)[^()]*\)/gi, '').replace(/;\s*about page.*$/i, '')
    .replace(/\s*\|\s*/g, ', ').replace(/\s+,/g, ',').replace(/,\s*,/g, ',').replace(/[\s,;]+$/, '').trim().slice(0, 140)
  return {
    provider: 'commons',
    externalId: page.title,
    title,
    year,
    description: v('ImageDescription').slice(0, 1200),
    creator: artist,
    durationSec,
    thumb: vi.thumburl || `https://commons.wikimedia.org/w/thumb.php?f=${encodeURIComponent(page.title.replace(/^File:/, ''))}&w=640`,
    pageUrl: `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`,
    embedUrl: null,
    license,
    rightsText: v('Credit'),
    attribution: `“${title}”${artist ? ` by ${artist}` : ''}, ${license.shortName || license.type} — via Wikimedia Commons`,
    isExtract: looksLikeExtract(page.title + ' ' + title, durationSec),
    sources: [...byHeight.values()].sort((a, b) => (b.height || 0) - (a.height || 0)),
    subtitles: [],
  }
}

async function timedText(fileTitle) {
  const name = fileTitle.replace(/^File:/, '')
  const data = await fetchJson(`${API}?action=query&format=json&list=allpages&apnamespace=102&aplimit=100&apprefix=${encodeURIComponent(name)}`, { ttl: 60 * 60_000 }).catch(() => null)
  return (data?.query?.allpages || []).map((p) => {
    const m = p.title.match(/\.([a-z-]{2,10})\.(srt|vtt)$/i)
    if (!m) return null
    const lang = m[1].toLowerCase()
    let label = lang
    try { const n = new Intl.DisplayNames([lang, 'en'], { type: 'language' }).of(lang) || lang; label = n.charAt(0).toLocaleUpperCase(lang) + n.slice(1) } catch { /* keep code */ }
    return { lang, label, url: `${API}?action=timedtext&title=${encodeURIComponent(fileTitle)}&lang=${encodeURIComponent(lang)}&trackformat=vtt`, format: 'vtt', origin: 'commons' }
  }).filter(Boolean)
}

export const commons = {
  id: 'commons',
  name: 'Wikimedia Commons',
  verifiesLicense: true,
  hosts: ['upload.wikimedia.org', 'commons.wikimedia.org'],

  async search(query = '', { page = 1, rows = 30, minMinutes = 8 } = {}) {
    const term = query.replace(/[^\p{L}\p{N}\s'-]/gu, ' ').trim()
    const srsearch = `filetype:video ${term || 'film'} -trailer -teaser -excerpt`
    const params = new URLSearchParams({
      action: 'query', format: 'json', generator: 'search', gsrnamespace: '6', gsrsearch: srsearch,
      gsrlimit: String(Math.min(rows, 50)), gsroffset: String((page - 1) * rows), prop: 'videoinfo', viprop: VI,
      viextmetadatafilter: META, iiurlwidth: '640',
    })
    const data = await fetchJson(`${API}?${params}`, { ttl: 30 * 60_000 })
    const pages = Object.values(data.query?.pages || {}).sort((a, b) => a.index - b.index)
    const results = pages.map(toCandidate).filter(Boolean)
      .map((c) => ({ ...c, isExtract: c.isExtract || looksLikeExtract(c.title, c.durationSec, minMinutes) }))
    return { total: data.query?.searchinfo?.totalhits ?? results.length, results }
  },

  async get(fileTitle) {
    if (!/^File:[^#<>[\]|{}]{1,240}$/.test(fileTitle)) throw Object.assign(new Error('Invalid Commons file title'), { status: 400 })
    const params = new URLSearchParams({ action: 'query', format: 'json', titles: fileTitle, prop: 'videoinfo', viprop: VI, viextmetadatafilter: META })
    const data = await fetchJson(`${API}?${params}`, { ttl: 30 * 60_000 })
    const page = Object.values(data.query?.pages || {})[0]
    if (!page || page.missing !== undefined) throw Object.assign(new Error('File not found on Wikimedia Commons'), { status: 404 })
    const c = toCandidate(page)
    if (!c) throw Object.assign(new Error('That Commons file is not a video'), { status: 422 })
    c.subtitles = await timedText(page.title)
    c.videos = [{ key: page.title, name: c.title, durationSec: c.durationSec, sources: c.sources, subtitles: c.subtitles }]
    return c
  },
}
