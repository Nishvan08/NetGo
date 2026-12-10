import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart, ThumbsUp, ThumbsDown, X } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { TitleCard } from '../components/Cards'
import { EmptyState, cx } from '../components/ui'

const TABS = [[3, 'Loved', Heart], [2, 'Liked', ThumbsUp], [1, 'Not for me', ThumbsDown]]

export default function Favorites() {
  const { likes, rate } = useApp()
  const [tab, setTab] = useState(0) // 0 = all favorites (liked + loved)
  const all = Object.values(likes).sort((a, b) => b.at - a.at)
  const shown = all.filter((l) => (tab === 0 ? l.value >= 2 : l.value === tab))

  return (
    <div className="pt-20 md:pt-28 px-4 md:px-8 min-h-screen">
      <h1 className="text-2xl md:text-4xl font-bold mb-2">Favorites</h1>
      <p className="text-muted mb-6 text-sm">Titles you’ve rated. Ratings help NetGo tune your recommendations.</p>
      <div className="flex flex-wrap gap-2 mb-6">
        <button onClick={() => setTab(0)} className={cx('px-4 py-1.5 rounded-full text-sm border', tab === 0 ? 'bg-white text-black border-white font-semibold' : 'border-white/30 hover:border-white')}>All favorites</button>
        {TABS.map(([v, l, Icon]) => (
          <button key={v} onClick={() => setTab(v)} className={cx('flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm border', tab === v ? 'bg-white text-black border-white font-semibold' : 'border-white/30 hover:border-white')}>
            <Icon className="size-4" />{l} <span className="opacity-60">{all.filter((x) => x.value === v).length}</span>
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <EmptyState icon={Heart} title={tab === 1 ? 'Nothing marked “Not for me”' : 'No favorites yet'} action={<Link to="/" className="bg-white text-black font-semibold rounded px-6 py-2.5">Find something to love</Link>}>
          Rate titles with the thumbs or heart buttons on any card or details page and they’ll show up here.
        </EmptyState>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-2 gap-y-5">
          {shown.map(({ item, value }) => (
            <div key={item.id} className="relative group [&>div]:!w-full">
              <TitleCard item={item} />
              <span className="absolute top-1.5 left-1.5 size-7 rounded-full bg-black/70 grid place-items-center">
                {value === 3 ? <Heart className="size-4 fill-brand text-brand" /> : value === 2 ? <ThumbsUp className="size-4 fill-white" /> : <ThumbsDown className="size-4" />}
              </span>
              <button onClick={() => rate(item, value)} aria-label={`Remove rating for ${item.title}`} title="Remove rating"
                className="absolute top-1.5 right-1.5 size-7 rounded-full bg-black/70 border border-white/40 grid place-items-center md:opacity-0 group-hover:opacity-100 hover:border-white">
                <X className="size-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
