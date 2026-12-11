// Wikimedia Commons provider — https://commons.wikimedia.org/w/api.php
// Commons only hosts freely licensed or public-domain media and every file carries machine-readable
// license metadata reviewed by the community, so CC/CC0 files are treated as license-verified.
// (Public-domain claims are still territory-dependent and go through review.)
import { fetchJson } from '../http.js'
import { classifyLicense, looksLikeExtract } from '../licensing.js'

const API = 'https://commons.wikimedia.org/w/api.php'
const strip = (s = '') => String(s).replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/\s+/g, ' ').trim()
const VI = 'url|size|mediatype|extmetadata|derivatives'
const META = 'LicenseShortName|LicenseUrl|Artist|ImageDescription|DateTimeOriginal|ObjectName|Credit|AttributionRequired|Categories'

// Discovery presets. `hastemplate:` selects files by the licence template on their description page, so
// every hit carries the specific public-domain rationale (or CC licence) that Commons reviewers check.
// `filesize:` (KB) skips short clips early; duration is then checked exactly from the file metadata.
export const PRESETS = {
  'pd-us-expired': { label: 'Public domain — US copyright expired (pre-1931 releases)', search: 'filetype:video filesize:>60000 hastemplate:"PD-US-expired"' },
  'pd-us-not-renewed': { label: 'Public domain — US copyright not renewed', search: 'filetype:video filesize:>100000 hastemplate:"PD-US-not renewed"' },
  'pd-us-no-notice': { label: 'Public domain — published without copyright notice', search: 'filetype:video filesize:>100000 hastemplate:"PD-US-no notice"' },
  'pd-usgov': { label: 'Public domain — US Government works (documentaries)', search: 'filetype:video filesize:>150000 hastemplate:"PD-USGov" deepcat:"Documentary films"' },
  'silent': { label: 'Silent films (public domain)', search: 'filetype:video filesize:>60000 deepcat:"Silent films videos"' },
  'animation': { label: 'Animated films', search: 'filetype:video filesize:>60000 deepcat:"Animated films"' },
  'documentary': { label: 'Documentaries', search: 'filetype:video filesize:>150000 deepcat:"Documentary films"' },
  'open-movies': { label: 'Blender Foundation open movies (CC BY)', search: 'filetype:video deepcat:"Blender Foundation"' },
}

/** Licence-rationale categories that templates such as {{PD-US-expired}} add to a file page. */
const PD_REASON = /^(PD[ -]US[ -](expired|not renewed|no notice|unpublished|Government|Army|Navy|Air Force|Marines|NASA|Coast Guard|Military|NARA)|PD[ -]USGov|PD[ -]US[ -]1923|PD[ -]old[ -](70|80|100)(?![ -]auto)|PD[ -]1996|Public domain due to (age|copyright expiration))/i
const FILM_CAT = /\b(films?|movies?|documentar|animated|cartoons?|serials?|newsreels?|television episodes?)\b/i

function cleanName(fileTitle) {
  return fileTitle.replace(/^File:/, '').replace(/\.(webm|ogv|ogg|mp4|mpg|mpeg)$/i, '').replace(/[_]+/g, ' ')
    .replace(/\b(4k|1080p|720p|full movie|hd)\b/gi, '').replace(/\s*[-–]\s*(Blender Fo?undation)\s*$/i, '').replace(/\s{2,}/g, ' ').trim()
}

/** Upload names carry years, directors and format notes ("Detour (1945) by Edgar G. Ulmer", "… - 16mm - UHD"). */
export function tidyTitle(raw) {
  let t = cleanName(String(raw).split(/title QS:|label QS:/)[0]).replace(/^["“”']+|["“”']+$/g, '').trim()
  const paren = t.match(/^(.{2,}?)\s*\((?:1[89]\d{2}|20\d{2})(?:[^)]*)\)/)
  if (paren) t = paren[1]
  // "The Italian (Reginald Barker, 1915)" — a credit-and-year parenthetical at the end.
  t = t.replace(/\s*\([^()]*\b(?:1[89]\d{2}|20\d{2})\b[^()]*\)\s*$/, '')
  // Upload notes: "- silent", "640 x 480", "Technicolor Version".
  t = t.replace(/\s*[-–]\s*silent\b.*$/i, '').replace(/\s*\b\d{3,4}\s*x\s*\d{3,4}\b.*$/i, '').replace(/\s*[-–]?\s*technicolou?r\s+ver(?:i)?son\b.*$/i, '')
  // "VoyagetothePlanetofPrehistoricWomen" → words (only for long names with no spaces).
  if (!/\s/.test(t) && t.length > 12 && /[a-z][A-Z]/.test(t)) t = t.replace(/([a-z])([A-Z])/g, '$1 $2')
  return t
    .replace(/\s*[-–]\s*(16mm|35mm|flat|mono|uhd|sd|hq|restored|colori[sz]ed).*$/i, '')
    .replace(/\s*\((raw|restored|remastered|colori[sz]ed|high quality|hq|full)[^)]*\)\s*/gi, ' ')
    .replace(/\b(high quality|full film|complete film)\b/gi, '')
    .replace(/[\s,.-]*(?<!\d)(1[89]\d{2}|20\d{2})\s*$/, '')
    .replace(/\s+film$/i, '')
    .replace(/\s{2,}/g, ' ').trim()
}

// Commons files whose only transcode is MPEG-4 Part 2 (mp4v, Safari-only) but whose original WebM streams
// fine: their original is offered despite its size. Each was checked by hand (codec, size, bitrate).
// Checked 2026-12-12: every original below is VP9 WebM (Opus/Vorbis audio), answers range requests with CORS,
// and decoded and seeked to 5 min before the end in Chrome. Commons' only playable-elsewhere transcode for each
// is 360p mp4v, which Chrome, Edge and Firefox can't decode. (TheYoungLovers - NeverFear - 1950.ogv was
// checked too and left out: its original is Theora, which Chrome no longer decodes.)
export const LARGE_ORIGINALS = {
  'File:The Front Page (1931).webm': { url: 'https://upload.wikimedia.org/wikipedia/commons/9/91/The_Front_Page_%281931%29.webm', height: 1080, bytes: 2214531515 }, // 1436x1080, 2.21 GB, ~2.9 Mbps
  "File:A Lady's Morals (1930).webm": { url: 'https://upload.wikimedia.org/wikipedia/commons/6/60/A_Lady%27s_Morals_%281930%29.webm', height: 540, bytes: 1859258014 }, // 720x540, 1.86 GB, ~2.9 Mbps
  "File:A Soldier's Plaything (1930).webm": { url: 'https://upload.wikimedia.org/wikipedia/commons/c/c5/A_Soldier%27s_Plaything_%281930%29.webm', height: 538, bytes: 1835893198 }, // 716x538, 1.84 GB, ~4.3 Mbps
  "File:A Woman of Paris, A Drama of Fate (1923) by Charlie Chaplin.webm": { url: 'https://upload.wikimedia.org/wikipedia/commons/0/06/A_Woman_of_Paris%2C_A_Drama_of_Fate_%281923%29_by_Charlie_Chaplin.webm', height: 1080, bytes: 2437730554 }, // 1440x1080, 2.44 GB, ~4 Mbps
  "File:Beau Bandit (1930).webm": { url: 'https://upload.wikimedia.org/wikipedia/commons/d/db/Beau_Bandit_%281930%29.webm', height: 540, bytes: 1986398843 }, // 706x540, 1.99 GB, ~4.1 Mbps
  "File:El presidio (1930).webm": { url: 'https://upload.wikimedia.org/wikipedia/commons/6/6f/El_presidio_%281930%29.webm', height: 540, bytes: 2713949737 }, // 720x540, 2.71 GB, ~4.1 Mbps
  "File:Lord Byron of Broadway (1930).webm": { url: 'https://upload.wikimedia.org/wikipedia/commons/6/67/Lord_Byron_of_Broadway_%281930%29.webm', height: 540, bytes: 4153536449 }, // 720x540, 4.15 GB, ~7.2 Mbps
  "File:One Romantic Night (1930).webm": { url: 'https://upload.wikimedia.org/wikipedia/commons/b/bf/One_Romantic_Night_%281930%29.webm', height: 540, bytes: 3678147537 }, // 720x540, 3.68 GB, ~6.8 Mbps
  "File:The Belle of Broadway (1926) by Harry O. Hoyt.webm": { url: 'https://upload.wikimedia.org/wikipedia/commons/1/18/The_Belle_of_Broadway_%281926%29_by_Harry_O._Hoyt.webm', height: 1072, bytes: 1724387755 }, // 1469x1072, 1.72 GB, ~3.8 Mbps
}
const LARGE_ORIGINAL_OK = new Set(Object.keys(LARGE_ORIGINALS))

function toCandidate(page) {
  const vi = page.videoinfo?.[0]
  if (!vi) return null
  const em = vi.extmetadata || {}
  const v = (k) => strip(em[k]?.value || '')
  const categories = v('Categories').split('|').map((c) => c.trim()).filter(Boolean)
  // "Videos of films from 1923" is the film's release year; DateTimeOriginal is sometimes the upload or scan date.
  const filmYear = Number(categories.map((c) => c.match(/^Videos of (?:films )?from (\d{4})|^(?:\d{4}) films?$/)?.[1]).find(Boolean)) || null
  const year = filmYear || Number((v('DateTimeOriginal').match(/(18|19|20)\d{2}/) || [])[0]) || null
  const pdEvidence = categories.filter((c) => PD_REASON.test(c))
  const licenseRaw = v('LicenseUrl') || v('LicenseShortName')
  const license = classifyLicense(licenseRaw.includes('creativecommons') || licenseRaw.includes('publicdomain') ? licenseRaw : v('LicenseShortName'), { provider: 'commons', verifiedBySource: true, year, pdEvidence })
  license.shortName = license.type.startsWith('Public domain') ? license.type : v('LicenseShortName')
  const title = tidyTitle(v('ObjectName') && !/\.(webm|ogv)$/i.test(v('ObjectName')) ? v('ObjectName') : page.title) || cleanName(page.title)
  const durationSec = Number(vi.duration) || 0
  const sources = (vi.derivatives || [])
    .map((d) => {
      const k = d.transcodekey || ''
      const m = k.match(/^(\d+)p\.(vp9|vp8)\.webm$/) || k.match(/^(\d+)p\.mpeg4\.(mov|mp4)$/)
      if (!m) return null
      return { url: d.src, format: k.includes('webm') ? 'webm' : 'mp4', height: Number(m[1]), label: k, bytes: null }
    })
    .filter(Boolean)
  // Originals can be several GB (4K masters); only offer them when they're a reasonable size, or when the file
  // is listed in LARGE_ORIGINAL_OK (reviewed by hand: Commons has no browser-playable transcode of it).
  if (/\.webm$/i.test(page.title) && vi.url && ((vi.size || 0) < 1.5e9 || LARGE_ORIGINAL_OK.has(page.title))) sources.push({ url: vi.url.split('?')[0], format: 'webm', height: vi.height || null, label: 'original', bytes: vi.size })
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
    // A film category, or the work's own category (Commons files a feature under "Category:<Title>").
    isFilm: categories.some((c) => FILM_CAT.test(c)) || /\bfilm|movie\b/i.test(page.title)
      || categories.some((c) => { const a = c.toLowerCase().replace(/[^a-z0-9]/g, ''), b = title.toLowerCase().replace(/[^a-z0-9]/g, ''); return b.length > 3 && a.startsWith(b) }),
    hasCaptions: categories.some((c) => /closed captioning|subtitles/i.test(c)),
    categories: categories.filter((c) => !/^(Videos? display resolution|Files with|Uploaded with|Videos uploaded by|WebM videos|Ogg Theora videos|Media of the day|Featured)/i.test(c)).slice(0, 20),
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

  presets: Object.entries(PRESETS).map(([id, p]) => ({ id, label: p.label })),

  async search(query = '', { page = 1, rows = 30, minMinutes = 8, preset } = {}) {
    const term = query.replace(/[^\p{L}\p{N}\s'-]/gu, ' ').trim()
    const base = PRESETS[preset]?.search
    const srsearch = base ? `${base} ${term} -trailer -teaser -excerpt`.replace(/\s+/g, ' ') : `filetype:video ${term || 'film'} -trailer -teaser -excerpt`
    const params = new URLSearchParams({
      action: 'query', format: 'json', generator: 'search', gsrnamespace: '6', gsrsearch: srsearch,
      gsrlimit: String(Math.min(rows, 50)), gsroffset: String((page - 1) * rows), prop: 'videoinfo', viprop: VI,
      viextmetadatafilter: META, viurlwidth: '640',
    })
    // `deepcat:` relies on a category-graph service that sometimes answers with a warning and no results.
    // Treat an empty page of a preset as suspect: retry once uncached; on page 1 report an error rather
    // than a silent "0 results" (which would make a bulk scan look complete when it never ran).
    let data = await fetchJson(`${API}?${params}`, { ttl: 30 * 60_000 })
    const suspect = (d) => base && !d.query?.pages && /deepcat/.test(base)
    if (suspect(data)) {
      await new Promise((r) => setTimeout(r, 5000))
      data = await fetchJson(`${API}?${params}&_retry=1`, { ttl: 0 })
      if (suspect(data) && page === 1) throw Object.assign(new Error(`Wikimedia Commons returned no results for this preset${data.warnings ? ` (${JSON.stringify(data.warnings).slice(0, 160)})` : ''} — try again later.`), { status: 503 })
    }
    const pages = Object.values(data.query?.pages || {}).sort((a, b) => a.index - b.index)
    const results = pages.map(toCandidate).filter(Boolean)
      .map((c) => ({ ...c, isExtract: c.isExtract || looksLikeExtract(c.title, c.durationSec, minMinutes) }))
    return { total: data.query?.searchinfo?.totalhits ?? results.length, results, hasMore: Boolean(data.continue) }
  },

  async get(fileTitle) {
    if (!/^File:[^#<>[\]|{}]{1,240}$/.test(fileTitle)) throw Object.assign(new Error('Invalid Commons file title'), { status: 400 })
    const params = new URLSearchParams({ action: 'query', format: 'json', titles: fileTitle, prop: 'videoinfo', viprop: VI, viextmetadatafilter: META, viurlwidth: '640' })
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
