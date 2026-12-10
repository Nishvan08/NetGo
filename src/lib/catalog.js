// Unified content service. Pages only talk to this module; it routes to TMDB when credentials
// exist and to the built-in demo catalog otherwise (or if TMDB fails at runtime).
import * as T from './tmdb'
import { DEMO_ITEMS, demoEpisodes, demoPeople } from './demoCatalog'
import { matchGenres, GENRES } from './genres'
import { libraryItems, libraryEntry, markPlayable, getLibraryTitle } from './api'

let tmdbBroken = false
export const usingTmdb = () => T.hasTmdbCredentials && !tmdbBroken
export const sourceLabel = () => (usingTmdb() ? 'TMDB' : 'Demo catalog')

async function withFallback(tmdbFn, demoFn) {
  if (!usingTmdb()) return demoFn()
  try {
    return await tmdbFn()
  } catch (err) {
    console.error('[netgo] TMDB failed, switching to demo catalog:', err)
    tmdbBroken = true
    window.dispatchEvent(new CustomEvent('netgo:tmdb-error', { detail: err.message }))
    return demoFn()
  }
}

// ── maturity filtering ──────────────────────────────────────────────────────
const DEMO_RANK = { U: 0, 'U/A 7+': 7, 'U/A 13+': 13, 'U/A 16+': 16, A: 18 }
export const maturityLimit = (profile) => (profile?.kids ? 7 : profile?.maturity ?? 18)

function allowed(item, profile) {
  const limit = maturityLimit(profile)
  if (profile?.kids && item.source === 'demo') {
    const kidsy = item.tags?.includes('kids') || item.genres.some((g) => ['Family', 'Animation', 'Kids'].includes(g))
    if (!kidsy) return false
  }
  const rank = item.source === 'demo' ? DEMO_RANK[item.certification] : T.certRank(item.certification)
  return rank == null || rank <= limit
}
const filt = (items, profile) => items.filter((i) => allowed(i, profile))

// ── demo helpers ────────────────────────────────────────────────────────────
const demo = {
  tag: (t) => DEMO_ITEMS.filter((i) => i.tags.includes(t)),
  type: (type) => DEMO_ITEMS.filter((i) => (type === 'anime' ? i.isAnime : i.mediaType === type && !i.isAnime)),
  top: (type) => [...DEMO_ITEMS].filter((i) => !i.comingSoon && (type ? i.mediaType === type : true)).sort((a, b) => b.popularity - a.popularity),
  rated: () => [...DEMO_ITEMS].filter((i) => !i.comingSoon).sort((a, b) => b.rating - a.rating),
  shuffle: (arr, seed = 7) => [...arr].sort((a, b) => ((a.title.length * seed) % 11) - ((b.title.length * seed) % 11)),
}

const row = (id, title, items, kind = 'standard') => ({ id, title, items: markPlayable(items.filter((it, i, a) => a.findIndex((x) => x.id === it.id) === i)), kind })

// ── NetGo library (rights-cleared titles that can actually be streamed) ────
const libFilter = { movies: (i) => i.mediaType === 'movie', shows: (i) => i.mediaType === 'tv', anime: (i) => i.isAnime || i.genres.includes('Animation') }
// A large library is split into genre rows so no single row holds hundreds of titles.
const has = (...g) => (i) => g.some((x) => i.genres?.includes(x))
const LIB_GROUPS = [
  ['netgo-noir', 'Crime, Noir & Mystery', has('Crime', 'Mystery', 'Thriller')],
  ['netgo-western', 'Westerns', has('Western')],
  ['netgo-comedy', 'Comedies', has('Comedy')],
  ['netgo-horror', 'Horror & Sci-Fi', has('Horror', 'Science Fiction')],
  ['netgo-drama', 'Dramas & Romance', has('Drama', 'Romance')],
  ['netgo-silent', 'Silent Era', (i) => i.year && i.year < 1930],
  ['netgo-adventure', 'Action & Adventure', has('Action', 'Adventure', 'War')],
  ['netgo-docs', 'Documentaries', has('Documentary')],
  ['netgo-animation', 'Animation', has('Animation')],
]
const ROW_CAP = 40
const byQuality = (a, b) => (b.rating || 0) * Math.log10((b.voteCount || 0) + 10) - (a.rating || 0) * Math.log10((a.voteCount || 0) + 10)

function libraryRows(page, profile) {
  const all = filt(libraryItems(), profile)
  const pick = libFilter[page] ? all.filter(libFilter[page]) : all
  if (!pick.length) return []
  const ranked = [...pick].sort(byQuality)
  const rows = [row('netgo-library', page === 'home' || !libFilter[page] ? 'Watch Free on NetGo' : `Free ${page === 'shows' ? 'Shows' : page === 'anime' ? 'Animation' : 'Movies'} on NetGo`, ranked.slice(0, ROW_CAP))]
  const recent = [...pick].sort((a, b) => String(b.addedAt).localeCompare(String(a.addedAt))).slice(0, 12)
  if (page === 'home' && pick.length > 6) rows.push(row('netgo-new', 'Recently Added to NetGo', recent))
  if ((page === 'home' || page === 'movies') && pick.length > 24) {
    for (const [id, title, test] of LIB_GROUPS) {
      const items = ranked.filter(test)
      if (items.length >= 6) rows.push(row(id, `Free ${title}`, items.slice(0, ROW_CAP)))
    }
  }
  return rows
}


// ── rows per page ───────────────────────────────────────────────────────────
function demoRows(page, profile) {
  const P = (x) => filt(x, profile)
  const movies = demo.type('movie')
  const shows = demo.type('tv')
  const anime = demo.type('anime')
  if (page === 'movies') return [
    row('top-movies', 'Top 10 Movies Today', P(demo.top('movie')).slice(0, 10), 'top10'),
    row('trending-movies', 'Trending Movies', P(movies.filter((m) => m.tags.includes('trending')))),
    row('hollywood', 'Hollywood Movies', P(demo.tag('hollywood'))),
    row('indian', 'Bollywood & Indian Cinema', P(demo.tag('indian'))),
    row('south', 'South Indian Cinema', P(demo.tag('southindian'))),
    row('animated', 'Animated Movies', P(movies.filter((m) => m.genres.includes('Animation')))),
    row('collection', 'Stormbreakers Collection', P(demo.tag('collection'))),
    row('acclaimed', 'Critically Acclaimed', P(demo.rated().filter((i) => i.mediaType === 'movie'))),
    row('soon-movies', 'Coming Soon', P(movies.filter((m) => m.comingSoon)), 'poster'),
  ]
  if (page === 'shows') return [
    row('top-shows', 'Top 10 Shows Today', P(demo.top('tv')).slice(0, 10), 'top10'),
    row('trending-tv', 'Trending TV Shows', P(shows.filter((s) => s.tags.includes('trending')))),
    row('korean', 'Korean TV Shows', P(demo.tag('korean'))),
    row('us', 'US TV Shows', P(demo.tag('us'))),
    row('chinese', 'Chinese TV Shows', P(demo.tag('chinese'))),
    row('wrestling', 'Wrestling', P(demo.tag('wrestling'))),
    row('kids-tv', 'Kids & Family TV', P(shows.filter((s) => s.tags.includes('kids')))),
  ]
  if (page === 'anime') return [
    row('top-anime', 'Top 10 Anime', P(anime).sort((a, b) => b.popularity - a.popularity), 'top10'),
    row('anime-trending', 'Trending Anime', P(anime.filter((a) => a.tags.includes('trending')))),
    row('anime-action', 'Action Anime', P(anime.filter((a) => a.genres.some((g) => g.includes('Action'))))),
    row('anime-comedy', 'Feel-Good Anime', P(anime.filter((a) => a.genres.includes('Comedy')))),
    row('anime-all', 'All Anime', P(anime), 'poster'),
  ]
  // home
  return [
    row('top-movies', 'Trending Movies', P(demo.top('movie')).slice(0, 10), 'top10'),
    row('hollywood', 'Hollywood Movies', P(demo.tag('hollywood'))),
    row('everyone', "Everyone's Watching", P(demo.shuffle(demo.tag('popular')))),
    row('top-shows', 'Trending TV Shows', P(demo.top('tv')).slice(0, 10), 'top10'),
    row('coming-soon', 'Coming Soon', P(DEMO_ITEMS.filter((i) => i.comingSoon)), 'poster'),
    row('south', 'South Indian Cinema', P(demo.tag('southindian').concat(demo.tag('indian')))),
    row('korean', 'Korean TV Shows', P(demo.tag('korean'))),
    row('anime', 'Anime', P(anime)),
    row('us', 'US TV Shows', P(demo.tag('us'))),
    row('collection', 'Stormbreakers Collection', P(demo.tag('collection'))),
    row('wrestling', 'Wrestling', P(demo.tag('wrestling'))),
    row('animated', 'Animated Movies', P(DEMO_ITEMS.filter((i) => i.genres.includes('Animation') && i.mediaType === 'movie'))),
  ]
}

async function tmdbRows(page, profile) {
  const L = T.list
  const today = new Date().toISOString().slice(0, 10)
  const kids = profile?.kids
  const defs = kids
    ? {
        home: [
          ['kids-top', 'Top 10 for Kids', () => L('/discover/movie', { with_genres: '10751', sort_by: 'popularity.desc', certification_country: 'US', 'certification.lte': 'PG' }, 'movie'), 'top10'],
          ['kids-tv', 'Kids TV', () => L('/discover/tv', { with_genres: '10762', sort_by: 'popularity.desc' }, 'tv')],
          ['kids-animated', 'Animated Adventures', () => L('/discover/movie', { with_genres: '16,10751', sort_by: 'popularity.desc' }, 'movie')],
          ['kids-family', 'Family Movie Night', () => L('/discover/movie', { with_genres: '10751', sort_by: 'vote_average.desc', 'vote_count.gte': 500 }, 'movie')],
          ['kids-anime', 'Cartoons & Anime', () => L('/discover/tv', { with_genres: '16,10762', sort_by: 'popularity.desc' }, 'tv')],
        ],
      }
    : {
        home: [
          ['top-movies', 'Trending Movies', () => L('/trending/movie/day', {}, 'movie'), 'top10'],
          ['hollywood', 'Hollywood Movies', () => L('/discover/movie', { with_original_language: 'en', sort_by: 'popularity.desc', 'primary_release_date.lte': today }, 'movie')],
          ['everyone', "Everyone's Watching", () => L('/trending/all/week')],
          ['top-shows', 'Trending TV Shows', () => L('/trending/tv/day', {}, 'tv'), 'top10'],
          ['coming-soon', 'Coming Soon', () => L('/movie/upcoming', { region: T.REGION }, 'movie').then((x) => x.filter((i) => i.comingSoon)), 'poster'],
          ['indian', 'Bollywood Movies', () => L('/discover/movie', { with_original_language: 'hi', sort_by: 'popularity.desc', 'primary_release_date.lte': today }, 'movie')],
          ['south', 'South Indian Cinema', () => L('/discover/movie', { with_original_language: 'te|ta|ml|kn', sort_by: 'popularity.desc', 'primary_release_date.lte': today }, 'movie')],
          ['korean', 'Korean TV Shows', () => L('/discover/tv', { with_original_language: 'ko', sort_by: 'popularity.desc' }, 'tv')],
          ['anime', 'Anime', () => L('/discover/tv', { with_genres: '16', with_original_language: 'ja', sort_by: 'popularity.desc' }, 'tv')],
          ['us', 'US TV Shows', () => L('/discover/tv', { with_origin_country: 'US', sort_by: 'popularity.desc' }, 'tv')],
          ['marvel', 'Marvel Collection', () => L('/discover/movie', { with_companies: '420', sort_by: 'popularity.desc' }, 'movie')],
          ['animated', 'Animated Movies', () => L('/discover/movie', { with_genres: '16', sort_by: 'popularity.desc' }, 'movie')],
        ],
        movies: [
          ['top-movies', 'Top 10 Movies Today', () => L('/trending/movie/day', {}, 'movie'), 'top10'],
          ['now', 'Now Playing', () => L('/movie/now_playing', { region: T.REGION }, 'movie')],
          ['popular-movies', 'Popular Movies', () => L('/movie/popular', {}, 'movie')],
          ['action', 'Action Movies', () => L('/discover/movie', { with_genres: '28', sort_by: 'popularity.desc' }, 'movie')],
          ['comedy', 'Comedies', () => L('/discover/movie', { with_genres: '35', sort_by: 'popularity.desc' }, 'movie')],
          ['horror', 'Horror Movies', () => L('/discover/movie', { with_genres: '27', sort_by: 'popularity.desc' }, 'movie')],
          ['scifi', 'Sci-Fi Movies', () => L('/discover/movie', { with_genres: '878', sort_by: 'popularity.desc' }, 'movie')],
          ['acclaimed', 'Critically Acclaimed', () => L('/movie/top_rated', {}, 'movie')],
          ['soon-movies', 'Coming Soon', () => L('/movie/upcoming', { region: T.REGION }, 'movie').then((x) => x.filter((i) => i.comingSoon)), 'poster'],
        ],
        shows: [
          ['top-shows', 'Top 10 Shows Today', () => L('/trending/tv/day', {}, 'tv'), 'top10'],
          ['popular-tv', 'Popular TV Shows', () => L('/tv/popular', {}, 'tv')],
          ['korean', 'Korean TV Shows', () => L('/discover/tv', { with_original_language: 'ko', sort_by: 'popularity.desc' }, 'tv')],
          ['indian-tv', 'Indian TV Shows', () => L('/discover/tv', { with_original_language: 'hi', sort_by: 'popularity.desc' }, 'tv')],
          ['chinese', 'Chinese TV Shows', () => L('/discover/tv', { with_original_language: 'zh', sort_by: 'popularity.desc' }, 'tv')],
          ['crime-tv', 'Crime TV', () => L('/discover/tv', { with_genres: '80', sort_by: 'popularity.desc' }, 'tv')],
          ['acclaimed-tv', 'Critically Acclaimed TV', () => L('/tv/top_rated', {}, 'tv')],
        ],
        anime: [
          ['top-anime', 'Top 10 Anime', () => L('/discover/tv', { with_genres: '16', with_original_language: 'ja', sort_by: 'popularity.desc' }, 'tv'), 'top10'],
          ['anime-airing', 'Currently Airing', () => L('/discover/tv', { with_genres: '16', with_original_language: 'ja', sort_by: 'popularity.desc', 'air_date.gte': today }, 'tv')],
          ['anime-action', 'Action Anime', () => L('/discover/tv', { with_genres: '16,10759', with_original_language: 'ja', sort_by: 'popularity.desc' }, 'tv')],
          ['anime-movies', 'Anime Movies', () => L('/discover/movie', { with_genres: '16', with_original_language: 'ja', sort_by: 'popularity.desc' }, 'movie')],
          ['anime-classic', 'Highest Rated Anime', () => L('/discover/tv', { with_genres: '16', with_original_language: 'ja', sort_by: 'vote_average.desc', 'vote_count.gte': 300 }, 'tv')],
        ],
      }
  const list = defs[page] || defs.home
  const settled = await Promise.allSettled(list.map(([, , fn]) => fn()))
  if (settled.every((s) => s.status === 'rejected')) throw settled[0].reason
  return list.map(([id, title, , kind], i) =>
    row(id, title, settled[i].status === 'fulfilled' ? filt(settled[i].value, profile).slice(0, kind === 'top10' ? 10 : 20) : [], kind || 'standard'))
}

export async function getRows(page, profile) {
  const rows = await withFallback(() => tmdbRows(page, profile), () => demoRows(page, profile))
  return [...libraryRows(page, profile), ...rows].filter((r) => r.items.length)
}

export async function getHero(page, profile) {
  // Feature something viewers can actually press Play on, when the library has it.
  const lib = filt(libraryItems(), profile).filter((i) => i.backdrop && (libFilter[page] ? libFilter[page](i) : true))
  if (lib.length) {
    const pick = lib[new Date().getDate() % lib.length]
    return getDetails(pick).catch(() => pick)
  }
  return withFallback(async () => {
    const path = profile?.kids ? '/discover/movie' : { movies: '/trending/movie/day', shows: '/trending/tv/day' }[page] || '/trending/all/day'
    const params = profile?.kids ? { with_genres: '10751,16', sort_by: 'popularity.desc' } : page === 'anime' ? { with_genres: '16', with_original_language: 'ja', sort_by: 'popularity.desc' } : {}
    const items = await T.list(page === 'anime' && !profile?.kids ? '/discover/tv' : path, params, page === 'anime' ? 'tv' : profile?.kids ? 'movie' : undefined)
    const pick = items.find((i) => i.backdrop && i.overview) || items[0]
    return getDetails(pick)
  }, () => {
    const pool = filt(DEMO_ITEMS.filter((i) => !i.comingSoon), profile)
    const byPage = { movies: (i) => i.mediaType === 'movie' && !i.isAnime, shows: (i) => i.mediaType === 'tv' && !i.isAnime, anime: (i) => i.isAnime }
    const candidates = pool.filter(byPage[page] || ((i) => i.tags.includes('hero') || profile?.kids))
    return candidates[new Date().getDate() % candidates.length] || pool[0]
  })
}

export async function getDetails(item) {
  if (!item || item.detailed) return item
  if (item.source === 'library' || (item.source === 'tmdb' && !T.hasTmdbCredentials && libraryEntry(item.id))) {
    const d = await getLibraryTitle(item.id)
    return { ...d, detailed: true, similar: markPlayable(libraryItems().filter((i) => i.id !== d.id && i.genres.some((g) => d.genres.includes(g)))).slice(0, 12), videos: [], collection: null }
  }
  if (item.source === 'tmdb' && libraryEntry(item.id)) {
    const [d, lib] = await Promise.all([T.details(item), getLibraryTitle(item.id).catch(() => null)])
    return {
      ...d, playable: !!lib?.playable, free: true, license: lib?.license, libraryId: lib?.libraryId, playableEpisodes: lib?.playableEpisodes || [],
      libraryEpisodes: lib?.libraryEpisodes, similar: markPlayable(d.similar || []),
      // keep only TMDB seasons NetGo has episodes for
      seasonList: lib?.seasonList?.length ? lib.seasonList.map((s) => ({ ...s, ...(d.seasonList || []).find((x) => x.number === s.number), episodes: s.episodes })) : d.seasonList,
    }
  }
  if (item.source === 'demo') {
    const full = DEMO_ITEMS.find((i) => i.id === item.id) || item
    const similar = filt(DEMO_ITEMS.filter((i) => i.id !== full.id && i.genres.some((g) => full.genres.includes(g))), null).slice(0, 12)
    const collection = full.collection
      ? { ...full.collection, parts: DEMO_ITEMS.filter((i) => i.tags.includes('collection')).sort((a, b) => a.year - b.year) }
      : null
    return {
      ...full,
      detailed: true,
      similar,
      collection,
      seasonList: full.mediaType === 'tv' ? Array.from({ length: full.seasons }, (_, i) => ({ number: i + 1, name: `Season ${i + 1}` })) : [],
      videos: [
        { id: 'tr1', name: 'Official Trailer', type: 'Trailer', demo: true, thumb: full.backdrop },
        { id: 'tr2', name: 'Teaser', type: 'Teaser', demo: true, thumb: full.poster.replace('/400/600', '/400/225') },
        { id: 'tr3', name: 'Behind the Scenes', type: 'Featurette', demo: true, thumb: full.backdrop.replace('-b/', '-bts/') },
      ],
    }
  }
  const d = await T.details(item)
  return { ...d, similar: markPlayable(d.similar || []), collection: d.collection && { ...d.collection, parts: markPlayable(d.collection.parts) } }
}

export async function getSeason(item, n) {
  if (item.libraryEpisodes) {
    const lib = item.libraryEpisodes.filter((e) => e.season === Number(n))
    if (item.source !== 'tmdb' || !T.hasTmdbCredentials) return lib
    const tm = await T.season(item, n).catch(() => [])
    // TMDB supplies names/stills; the library decides what is playable.
    return lib.map((e) => {
      const m = tm.find((t) => t.episode === e.episode)
      return m ? { ...m, playable: e.playable } : e
    })
  }
  return item.source === 'demo' ? demoEpisodes(item, n) : T.season(item, n)
}

/** Resolve an item from a route id like "movie-603", "tv-1399" or "demo-neon-meridian". */
export async function getItemById(id) {
  if (id.startsWith('demo-')) {
    const it = DEMO_ITEMS.find((i) => i.id === id)
    return it ? getDetails(it) : null
  }
  if (id.startsWith('lib-')) return getDetails({ id, source: 'library' })
  const [type, tmdbId] = id.split('-')
  if (!['movie', 'tv'].includes(type)) return null
  if (!T.hasTmdbCredentials) return libraryEntry(id) ? getDetails(libraryEntry(id)) : null
  if (libraryEntry(id)) return getDetails({ ...libraryEntry(id), source: 'tmdb', detailed: false })
  return T.details({ id, mediaType: type, tmdbId: Number(tmdbId), source: 'tmdb' })
}

export async function search(query, profile) {
  const q = query.trim()
  if (!q) return { items: [], people: [], genres: [] }
  const genres = matchGenres(q)
  const lq0 = q.toLowerCase()
  const libHits = filt(libraryItems(), profile).filter((i) => i.title.toLowerCase().includes(lq0) || i.genres.some((g) => g.toLowerCase().includes(lq0)) || i.cast?.some((c) => c.name.toLowerCase().includes(lq0)))
  const withLib = (r) => ({ ...r, items: markPlayable([...libHits, ...r.items.filter((i) => !libHits.some((l) => l.id === i.id))]) })
  return withFallback(async () => {
    const [multi, page2] = await Promise.all([
      T.tmdb('/search/multi', { query: q, include_adult: false }),
      T.tmdb('/search/multi', { query: q, include_adult: false, page: 2 }).catch(() => ({ results: [] })),
    ])
    const results = [...multi.results, ...page2.results]
    const people = results.filter((r) => r.media_type === 'person').slice(0, 8).map((p) => ({
      id: `person-${p.id}`, tmdbId: p.id, name: p.name, photo: p.profile_path ? `${T.IMG}w185${p.profile_path}` : null,
      knownFor: (p.known_for || []).filter((k) => k.backdrop_path).map((k) => T.normalize(k)),
    }))
    let items = results.filter((r) => r.media_type !== 'person' && (r.backdrop_path || r.poster_path)).map((r) => T.normalize(r))
    people.forEach((p) => p.knownFor.forEach((k) => !items.some((i) => i.id === k.id) && items.push(k)))
    if (genres.length && items.length < 12) {
      const g = genres[0]
      const byGenre = await T.list('/discover/movie', { with_genres: g.id, sort_by: 'popularity.desc' }, 'movie').catch(() => [])
      items = items.concat(byGenre.filter((b) => !items.some((i) => i.id === b.id)))
    }
    return withLib({ items: filt(items, profile), people, genres })
  }, () => {
    const lq = q.toLowerCase()
    const people = demoPeople().filter((p) => p.name.toLowerCase().includes(lq)).slice(0, 8)
    const score = (i) =>
      (i.title.toLowerCase().startsWith(lq) ? 5 : 0) + (i.title.toLowerCase().includes(lq) ? 4 : 0) +
      (i.genres.some((g) => g.toLowerCase().includes(lq) || genres.some((m) => m.name === g)) ? 2 : 0) +
      (i.cast.some((c) => c.name.toLowerCase().includes(lq)) ? 3 : 0) +
      ((lq === 'anime' && i.isAnime) || ((lq === 'movie' || lq === 'movies') && i.mediaType === 'movie') ||
        (['tv', 'show', 'shows', 'series'].includes(lq) && i.mediaType === 'tv') ? 3 : 0) +
      (i.overview.toLowerCase().includes(lq) && lq.length > 3 ? 1 : 0)
    const items = filt(DEMO_ITEMS, profile).map((i) => [i, score(i)]).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).map(([i]) => i)
    return withLib({ items, people, genres })
  })
}

export async function getByGenre(genreId, profile) {
  return withFallback(async () => {
    const [m, t] = await Promise.all([
      T.list('/discover/movie', { with_genres: genreId, sort_by: 'popularity.desc' }, 'movie'),
      T.list('/discover/tv', { with_genres: genreId, sort_by: 'popularity.desc' }, 'tv').catch(() => []),
    ])
    return markPlayable(filt([...m, ...t].sort((a, b) => b.popularity - a.popularity), profile))
  }, () => filt(DEMO_ITEMS.filter((i) => i.genres.includes(GENRES[genreId])), profile)).then((items) => {
    const lib = filt(libraryItems(), profile).filter((i) => i.genres.includes(GENRES[genreId]) && !items.some((x) => x.id === i.id))
    return [...markPlayable(lib), ...items]
  })
}

export async function getPerson(p) {
  if (p.knownFor?.length && !p.tmdbId) return p
  return withFallback(() => T.person(p.tmdbId), () => demoPeople().find((x) => x.id === p.id) || p)
}

export async function getNewAndPopular(profile) {
  return withFallback(async () => {
    const [soon, everyone, topTv, topMovies] = await Promise.all([
      T.list('/movie/upcoming', { region: T.REGION }, 'movie').then((x) => x.filter((i) => i.comingSoon)),
      T.list('/trending/all/week'),
      T.list('/trending/tv/day', {}, 'tv'),
      T.list('/trending/movie/day', {}, 'movie'),
    ])
    return { soon: filt(soon, profile), everyone: filt(everyone, profile), topTv: filt(topTv, profile).slice(0, 10), topMovies: filt(topMovies, profile).slice(0, 10) }
  }, () => ({
    soon: filt(DEMO_ITEMS.filter((i) => i.comingSoon), profile).sort((a, b) => a.releaseDate.localeCompare(b.releaseDate)),
    everyone: filt(demo.shuffle(demo.tag('popular').concat(demo.tag('trending'))), profile).filter((x, i, a) => a.indexOf(x) === i),
    topTv: filt(demo.top('tv'), profile).slice(0, 10),
    topMovies: filt(demo.top('movie'), profile).slice(0, 10),
  }))
}

export const tmdbConfigured = () => T.hasTmdbCredentials
