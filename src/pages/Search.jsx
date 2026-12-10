import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { SearchX, Clock, X, User } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { getByGenre, getPerson, search } from '../lib/catalog'
import { TitleCard } from '../components/Cards'
import { EmptyState, ErrorState, cx } from '../components/ui'

const FILTERS = [
  ['all', 'All'], ['movie', 'Movies'], ['tv', 'TV Shows'], ['anime', 'Anime'],
]

function Grid({ items }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-2 gap-y-6 [&>*]:!w-full">
      {items.map((it) => <TitleCard key={it.id} item={it} />)}
    </div>
  )
}

export default function Search() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') || ''
  const genreParam = params.get('genre')
  const personParam = params.get('person')
  const filter = params.get('type') || 'all'
  const { profile, searches, addSearch, clearSearches } = useApp()
  const navigate = useNavigate()
  const [state, setState] = useState({ loading: false, data: null, error: null })
  const [person, setPerson] = useState(null)
  const [genreItems, setGenreItems] = useState(null)

  // debounced live search as the user types
  useEffect(() => {
    if (!q.trim()) { setState({ loading: false, data: null, error: null }); return }
    let alive = true
    setState((s) => ({ ...s, loading: true, error: null }))
    const t = setTimeout(() => {
      search(q, profile)
        .then((data) => { if (alive) { setState({ loading: false, data, error: null }); if (q.trim().length > 2) addSearch(q.trim()) } })
        .catch((e) => alive && setState({ loading: false, data: null, error: e.message }))
    }, 280)
    return () => { alive = false; clearTimeout(t) }
  }, [q, profile]) // eslint-disable-line

  useEffect(() => {
    if (!genreParam) { setGenreItems(null); return }
    let alive = true
    getByGenre(Number(genreParam), profile).then((r) => alive && setGenreItems(r)).catch(() => alive && setGenreItems([]))
    return () => { alive = false }
  }, [genreParam, profile])

  useEffect(() => {
    if (!personParam || !state.data) { setPerson(null); return }
    const p = state.data.people.find((x) => x.id === personParam)
    if (!p) return
    let alive = true
    setPerson({ ...p, loading: true })
    getPerson(p).then((full) => alive && setPerson(full)).catch(() => alive && setPerson(p))
    return () => { alive = false }
  }, [personParam, state.data])

  const setParam = (k, v) => setParams((p) => { const n = new URLSearchParams(p); v ? n.set(k, v) : n.delete(k); return n }, { replace: true })

  const items = useMemo(() => {
    const src = person?.knownFor?.length ? person.knownFor : genreItems || state.data?.items || []
    return src.filter((i) => filter === 'all' || (filter === 'anime' ? i.isAnime : i.mediaType === filter && !i.isAnime))
  }, [state.data, genreItems, person, filter])

  if (!q.trim()) {
    return (
      <div className="pt-24 md:pt-28 px-4 md:px-8 min-h-[70vh]">
        <h1 className="text-2xl font-semibold mb-6">Search</h1>
        <p className="text-muted mb-6">Find movies, TV shows, anime, genres and people. Press <kbd className="px-1.5 py-0.5 bg-white/10 rounded text-xs">/</kbd> anywhere to search.</p>
        {searches.length > 0 && (
          <div className="max-w-lg">
            <div className="flex justify-between items-center mb-2">
              <h2 className="font-semibold">Recent searches</h2>
              <button onClick={clearSearches} className="text-xs text-muted hover:text-white">Clear</button>
            </div>
            <ul>
              {searches.map((s) => (
                <li key={s}><button onClick={() => navigate(`/search?q=${encodeURIComponent(s)}`)} className="flex items-center gap-3 py-2 text-white/85 hover:text-white"><Clock className="size-4 text-muted" />{s}</button></li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-8">
          <h2 className="font-semibold mb-3">Popular searches</h2>
          <div className="flex flex-wrap gap-2">
            {['Action', 'Anime', 'Comedy', 'Korean', 'Sci-Fi', 'Horror', 'Family', 'Documentary'].map((t) => (
              <button key={t} onClick={() => navigate(`/search?q=${encodeURIComponent(t)}`)} className="px-4 py-1.5 rounded-full border border-white/30 text-sm hover:border-white">{t}</button>
            ))}
          </div>
        </div>
      </div>
    )
  }

  const { data, loading, error } = state
  return (
    <div className="pt-20 md:pt-28 px-4 md:px-8 min-h-[80vh]">
      {data && (data.genres.length > 0 || data.people.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mb-6 text-[15px]">
          <span className="text-muted">Explore titles related to:</span>
          {data.genres.map((g) => (
            <button key={g.id} onClick={() => { setParam('genre', genreParam == g.id ? null : g.id); setParam('person', null) }}
              className={cx('hover:text-white', genreParam == g.id ? 'text-white font-semibold underline' : 'text-white/80')}>{g.name}</button>
          ))}
          {data.people.map((p) => (
            <button key={p.id} onClick={() => { setParam('person', personParam === p.id ? null : p.id); setParam('genre', null) }}
              className={cx('flex items-center gap-1.5 hover:text-white', personParam === p.id ? 'text-white font-semibold underline' : 'text-white/80')}>
              {p.photo ? <img src={p.photo} alt="" className="size-6 rounded-full object-cover" /> : <User className="size-4" />}{p.name}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2 mb-6 overflow-x-auto no-scrollbar">
        {FILTERS.map(([v, l]) => (
          <button key={v} onClick={() => setParam('type', v === 'all' ? null : v)}
            className={cx('px-4 py-1.5 rounded-full text-sm border shrink-0', filter === v ? 'bg-white text-black border-white font-semibold' : 'border-white/30 text-white/85 hover:border-white')}>{l}</button>
        ))}
        {(genreParam || personParam) && (
          <button onClick={() => { setParam('genre', null); setParam('person', null) }} className="flex items-center gap-1 text-sm text-muted hover:text-white ml-2 shrink-0"><X className="size-4" /> Clear filter</button>
        )}
      </div>

      {person && (
        <div className="flex items-center gap-4 mb-6 animate-fade-in">
          {person.photo && <img src={person.photo} alt="" className="size-16 rounded-full object-cover" />}
          <div>
            <h2 className="text-xl font-semibold">{person.name}</h2>
            <p className="text-sm text-muted line-clamp-2 max-w-2xl">{person.bio || `Titles featuring ${person.name}`}</p>
          </div>
        </div>
      )}

      {error && <ErrorState message={error} onRetry={() => setParam('q', q)} />}
      {loading && !data && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2">
          {Array.from({ length: 12 }).map((_, i) => <div key={i} className="skeleton aspect-video rounded-md" />)}
        </div>
      )}
      {data && items.length > 0 && <div className={cx('transition-opacity', loading && 'opacity-50')}><Grid items={items} /></div>}
      {data && !loading && items.length === 0 && (
        <EmptyState icon={SearchX} title={`No results for “${q}”`}>
          <p>Suggestions:</p>
          <ul className="mt-2 space-y-1">
            <li>Try different keywords</li>
            <li>Looking for a movie or TV show? Try a title, actor or genre</li>
            {filter !== 'all' && <li><button className="underline" onClick={() => setParam('type', null)}>Search all categories</button></li>}
          </ul>
          <Link to="/latest" className="inline-block mt-5 underline">Browse New & Popular</Link>
        </EmptyState>
      )}
    </div>
  )
}
