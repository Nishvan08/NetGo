import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Info, Play, Plus, Check, Popcorn, Flame, Trophy, Tv } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { getNewAndPopular } from '../lib/catalog'
import { useDetails, usePlay } from '../components/DetailsModal'
import { ReminderButton } from '../components/Cards'
import { Artwork, EmptyState, ErrorState, MaturityBadge, cx, fmtRuntime } from '../components/ui'

const TABS = [
  ['soon', 'Coming Soon', Popcorn],
  ['everyone', "Everyone's Watching", Flame],
  ['topTv', 'Top 10 TV Shows', Tv],
  ['topMovies', 'Top 10 Movies', Trophy],
]

function Entry({ item, rank, upcoming, eager }) {
  const { open } = useDetails()
  const play = usePlay()
  const { inList, toggleList } = useApp()
  const date = item.releaseDate ? new Date(item.releaseDate) : null
  return (
    <article className="flex gap-3 md:gap-6 animate-slide-up">
      <div className="w-12 md:w-20 shrink-0 text-center pt-1">
        {upcoming && date ? (
          <>
            <div className="text-xs md:text-sm uppercase text-muted">{date.toLocaleDateString(undefined, { month: 'short' })}</div>
            <div className="text-3xl md:text-5xl font-bold leading-none">{date.getDate()}</div>
          </>
        ) : rank ? (
          <div className="rank-num text-6xl md:text-8xl">{rank}</div>
        ) : null}
      </div>
      <div className="flex-1 min-w-0">
        <button onClick={() => open(item)} className="block w-full rounded-md overflow-hidden group">
          <Artwork item={item} eager={eager} className="aspect-video md:aspect-[2.4/1] group-hover:opacity-90" titleSize="text-3xl md:text-5xl" />
        </button>
        <div className="flex items-start justify-between gap-4 mt-3">
          <h3 className="text-lg md:text-2xl font-bold">{item.title}</h3>
          <div className="flex items-center gap-4 md:gap-6 shrink-0">
            {upcoming ? <ReminderButton item={item} /> : (
              <button onClick={() => play(item)} className="flex flex-col items-center gap-1 text-[11px] text-white/80 hover:text-white"><Play className="size-6" />Play</button>
            )}
            <button onClick={() => toggleList(item)} className="flex flex-col items-center gap-1 text-[11px] text-white/80 hover:text-white">
              {inList(item.id) ? <Check className="size-6" /> : <Plus className="size-6" />}My List
            </button>
            <button onClick={() => open(item)} className="flex flex-col items-center gap-1 text-[11px] text-white/80 hover:text-white"><Info className="size-6" />Info</button>
          </div>
        </div>
        {upcoming && date && <p className="text-sm text-white/80 mt-1">Coming {date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>}
        <div className="flex items-center gap-2 text-sm text-white/80 mt-1">
          <MaturityBadge value={item.certification} />
          <span>{item.year}</span>
          {item.mediaType === 'tv' ? <span>{fmtRuntime(null, item) || 'Series'}</span> : item.runtime ? <span>{fmtRuntime(item.runtime)}</span> : null}
        </div>
        <p className="text-sm text-muted mt-2 line-clamp-3 max-w-3xl">{item.overview}</p>
        <p className="text-xs text-white/80 mt-2">{item.genres.slice(0, 4).join(' • ')}</p>
      </div>
    </article>
  )
}

export default function NewPopular() {
  const { profile } = useApp()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') || 'soon'
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  const load = () => {
    setError(null)
    getNewAndPopular(profile).then(setData).catch((e) => setError(e.message))
  }
  useEffect(load, [profile]) // eslint-disable-line

  const items = data?.[tab] || []
  return (
    <div className="pt-20 md:pt-28 px-4 md:px-8 max-w-6xl mx-auto min-h-screen">
      <h1 className="text-2xl md:text-4xl font-bold mb-5">New &amp; Popular</h1>
      <div className="sticky top-14 md:top-[68px] z-30 bg-ink/95 -mx-4 px-4 md:-mx-8 md:px-8 py-3 flex gap-2 overflow-x-auto no-scrollbar">
        {TABS.map(([id, label, Icon]) => (
          <button key={id} onClick={() => setParams({ tab: id }, { replace: true })}
            className={cx('flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-semibold shrink-0 transition-colors', tab === id ? 'bg-white text-black' : 'bg-white/10 text-white hover:bg-white/20')}>
            <Icon className="size-4" />{label}
          </button>
        ))}
      </div>
      {error && <ErrorState message={error} onRetry={load} />}
      {!data && !error && (
        <div className="space-y-10 mt-6">{[0, 1].map((i) => <div key={i} className="ml-16 md:ml-26 skeleton aspect-[2.4/1] rounded-md" />)}</div>
      )}
      {data && items.length === 0 && <EmptyState icon={Popcorn} title="Nothing here yet">Check back soon for new arrivals.</EmptyState>}
      <div className="space-y-10 md:space-y-14 mt-6 pb-10">
        {items.map((it, i) => <Entry key={it.id} item={it} eager={i < 3} upcoming={tab === 'soon'} rank={tab.startsWith('top') ? i + 1 : null} />)}
      </div>
    </div>
  )
}
