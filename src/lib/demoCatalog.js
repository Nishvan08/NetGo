// Built-in demo catalog used when no TMDB credentials are configured.
// All titles, people and synopses are original to NetGo. Artwork comes from picsum.photos
// (Unsplash-licensed photography) with NetGo's own title treatment drawn on top.

const T = [
  // title, type, genres, year, cert, runtime(min) | seasons, rating, overview, tags
  ['Neon Meridian', 'movie', ['Sci-Fi', 'Action'], 2026, 'U/A 13+', 141, 8.1, 'A courier who can read the memories stored in city lights is hunted across a megacity after she sees something the skyline was never meant to show.', 'hero trending hollywood popular'],
  ['The Last Lighthouse', 'movie', ['Mystery', 'Drama'], 2025, 'U/A 16+', 118, 7.6, 'When the keeper of a remote lighthouse vanishes, his estranged daughter returns to the island and finds the lamp still burning every night.', 'trending hollywood'],
  ['Ironvale', 'tv', ['Action & Adventure', 'Drama'], 2025, 'A', 3, 8.4, 'Three rival families fight for control of a mining town where the ore beneath their feet may be worth more than any of their lives.', 'trending popular us hero'],
  ['Paper Moons', 'movie', ['Romance', 'Comedy'], 2024, 'U/A 7+', 104, 7.2, 'Two cartoonists who hate each other online discover they have been drawing the same comic strip for ten years.', 'hollywood popular'],
  ['Hollow Signal', 'tv', ['Mystery', 'Sci-Fi & Fantasy'], 2026, 'U/A 16+', 2, 8.7, 'A late-night radio host starts receiving calls from listeners who claim it is still 1994 — and they know things about her future.', 'trending us korean-like hero'],
  ['Saffron Road', 'movie', ['Drama', 'Family'], 2025, 'U', 132, 7.9, 'A grandmother and her grandson drive a vintage food truck across the country to win back the family restaurant.', 'world indian popular kids'],
  ['Kaiju Kitchen', 'anime', ['Animation', 'Comedy'], 2024, 'U/A 7+', 2, 8.0, 'A shy chef opens a diner for giant monsters and learns that every kaiju has a favorite comfort food.', 'anime trending kids'],
  ['Blade of the Ninth Dawn', 'anime', ['Animation', 'Action & Adventure'], 2025, 'U/A 13+', 3, 8.9, 'In a world where every sunrise resets the war, a young swordswoman is the only one who remembers yesterday.', 'anime trending popular hero'],
  ['Midnight in Seoul', 'tv', ['Romance', 'Drama'], 2025, 'U/A 13+', 1, 8.2, 'A convenience-store clerk and a famous idol keep meeting at 3 a.m., and neither will admit why.', 'korean popular'],
  ['The Glass Courtroom', 'tv', ['Crime', 'Drama'], 2024, 'U/A 16+', 2, 8.3, 'A rookie public defender takes a case that every lawyer in the city has refused — her own father’s.', 'korean trending'],
  ['Thunder Valley', 'movie', ['Action', 'Thriller'], 2026, 'A', 128, 7.4, 'A retired stunt driver is forced back behind the wheel when a heist crew kidnaps his old team.', 'trending hollywood soon'],
  ['Little Orbit', 'movie', ['Animation', 'Family'], 2025, 'U', 94, 8.0, 'A small satellite that was forgotten in space decides to find its way home on its own.', 'kids animated popular'],
  ['Wildwood Academy', 'tv', ['Sci-Fi & Fantasy', 'Family'], 2024, 'U/A 7+', 2, 7.7, 'At a boarding school hidden in an ancient forest, students learn to speak with the trees — and the trees have secrets.', 'kids us'],
  ['Ashes of Kalinga', 'movie', ['History', 'Action'], 2025, 'U/A 16+', 162, 8.2, 'An epic retelling of a forgotten war told through the eyes of the soldier who refused to fight it.', 'indian world trending'],
  ['Monsoon Wedding Planner', 'movie', ['Comedy', 'Romance'], 2024, 'U/A 7+', 126, 7.1, 'A wedding planner has seven days, four families and one very determined rainstorm.', 'indian'],
  ['The Quiet Frequency', 'movie', ['Horror', 'Thriller'], 2025, 'A', 99, 6.9, 'A sound engineer records a silence so complete that something begins to fill it.', 'hollywood'],
  ['Stormbreakers', 'movie', ['Action', 'Sci-Fi'], 2026, 'U/A 13+', 147, 7.8, 'Six unlikely heroes with weather-bending powers must stop a hurricane that thinks.', 'collection hollywood popular'],
  ['Stormbreakers: Eye of the Storm', 'movie', ['Action', 'Sci-Fi'], 2027, 'U/A 13+', 151, 0, 'The team splinters when one of their own starts hearing voices inside the storm.', 'collection soon'],
  ['Stormbreakers: Origins', 'movie', ['Action', 'Adventure'], 2023, 'U/A 13+', 138, 7.5, 'Before they were a team, they were six strangers caught in the same lightning strike.', 'collection'],
  ['Copper & Clay', 'tv', ['Drama', 'Crime'], 2026, 'A', 1, 8.0, 'A potter in a quiet desert town is revealed to be the most wanted forger in the world.', 'soon us'],
  ['Spirit Lantern', 'anime', ['Animation', 'Sci-Fi & Fantasy'], 2026, 'U/A 13+', 1, 8.5, 'A girl who guides lost spirits home finds one that refuses to leave — her own.', 'anime soon'],
  ['Mecha Heart Zero', 'anime', ['Animation', 'Action & Adventure'], 2023, 'U/A 13+', 4, 8.6, 'The last pilot of a giant robot must decide whether the war she was built for is worth winning.', 'anime popular'],
  ['Cloud Bakery', 'anime', ['Animation', 'Comedy'], 2025, 'U', 2, 7.9, 'A baker who lives on a cloud delivers bread to the towns below by parachute.', 'anime kids'],
  ['Fifth Floor Detective', 'tv', ['Mystery', 'Comedy'], 2025, 'U/A 13+', 3, 7.8, 'A building superintendent solves crimes for tenants who never pay their rent on time.', 'us popular'],
  ['Northern Lights Hotel', 'tv', ['Drama', 'Romance'], 2026, 'U/A 13+', 1, 7.4, 'A family-run hotel in the Arctic hosts a new mysterious guest every episode.', 'soon world'],
  ['Shanghai Express Lane', 'tv', ['Action & Adventure', 'Crime'], 2025, 'U/A 16+', 2, 7.9, 'An undercover courier and a disgraced inspector chase the same stolen jade across the city.', 'chinese'],
  ['Jade Emperor’s Daughter', 'tv', ['Sci-Fi & Fantasy', 'Romance'], 2024, 'U/A 13+', 1, 8.1, 'A celestial princess exiled to the mortal world opens a tea house and refuses to go back.', 'chinese popular'],
  ['Desert Bloom', 'movie', ['Drama'], 2024, 'U/A 13+', 112, 7.3, 'An engineer tries to grow a garden in the driest place on Earth and accidentally starts a town.', 'world'],
  ['Pixel Pals', 'tv', ['Animation', 'Kids'], 2025, 'U', 3, 7.6, 'Four video game characters escape their console and explore the real house they live in.', 'kids animated'],
  ['The Brave Little Ferry', 'movie', ['Animation', 'Adventure'], 2024, 'U', 88, 7.7, 'A tiny ferry boat crosses the ocean to deliver one very important letter.', 'kids animated'],
  ['Undercurrent', 'movie', ['Thriller', 'Crime'], 2026, 'A', 121, 7.6, 'A deep-sea diver discovers a smuggling ring operating from a sunken cruise liner.', 'hollywood trending'],
  ['Velvet Static', 'tv', ['Music', 'Drama'], 2025, 'U/A 16+', 2, 8.0, 'A 90s girl band reunites for one last tour and finds the old grudges never left.', 'us trending'],
  ['Last Train to Varanasi', 'movie', ['Drama', 'Mystery'], 2025, 'U/A 13+', 136, 7.8, 'Strangers on an overnight train realize they are all carrying pieces of the same letter.', 'indian southindian'],
  ['Temple Run Kings', 'movie', ['Action', 'Comedy'], 2026, 'U/A 13+', 154, 7.0, 'Two rival bike-taxi drivers team up to win the biggest street race in the south.', 'southindian popular'],
  ['Kalari', 'movie', ['Action', 'Drama'], 2025, 'U/A 16+', 158, 8.3, 'The last master of an ancient martial art trains a girl who was never supposed to learn it.', 'southindian trending'],
  ['Moonlight Ferry', 'movie', ['Romance', 'Drama'], 2026, 'U/A 13+', 117, 0, 'Two people who meet on the last ferry each night begin to wonder if they are the same person.', 'soon korean'],
  ['Arcade 1987', 'tv', ['Sci-Fi & Fantasy', 'Mystery'], 2024, 'U/A 13+', 3, 8.5, 'A group of kids discover that the high-score list at their local arcade is predicting real events.', 'us popular'],
  ['The Cartographer', 'movie', ['Adventure', 'Fantasy'], 2025, 'U/A 7+', 129, 7.9, 'A mapmaker draws an island that does not exist — and then it appears on the horizon.', 'hollywood family'],
  ['Ring of Titans', 'tv', ['Action & Adventure'], 2026, 'U/A 13+', 5, 7.2, 'Weekly showdowns from the world’s most theatrical wrestling league, with rivalries settled live.', 'wrestling'],
  ['Titans Unleashed', 'tv', ['Action & Adventure'], 2025, 'U/A 13+', 2, 7.0, 'Behind-the-scenes documentary series following five wrestlers through a championship season.', 'wrestling'],
  ['Ghost Notes', 'movie', ['Horror', 'Music'], 2024, 'A', 96, 6.8, 'A pianist inherits a piano that plays a song nobody has ever written.', 'hollywood'],
  ['Comet Chasers', 'movie', ['Animation', 'Sci-Fi'], 2026, 'U', 97, 0, 'Two siblings build a rocket from scrap to chase a comet that only passes once a century.', 'soon kids animated'],
  ['Red Lantern Alley', 'tv', ['Crime', 'Drama'], 2025, 'A', 2, 8.4, 'A noodle-shop owner runs the most dangerous information network in Hong Kong.', 'chinese trending'],
  ['Summer at Haenam', 'tv', ['Romance', 'Comedy'], 2024, 'U/A 7+', 1, 7.8, 'A burned-out chef moves to a seaside village and accidentally becomes its mayor.', 'korean'],
  ['Phantom Circuit', 'anime', ['Animation', 'Sci-Fi & Fantasy'], 2025, 'U/A 16+', 2, 8.2, 'Street racers in a neon city plug their minds into their cars — and some never unplug.', 'anime trending'],
  ['Hearthstone Valley', 'movie', ['Family', 'Fantasy'], 2025, 'U', 101, 7.4, 'A family moves to a farm where the animals hold a council every full moon.', 'kids family'],
]

const FIRST = ['Ava', 'Rohan', 'Mira', 'Jun', 'Leo', 'Sana', 'Kai', 'Nora', 'Arjun', 'Yuna', 'Theo', 'Isla', 'Dev', 'Lin', 'Omar', 'Elena', 'Hiro', 'Zara', 'Felix', 'Priya', 'Min-jun', 'Chloe', 'Ravi', 'Mei']
const LAST = ['Calloway', 'Mehta', 'Okafor', 'Park', 'Lindqvist', 'Nakamura', 'Varga', 'Desai', 'Moreau', 'Chen', 'Alvarez', 'Iyer', 'Brennan', 'Kim', 'Haddad', 'Sorensen', 'Rao', 'Takeda']
const EP_WORDS = ['Pilot', 'The Arrival', 'Crossroads', 'Old Debts', 'Static', 'The Long Night', 'Undertow', 'Breaking Point', 'Echoes', 'Homecoming', 'Fault Lines', 'The Reckoning']

function hash(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619)
  return h >>> 0
}

export const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
export const pic = (seed, w, h) => `https://picsum.photos/seed/${seed}/${w}/${h}`

const LOGO_FONTS = ['bebas', 'serif', 'black', 'wide']

function castFor(slug) {
  const h = hash(slug)
  return Array.from({ length: 6 }, (_, i) => {
    const f = FIRST[(h >>> (i * 3)) % FIRST.length]
    const l = LAST[(h + i * 7) % LAST.length]
    return { id: `p-${slugify(f + l)}`, name: `${f} ${l}`, character: '', photo: pic(`ng-person-${slugify(f + l)}`, 185, 278) }
  }).filter((p, i, arr) => arr.findIndex((x) => x.name === p.name) === i)
}

const today = new Date()
function releaseDateFor(year, slug, soon) {
  if (soon) {
    const d = new Date(today)
    d.setDate(d.getDate() + 5 + (hash(slug) % 80))
    return d.toISOString().slice(0, 10)
  }
  const m = String(1 + (hash(slug) % 12)).padStart(2, '0')
  const day = String(1 + (hash(slug) % 27)).padStart(2, '0')
  return `${year}-${m}-${day}`
}

export const DEMO_ITEMS = T.map(([title, type, genres, year, cert, len, rating, overview, tags], index) => {
  const slug = slugify(title)
  const tagList = tags.split(' ')
  const soon = tagList.includes('soon')
  const isAnime = type === 'anime'
  const mediaType = type === 'movie' ? 'movie' : 'tv'
  const cast = castFor(slug)
  const h = hash(slug)
  return {
    id: `demo-${slug}`,
    source: 'demo',
    mediaType,
    isAnime,
    title,
    overview,
    genres: isAnime && !genres.includes('Anime') ? [...genres, 'Anime'] : genres,
    year: soon ? new Date(releaseDateFor(year, slug, true)).getFullYear() : year,
    releaseDate: releaseDateFor(year, slug, soon),
    certification: cert,
    runtime: mediaType === 'movie' ? len : 42 + (h % 18),
    seasons: mediaType === 'tv' ? len : undefined,
    rating,
    voteCount: rating ? 800 + (h % 24000) : 0,
    popularity: 1000 - index * 13 + (h % 40),
    poster: pic(`ng-${slug}-p`, 400, 600),
    backdrop: pic(`ng-${slug}-b`, 1280, 720),
    logo: null,
    logoFont: LOGO_FONTS[h % LOGO_FONTS.length],
    cast,
    director: `${FIRST[(h >>> 5) % FIRST.length]} ${LAST[(h >>> 9) % LAST.length]}`,
    writers: [`${FIRST[(h >>> 7) % FIRST.length]} ${LAST[(h >>> 2) % LAST.length]}`],
    tags: tagList,
    comingSoon: soon,
    recentlyAdded: !soon && year >= 2025 && h % 3 !== 0,
    collection: tagList.includes('collection') ? { id: 'demo-col-stormbreakers', name: 'Stormbreakers Collection' } : null,
  }
})

export function demoEpisodes(item, season) {
  const h = hash(item.id + season)
  const count = 6 + (h % 5)
  return Array.from({ length: count }, (_, i) => ({
    id: `${item.id}-s${season}e${i + 1}`,
    season,
    episode: i + 1,
    name: i === 0 && season === 1 ? 'Pilot' : EP_WORDS[(h + i * 5) % EP_WORDS.length] + (i > 9 ? ` Part ${i - 8}` : ''),
    overview: `Season ${season}, episode ${i + 1}. ${item.overview.split('.')[0]}. Alliances shift as the stakes rise.`,
    runtime: item.runtime - 4 + ((h >>> i) % 9),
    still: pic(`ng-${item.id}-s${season}e${i + 1}`, 400, 225),
  }))
}

export function demoPeople() {
  const map = new Map()
  DEMO_ITEMS.forEach((it) => it.cast.forEach((p) => {
    if (!map.has(p.id)) map.set(p.id, { ...p, knownFor: [] })
    map.get(p.id).knownFor.push(it)
  }))
  return [...map.values()]
}
