// Server-side TMDB client. The credential stays on the server; the browser calls /api/tmdb/*.
import { config, tmdbConfigured } from './config.js'
import { fetchJson, UpstreamError } from './http.js'

const BASE = 'https://api.themoviedb.org/3'
export const IMG = 'https://image.tmdb.org/t/p/'

// Only these read-only endpoints may be proxied.
const ALLOWED = /^\/(trending\/(all|movie|tv|person)\/(day|week)|discover\/(movie|tv)|search\/(multi|movie|tv|person)|movie\/(\d+|popular|top_rated|upcoming|now_playing)(\/(images|videos|credits|recommendations|similar|release_dates|watch\/providers|external_ids))?|tv\/(\d+|popular|top_rated|on_the_air|airing_today)(\/(images|videos|credits|aggregate_credits|recommendations|similar|content_ratings|watch\/providers|external_ids))?|tv\/\d+\/season\/\d+|collection\/\d+|person\/\d+|genre\/(movie|tv)\/list|watch\/providers\/(movie|tv)|configuration)$/

const PARAM_RE = /^[a-z_.]{1,40}$/

export async function tmdb(path, params = {}, ttl = 15 * 60_000) {
  if (!tmdbConfigured()) throw new UpstreamError('TMDB is not configured on the server', 503)
  if (!ALLOWED.test(path)) throw new UpstreamError('TMDB endpoint not allowed', 400)
  const url = new URL(BASE + path)
  const all = { language: 'en-US', ...params }
  for (const [k, v] of Object.entries(all)) {
    if (k === 'api_key' || !PARAM_RE.test(k) || v == null || v === '') continue
    url.searchParams.set(k, String(v).slice(0, 200))
  }
  if (!config.tmdbToken && config.tmdbKey) url.searchParams.set('api_key', config.tmdbKey)
  return fetchJson(url.toString(), { ttl, headers: config.tmdbToken ? { Authorization: `Bearer ${config.tmdbToken}` } : {} })
}

const img = (p, size) => (p ? `${IMG}${size}${p}` : null)

function cert(d, type) {
  const r = config.region
  if (type === 'movie') {
    const all = d.release_dates?.results || []
    const pick = all.find((x) => x.iso_3166_1 === r) || all.find((x) => x.iso_3166_1 === 'US')
    return pick?.release_dates?.find((x) => x.certification)?.certification || null
  }
  const all = d.content_ratings?.results || []
  return (all.find((x) => x.iso_3166_1 === r) || all.find((x) => x.iso_3166_1 === 'US'))?.rating || null
}

/** Full metadata used to fill a library title when it is matched to TMDB. */
export async function tmdbMetadata(type, id) {
  const append = type === 'movie' ? 'credits,release_dates,images' : 'aggregate_credits,content_ratings,images'
  const d = await tmdb(`/${type}/${Number(id)}`, { append_to_response: append, include_image_language: 'en,null' })
  const logo = (d.images?.logos || []).find((l) => l.iso_639_1 === 'en') || d.images?.logos?.[0]
  const credits = d.aggregate_credits || d.credits || {}
  return {
    tmdb_id: d.id,
    tmdb_type: type,
    title: d.title || d.name,
    description: d.overview || '',
    poster: img(d.poster_path, 'w500'),
    backdrop: img(d.backdrop_path, 'original'),
    logo: logo ? img(logo.file_path, 'w500') : null,
    year: Number((d.release_date || d.first_air_date || '').slice(0, 4)) || null,
    genres: (d.genres || []).map((g) => g.name),
    runtime_min: d.runtime || d.episode_run_time?.[0] || null,
    rating: d.vote_average || null,
    vote_count: d.vote_count || null,
    certification: cert(d, type),
    cast: (credits.cast || []).slice(0, 12).map((c) => ({ name: c.name, character: c.character || c.roles?.[0]?.character || '', photo: img(c.profile_path, 'w185'), tmdbId: c.id })),
    director: (d.credits?.crew || []).find((c) => c.job === 'Director')?.name || (d.created_by || []).map((c) => c.name).join(', ') || null,
    seasons: (d.seasons || []).filter((s) => s.season_number > 0).map((s) => ({ number: s.season_number, name: s.name, episodes: s.episode_count })),
  }
}

/** Suggest TMDB matches for a discovered film (title + year, tolerant of noisy upload titles). */
export async function suggestMatches(title, year, type = 'movie') {
  if (!tmdbConfigured()) return []
  const clean = String(title)
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/\b(19|20)\d{2}\b/g, ' ')
    .replace(/\b(1080p|720p|480p|hd|dvd|full movie|restored|remastered|colorized|ipod|raw|ws|blender foundation)\b/gi, ' ')
    .replace(/[._]+/g, ' ').replace(/\s{2,}/g, ' ').trim()
  if (!clean) return []
  const run = (params) => tmdb(`/search/${type}`, { query: clean, include_adult: 'false', ...params }).then((r) => r.results || [])
  let results = year ? await run(type === 'movie' ? { year } : { first_air_date_year: year }) : []
  if (!results.length) results = await run({})
  return results.slice(0, 6).map((r) => ({
    tmdbId: r.id,
    type,
    title: r.title || r.name,
    year: Number((r.release_date || r.first_air_date || '').slice(0, 4)) || null,
    poster: img(r.poster_path, 'w185'),
    overview: (r.overview || '').slice(0, 220),
    score: (year && String(r.release_date || r.first_air_date || '').startsWith(String(year)) ? 2 : 0) + ((r.title || r.name || '').toLowerCase() === clean.toLowerCase() ? 2 : 0),
  })).sort((a, b) => b.score - a.score)
}

export async function tmdbSeason(tvId, season) {
  const s = await tmdb(`/tv/${Number(tvId)}/season/${Number(season)}`)
  return (s.episodes || []).map((e) => ({
    season: e.season_number, episode: e.episode_number, name: e.name, description: e.overview || '',
    runtime_min: e.runtime || null, still: img(e.still_path, 'w300'), tmdb_episode_id: e.id,
  }))
}
