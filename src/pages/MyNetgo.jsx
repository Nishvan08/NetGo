import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ListPlus, Download, Bell, Heart, X, ChevronRight, Settings } from 'lucide-react'
import { useApp } from '../context/AppContext'
import Row from '../components/Row'
import { ContinueCard, PosterCard, TitleCard } from '../components/Cards'
import { Avatar, EmptyState, cx } from '../components/ui'

const SORTS = [['added', 'Recently added'], ['az', 'A–Z'], ['year', 'Release year'], ['rating', 'Rating']]

export function MyListGrid() {
  const { myList, toggleList } = useApp()
  const [sort, setSort] = useState('added')
  const [type, setType] = useState('all')
  const items = useMemo(() => {
    const f = myList.filter((i) => type === 'all' || (type === 'anime' ? i.isAnime : i.mediaType === type && !i.isAnime))
    const s = {
      added: (a, b) => (b.addedAt || 0) - (a.addedAt || 0), az: (a, b) => a.title.localeCompare(b.title),
      year: (a, b) => (b.year || 0) - (a.year || 0), rating: (a, b) => (b.rating || 0) - (a.rating || 0),
    }[sort]
    return [...f].sort(s)
  }, [myList, sort, type])

  if (!myList.length) {
    return (
      <EmptyState icon={ListPlus} title="Your list is empty" action={<Link to="/" className="bg-white text-black font-semibold rounded px-6 py-2.5">Browse titles</Link>}>
        Add shows and movies to your list so you can easily find them later. Look for the <b className="text-white">+</b> button on any title.
      </EmptyState>
    )
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        {[['all', 'All'], ['movie', 'Movies'], ['tv', 'TV Shows'], ['anime', 'Anime']].map(([v, l]) => (
          <button key={v} onClick={() => setType(v)} className={cx('px-3.5 py-1 rounded-full text-sm border', type === v ? 'bg-white text-black border-white font-semibold' : 'border-white/30 hover:border-white')}>{l}</button>
        ))}
        <select value={sort} onChange={(e) => setSort(e.target.value)} className="ng-select ml-auto !py-1" aria-label="Sort My List">
          {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
      {items.length === 0 ? <p className="text-muted py-8 text-center">Nothing in this category yet.</p> : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-2 gap-y-5">
          {items.map((it) => (
            <div key={it.id} className="relative group [&>div]:!w-full">
              <TitleCard item={it} />
              <button onClick={() => toggleList(it)} aria-label={`Remove ${it.title} from My List`} title="Remove from My List"
                className="absolute top-1.5 left-1.5 size-7 rounded-full bg-black/70 border border-white/40 grid place-items-center opacity-100 md:opacity-0 group-hover:opacity-100 hover:border-white transition-opacity">
                <X className="size-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  )
}

export default function MyNetgo() {
  const { profile, continueWatching, history, likes, downloads, reminders, myList, signOutProfile } = useApp()
  const liked = Object.values(likes).filter((l) => l.value >= 2).sort((a, b) => b.at - a.at)
  const done = downloads.filter((d) => d.status === 'done').length

  return (
    <div className="pt-20 md:pt-28 min-h-screen">
      <header className="px-4 md:px-8 flex items-center gap-4 mb-8">
        <Avatar avatar={profile.avatar} className="size-16 md:size-20" rounded="rounded-lg" />
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">My NetGo</h1>
          <button onClick={signOutProfile} className="text-sm text-muted hover:text-white flex items-center gap-1">{profile.name} · Switch profile <ChevronRight className="size-4" /></button>
        </div>
        <Link to="/account" className="hidden sm:flex items-center gap-2 text-sm border border-white/30 rounded-full px-4 py-1.5 hover:border-white"><Settings className="size-4" /> Account</Link>
      </header>

      <div className="px-4 md:px-8 grid grid-cols-1 sm:grid-cols-3 gap-3 mb-10">
        {[
          { to: '/downloads', icon: Download, title: 'Downloads', text: downloads.length ? `${done} ready · ${downloads.length - done} in progress` : 'Watch offline on this device' },
          { to: '/favorites', icon: Heart, title: 'Favorites', text: `${liked.length} title${liked.length === 1 ? '' : 's'} you liked` },
          { to: '/latest', icon: Bell, title: 'Reminders', text: reminders.length ? `${reminders.length} upcoming` : 'Get notified about new releases' },
        ].map((c) => (
          <Link key={c.to} to={c.to} className="flex items-center gap-4 bg-panel hover:bg-panel-2 rounded-lg p-4 transition-colors">
            <span className="size-11 rounded-full bg-white/10 grid place-items-center shrink-0"><c.icon className="size-5" /></span>
            <span className="min-w-0 flex-1"><span className="block font-semibold">{c.title}</span><span className="block text-sm text-muted truncate">{c.text}</span></span>
            <ChevronRight className="size-5 text-muted" />
          </Link>
        ))}
      </div>

      {continueWatching.length > 0 && (
        <Row title="Continue Watching">{continueWatching.map((c) => <ContinueCard key={c.item.id} entry={c} />)}</Row>
      )}
      {history.length > 0 && (
        <Row title="Recently Watched">{history.map((h) => <TitleCard key={h.id} item={h.item} />)}</Row>
      )}
      {liked.length > 0 && (
        <Row title="TV Shows & Movies You Liked">{liked.map((l) => <TitleCard key={l.item.id} item={l.item} />)}</Row>
      )}
      {reminders.length > 0 && (
        <Row title="Reminders">{reminders.map((r) => <PosterCard key={r.id} item={{ ...r, comingSoon: true }} />)}</Row>
      )}

      <section className="px-4 md:px-8 mt-4 mb-10">
        <h2 className="text-lg md:text-[22px] font-bold mb-4">My List <span className="text-muted font-normal text-base">({myList.length})</span></h2>
        <MyListGrid />
      </section>
    </div>
  )
}
