// TMDB genre ids (movie + tv). Kept static so cards can show genre names without an extra request.
export const GENRES = {
  28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime', 99: 'Documentary',
  18: 'Drama', 10751: 'Family', 14: 'Fantasy', 36: 'History', 27: 'Horror', 10402: 'Music',
  9648: 'Mystery', 10749: 'Romance', 878: 'Sci-Fi', 10770: 'TV Movie', 53: 'Thriller', 10752: 'War',
  37: 'Western', 10759: 'Action & Adventure', 10762: 'Kids', 10763: 'News', 10764: 'Reality',
  10765: 'Sci-Fi & Fantasy', 10766: 'Soap', 10767: 'Talk', 10768: 'War & Politics',
}

export const GENRE_IDS = Object.fromEntries(
  Object.entries(GENRES).map(([id, name]) => [name.toLowerCase(), Number(id)]),
)

// Aliases so searching "scifi", "sci fi" or "science fiction" finds the genre.
const ALIASES = {
  'science fiction': 'sci-fi', scifi: 'sci-fi', 'sci fi': 'sci-fi', cartoon: 'animation',
  animated: 'animation', funny: 'comedy', scary: 'horror', romantic: 'romance', kids: 'family',
  docs: 'documentary', documentaries: 'documentary', thrillers: 'thriller',
}

export function matchGenres(query) {
  const q = query.trim().toLowerCase()
  if (q.length < 3) return []
  const target = ALIASES[q] || q
  return Object.keys(GENRE_IDS)
    .filter((name) => name.includes(target) || target.includes(name))
    .map((name) => ({ id: GENRE_IDS[name], name: GENRES[GENRE_IDS[name]] }))
    .filter((g, i, arr) => arr.findIndex((x) => x.name === g.name) === i)
}

// Mood tags ("This movie is: Suspenseful, Exciting") derived from genres.
const MOODS = {
  Action: 'Exciting', Adventure: 'Exciting', Thriller: 'Suspenseful', Horror: 'Scary', Mystery: 'Suspenseful',
  Comedy: 'Witty', Romance: 'Romantic', Drama: 'Emotional', Family: 'Feel-Good', Animation: 'Imaginative',
  Fantasy: 'Imaginative', 'Sci-Fi': 'Mind-Bending', Crime: 'Gritty', War: 'Gritty', History: 'Inspiring',
  Documentary: 'Inspiring', Music: 'Feel-Good', 'Sci-Fi & Fantasy': 'Mind-Bending', 'Action & Adventure': 'Exciting',
}

export function moodsFor(genres = []) {
  return [...new Set(genres.map((g) => MOODS[g]).filter(Boolean))].slice(0, 3)
}
