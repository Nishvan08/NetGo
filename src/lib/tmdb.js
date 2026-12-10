// TMDB (The Movie Database) client — metadata only, never a source of video.
// All requests go through the NetGo server (/api/tmdb/*), which holds the credential, so no
// API key or token is ever shipped to the browser. Configure TMDB_READ_TOKEN in the server .env.
import { GENRES } from './genres'

export let REGION = 'US'
export let hasTmdbCredentials = false
/** Called once the server status is known (see main.jsx). */
export function configureTmdb(status) {
  hasTmdbCredentials = Boolean(status.online && status.tmdb)
  REGION = status.region || 'US'
}

export const IMG = 'https://image.tmdb.org/t/p/'
const cache = new Map()

export class TmdbError extends Error {}

export async function tmdb(path, params = {}) {
  const qs = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => v != null && v !== '' && qs.set(k, v))
  const cacheKey = `/api/tmdb${path}${qs.size ? `?${qs}` : ''}`
  if (cache.has(cacheKey)) return cache.get(cacheKey)

  const req = fetch(cacheKey, { headers: { accept: 'application/json' } }).then(async (res) => {
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      throw new TmdbError(body.error || `TMDB request failed (${res.status})`)
    }
    return res.json()
  })
  cache.set(cacheKey, req)
  req.catch(() => cache.delete(cacheKey))
  return req
}

const img = (p, size) => (p ? `${IMG}${size}${p}` : null)

const CERT_RANK = { G: 0, 'TV-Y': 0, 'TV-G': 0, 'TV-Y7': 7, PG: 7, 'TV-PG': 7, 'PG-13': 13, 'TV-14': 14, R: 17, 'TV-MA': 18, 'NC-17': 18 }
export const certRank = (c) => CERT_RANK[c] ?? null

/** Convert any TMDB movie/tv list result into NetGo's item shape. */
export function normalize(r, forcedType) {
  const mediaType = forcedType || r.media_type || (r.title ? 'movie' : 'tv')
  const genreIds = r.genre_ids || (r.genres || []).map((g) => g.id)
  const genres = genreIds.map((id) => GENRES[id]).filter(Boolean)
  const isAnime = genreIds.includes(16) && r.original_language === 'ja'
  const releaseDate = r.release_date || r.first_air_date || ''
  return {
    id: `${mediaType}-${r.id}`,
    tmdbId: r.id,
    source: 'tmdb',
    mediaType,
    isAnime,
    title: r.title || r.name || r.original_title || 'Untitled',
    overview: r.overview || '',
    genres: isAnime ? [...genres, 'Anime'] : genres,
    year: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
    releaseDate,
    rating: r.vote_average || 0,
    voteCount: r.vote_count || 0,
    popularity: r.popularity || 0,
    poster: img(r.poster_path, 'w500'),
    backdrop: img(r.backdrop_path, 'w1280'),
    originalLanguage: r.original_language,
    comingSoon: releaseDate ? new Date(releaseDate) > new Date() : false,
    recentlyAdded: releaseDate ? Date.now() - new Date(releaseDate) < 1000 * 60 * 60 * 24 * 60 : false,
  }
}

export const list = async (path, params, type) =>
  (await tmdb(path, params)).results
    .filter((r) => r.media_type !== 'person' && (r.backdrop_path || r.poster_path))
    .map((r) => normalize(r, type))

function pickCertification(d, mediaType) {
  if (mediaType === 'movie') {
    const all = d.release_dates?.results || []
    const region = all.find((r) => r.iso_3166_1 === REGION) || all.find((r) => r.iso_3166_1 === 'US')
    return region?.release_dates?.find((x) => x.certification)?.certification || ''
  }
  const all = d.content_ratings?.results || []
  return (all.find((r) => r.iso_3166_1 === REGION) || all.find((r) => r.iso_3166_1 === 'US'))?.rating || ''
}

export async function details(item) {
  const type = item.mediaType
  const append = type === 'movie'
    ? 'credits,videos,recommendations,similar,release_dates,images,watch/providers'
    : 'aggregate_credits,credits,videos,recommendations,similar,content_ratings,images,watch/providers'
  const d = await tmdb(`/${type}/${item.tmdbId}`, { append_to_response: append, include_image_language: 'en,null' })
  const base = normalize(d, type)
  const credits = d.aggregate_credits || d.credits || {}
  const logo = (d.images?.logos || []).find((l) => l.iso_639_1 === 'en') || d.images?.logos?.[0]
  const crew = d.credits?.crew || []
  const recs = [...(d.recommendations?.results || []), ...(d.similar?.results || [])]
    .filter((r, i, a) => r.backdrop_path && a.findIndex((x) => x.id === r.id) === i)
    .slice(0, 18)
    .map((r) => normalize(r, type))

  let collection = null
  if (d.belongs_to_collection) {
    try {
      const c = await tmdb(`/collection/${d.belongs_to_collection.id}`)
      collection = {
        id: c.id, name: c.name, overview: c.overview,
        backdrop: img(c.backdrop_path, 'w1280'),
        parts: c.parts.filter((p) => p.backdrop_path || p.poster_path).map((p) => normalize(p, 'movie'))
          .sort((a, b) => (a.releaseDate || '9').localeCompare(b.releaseDate || '9')),
      }
    } catch { /* collection is optional */ }
  }

  return {
    ...item,
    ...base,
    genres: (d.genres || []).map((g) => g.name).concat(base.isAnime ? ['Anime'] : []),
    logo: logo ? img(logo.file_path, 'w500') : null,
    backdrop: img(d.backdrop_path, 'original') || base.backdrop,
    runtime: d.runtime || d.episode_run_time?.[0] || null,
    seasons: d.number_of_seasons,
    seasonList: (d.seasons || []).filter((s) => s.season_number > 0 && s.episode_count > 0)
      .map((s) => ({ number: s.season_number, name: s.name, episodes: s.episode_count })),
    certification: pickCertification(d, type),
    tagline: d.tagline,
    status: d.status,
    cast: (credits.cast || []).slice(0, 15).map((c) => ({
      id: `person-${c.id}`, tmdbId: c.id, name: c.name,
      character: c.character || c.roles?.[0]?.character || '',
      photo: img(c.profile_path, 'w185'),
    })),
    director: crew.find((c) => c.job === 'Director')?.name || d.created_by?.map((c) => c.name).join(', ') || '',
    writers: crew.filter((c) => ['Screenplay', 'Writer', 'Story'].includes(c.job)).map((c) => c.name).slice(0, 3),
    videos: (d.videos?.results || [])
      .filter((v) => v.site === 'YouTube')
      .sort((a, b) => (b.type === 'Trailer') - (a.type === 'Trailer') || b.official - a.official)
      .slice(0, 9)
      .map((v) => ({ id: v.id, key: v.key, name: v.name, type: v.type, thumb: `https://i.ytimg.com/vi/${v.key}/hqdefault.jpg` })),
    similar: recs,
    collection,
    watchProviders: providersFor(d['watch/providers']),
    detailed: true,
  }
}

/** Where else the title is legally available in the configured region (TMDB data from JustWatch). */
function providersFor(wp) {
  const r = wp?.results?.[REGION]
  if (!r) return null
  const map = (arr = []) => arr.slice(0, 8).map((p) => ({ id: p.provider_id, name: p.provider_name, logo: img(p.logo_path, 'w92') }))
  const out = { region: REGION, link: r.link, stream: map(r.flatrate), free: map([...(r.free || []), ...(r.ads || [])]), rent: map(r.rent), buy: map(r.buy) }
  return out.stream.length || out.free.length || out.rent.length || out.buy.length ? out : null
}

export async function season(item, n) {
  const s = await tmdb(`/tv/${item.tmdbId}/season/${n}`)
  return s.episodes.map((e) => ({
    id: `${item.id}-s${n}e${e.episode_number}`,
    season: n,
    episode: e.episode_number,
    name: e.name,
    overview: e.overview,
    runtime: e.runtime,
    still: img(e.still_path, 'w300') || item.backdrop,
    airDate: e.air_date,
  }))
}

export async function logoFor(item) {
  try {
    const d = await tmdb(`/${item.mediaType}/${item.tmdbId}/images`, { include_image_language: 'en,null', language: '' })
    const logo = (d.logos || []).find((l) => l.iso_639_1 === 'en') || d.logos?.[0]
    return logo ? img(logo.file_path, 'w500') : null
  } catch {
    return null
  }
}

export async function person(id) {
  const p = await tmdb(`/person/${id}`, { append_to_response: 'combined_credits' })
  return {
    id: `person-${p.id}`, name: p.name, bio: p.biography, photo: img(p.profile_path, 'w300'),
    knownFor: (p.combined_credits?.cast || [])
      .filter((c) => c.backdrop_path && (c.media_type === 'movie' || c.media_type === 'tv'))
      .sort((a, b) => b.popularity - a.popularity)
      .filter((c, i, a) => a.findIndex((x) => x.id === c.id) === i)
      .slice(0, 30)
      .map((c) => normalize(c)),
  }
}
