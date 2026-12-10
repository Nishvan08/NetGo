import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { Gamepad2 } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { getHero, getRows } from '../lib/catalog'
import { GAMES } from '../lib/games'
import Hero, { HeroSkeleton } from '../components/Hero'
import Row from '../components/Row'
import { ContinueCard, PosterCard, TitleCard, Top10Card } from '../components/Cards'
import { ErrorState, SkeletonRow, cx } from '../components/ui'

export function GameCard({ game }) {
  return (
    <Link to={`/games/${game.id}`} className="shrink-0 snap-start w-[40%] sm:w-[26%] md:w-[19%] lg:w-[15%] xl:w-[12.5%] group">
      <div className={cx('relative aspect-square rounded-xl overflow-hidden bg-gradient-to-br', game.color)}>
        <img src={game.art} alt="" loading="lazy" className="absolute inset-0 size-full object-cover mix-blend-overlay opacity-70 group-hover:scale-105 transition-transform duration-300" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
        <span className="absolute top-2 left-2 text-[10px] font-bold bg-black/50 px-1.5 py-0.5 rounded flex items-center gap-1"><Gamepad2 className="size-3" /> GAME</span>
        <span className="absolute bottom-3 inset-x-3 font-display text-2xl md:text-[28px] leading-none title-shadow">{game.title}</span>
      </div>
      <p className="text-sm mt-2 font-medium truncate">{game.title}</p>
      <p className="text-xs text-muted">{game.genre}</p>
    </Link>
  )
}

export function RowItems({ row }) {
  if (row.kind === 'top10') return row.items.map((it, i) => <Top10Card key={it.id} item={it} rank={i + 1} />)
  if (row.kind === 'poster') return row.items.map((it) => <PosterCard key={it.id} item={it} />)
  return row.items.map((it) => <TitleCard key={it.id} item={it} topRank={row.topIds?.has(it.id)} />)
}

const CHIPS = [
  { to: '/', label: 'Home', end: true },
  { to: '/shows', label: 'Shows' },
  { to: '/movies', label: 'Movies' },
  { to: '/anime', label: 'Anime' },
  { to: '/games', label: 'Games' },
  { to: '/my-netgo', label: 'My List' },
]

export default function Browse({ page = 'home' }) {
  const { profile, continueWatching, myList } = useApp()
  const [hero, setHero] = useState(null)
  const [rows, setRows] = useState(null)
  const [error, setError] = useState(null)

  const load = useCallback(() => {
    let alive = true
    setRows(null); setHero(null); setError(null)
    getHero(page, profile).then((h) => alive && setHero(h)).catch(() => {})
    getRows(page, profile)
      .then((r) => {
        if (!alive) return
        const topIds = new Set(r.filter((x) => x.kind === 'top10').flatMap((x) => x.items.map((i) => i.id)))
        setRows(r.map((x) => ({ ...x, topIds })))
      })
      .catch((e) => alive && setError(e.message))
    return () => { alive = false }
  }, [page, profile])

  useEffect(load, [load])
  useEffect(() => { window.scrollTo(0, 0) }, [page])

  const pageFilter = { shows: (i) => i.mediaType === 'tv' && !i.isAnime, movies: (i) => i.mediaType === 'movie', anime: (i) => i.isAnime }[page]
  const cw = continueWatching.filter((c) => !pageFilter || pageFilter(c.item))
  const list = myList.filter((i) => !pageFilter || pageFilter(i))

  return (
    <div className="pb-8">
      {/* mobile category chips */}
      <div className="sm:hidden fixed top-14 inset-x-0 z-40 bg-gradient-to-b from-ink/95 to-transparent">
        <div className="flex gap-2 overflow-x-auto no-scrollbar px-4 py-2">
          {CHIPS.map((c) => (
            <NavLink key={c.to} to={c.to} end={c.end} className={({ isActive }) => cx('shrink-0 text-[13px] px-3.5 py-1 rounded-full border', isActive ? 'bg-white text-black border-white font-semibold' : 'border-white/40 text-white/85')}>
              {c.label}
            </NavLink>
          ))}
        </div>
      </div>
      <div className="sm:hidden h-8" />

      {hero ? <Hero item={hero} /> : <HeroSkeleton />}

      {error && <ErrorState message={error} onRetry={load} />}

      {cw.length > 0 && (
        <Row title={`Continue Watching for ${profile.name}`}>
          {cw.map((c) => <ContinueCard key={c.item.id} entry={c} />)}
        </Row>
      )}

      {!rows && !error && (<><SkeletonRow /><SkeletonRow kind="poster" /><SkeletonRow /></>)}

      {rows?.map((row, idx) => (
        <div key={row.id}>
          <Row title={row.title}>
            <RowItems row={row} />
          </Row>
          {page === 'home' && idx === 1 && list.length > 0 && (
            <Row title="My List" action={<Link to="/my-netgo" className="text-xs text-muted hover:text-white">See all</Link>}>
              {list.map((it) => <TitleCard key={it.id} item={it} />)}
            </Row>
          )}
          {page === 'home' && idx === 4 && !profile.kids && (
            <Row title="Mobile & Browser Games" subtitle="Play instantly — no downloads" action={<Link to="/games" className="text-xs text-muted hover:text-white">Explore all</Link>}>
              {GAMES.map((g) => <GameCard key={g.id} game={g} />)}
            </Row>
          )}
        </div>
      ))}
      {page === 'home' && profile.kids && rows && (
        <Row title="Games for Kids">{GAMES.map((g) => <GameCard key={g.id} game={g} />)}</Row>
      )}
    </div>
  )
}
