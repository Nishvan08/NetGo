import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { X, Play, Plus, Check, ThumbsUp, ThumbsDown, Heart, Download, Volume2, VolumeX, Flag, Star, Subtitles, AudioLines, ChevronDown, Bell, BellRing, Film, Ban, ExternalLink, BadgeCheck } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { getDetails, getItemById, getSeason } from '../lib/catalog'
import { isPlayable } from '../lib/api'
import { moodsFor } from '../lib/genres'
import PreviewVideo from './PreviewVideo'
import { Artwork, CircleBtn, HdBadge, MaturityBadge, Spinner, cx, fmtRuntime, fmtTime, matchPct, useEscape, useLockScroll, ErrorState } from './ui'

const DetailsCtx = createContext(null)
export const useDetails = () => useContext(DetailsCtx)

export const canPlay = (item, ep) => {
  if (!item || !(item.playable || isPlayable(item))) return false
  if (!ep || item.mediaType !== 'tv') return true
  return ep.playable ?? (item.playableEpisodes ? item.playableEpisodes.includes(`${ep.season}-${ep.episode}`) : true)
}

export function usePlay() {
  const navigate = useNavigate()
  const { progress, toast } = useApp()
  const details = useContext(DetailsCtx)
  return useCallback((item, ep) => {
    if (!canPlay(item, ep)) {
      // Only rights-cleared titles in the NetGo library can be played. Never substitute another video.
      toast(ep ? `This episode isn’t in the NetGo library.` : `“${item.title}” isn’t available to stream on NetGo — see its details for trailers and where to watch.`, { icon: 'info', duration: 3800 })
      if (!ep && details && !new URLSearchParams(location.search).get('title')) details.open(item)
      return
    }
    const saved = progress[item.id]
    const s = ep?.season ?? saved?.season ?? (item.mediaType === 'tv' ? 1 : undefined)
    const e = ep?.episode ?? saved?.episode ?? (item.mediaType === 'tv' ? 1 : undefined)
    const qs = s ? `?s=${s}&e=${e}` : ''
    navigate(`/watch/${item.id}${qs}`, { state: { item } })
  }, [navigate, progress, toast, details])
}

export function DetailsProvider({ children }) {
  const [params, setParams] = useSearchParams()
  const titleId = params.get('title')
  const [seed, setSeed] = useState(null)

  const open = useCallback((item) => {
    setSeed(item)
    setParams((p) => { const n = new URLSearchParams(p); n.set('title', item.id); return n })
  }, [setParams])
  const close = useCallback(() => {
    setParams((p) => { const n = new URLSearchParams(p); n.delete('title'); return n })
  }, [setParams])

  return (
    <DetailsCtx.Provider value={{ open, close }}>
      {children}
      {titleId && <DetailsModal key={titleId} id={titleId} seed={seed?.id === titleId ? seed : null} onClose={close} onOpen={open} />}
    </DetailsCtx.Provider>
  )
}

function RatingButtons({ item }) {
  const { likes, rate } = useApp()
  const mine = likes[item.id]?.value
  const [open, setOpen] = useState(false)
  const Icon = mine === 1 ? ThumbsDown : mine === 3 ? Heart : ThumbsUp
  const opts = [
    { v: 1, icon: ThumbsDown, label: 'Not for me' },
    { v: 2, icon: ThumbsUp, label: 'I like this' },
    { v: 3, icon: Heart, label: 'Love this!' },
  ]
  return (
    <div className="relative" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <CircleBtn label="Rate" active={!!mine} onClick={() => setOpen((o) => !o)}>
        <Icon className={cx('size-[18px]', mine && 'fill-white')} />
      </CircleBtn>
      {open && (
        <div className="absolute left-1/2 -translate-x-1/2 bottom-[-6px] flex gap-1 bg-[#232323] rounded-full p-1.5 shadow-xl shadow-black/60 animate-pop-in z-10">
          {opts.map((o) => (
            <button key={o.v} title={o.label} aria-label={o.label} onClick={() => { rate(item, o.v); setOpen(false) }}
              className={cx('size-9 rounded-full grid place-items-center hover:bg-white/15', mine === o.v && 'bg-white/20')}>
              <o.icon className={cx('size-[18px]', mine === o.v && 'fill-white')} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function EpisodeList({ item }) {
  const { progress, startDownload } = useApp()
  const play = usePlay()
  const saved = progress[item.id]
  const [season, setSeason] = useState(saved?.season || item.seasonList?.[0]?.number || 1)
  const [eps, setEps] = useState(null)
  const [error, setError] = useState(null)
  const [showAll, setShowAll] = useState(false)

  useEffect(() => {
    let alive = true
    setEps(null); setError(null)
    getSeason(item, season).then((e) => alive && setEps(e)).catch((e) => alive && setError(e.message))
    return () => { alive = false }
  }, [item, season])

  if (!item.seasonList?.length) return null
  const visible = showAll ? eps : eps?.slice(0, 10)

  return (
    <section className="mt-10">
      <div className="flex items-center justify-between mb-4 gap-4">
        <h3 className="text-xl md:text-2xl font-semibold">Episodes</h3>
        {item.seasonList.length > 1 ? (
          <select className="ng-select !bg-[#242424] font-semibold" value={season} onChange={(e) => setSeason(Number(e.target.value))} aria-label="Season">
            {item.seasonList.map((s) => <option key={s.number} value={s.number}>{s.name || `Season ${s.number}`}{s.episodes ? ` (${s.episodes} Episodes)` : ''}</option>)}
          </select>
        ) : <span className="text-lg text-white/80">{item.seasonList[0].name}</span>}
      </div>
      {error && <ErrorState message={error} onRetry={() => setSeason((s) => s)} />}
      {!eps && !error && <div className="py-10 grid place-items-center"><Spinner className="!size-9" /></div>}
      <ol className="divide-y divide-white/10 border-y border-white/10">
        {visible?.map((ep) => {
          const isCurrent = saved?.season === ep.season && saved?.episode === ep.episode
          const ok = canPlay(item, ep)
          return (
            <li key={ep.id} className={cx('group flex items-center gap-3 md:gap-5 p-3 md:p-5 rounded-md', ok ? 'cursor-pointer hover:bg-[#333]' : 'opacity-50', isCurrent && 'bg-[#333]')} onClick={() => ok && play(item, ep)} title={ok ? undefined : 'Not available to stream on NetGo'}>
              <span className="hidden sm:block text-2xl text-white/60 w-6 text-center shrink-0">{ep.episode}</span>
              <div className="relative w-32 md:w-[150px] aspect-video rounded overflow-hidden shrink-0 bg-panel-2">
                {ep.still && <img src={ep.still} alt="" loading="lazy" className="size-full object-cover" />}
                {ok && <div className="absolute inset-0 grid place-items-center bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity">
                  <span className="size-10 rounded-full border-2 border-white bg-black/50 grid place-items-center"><Play className="size-5 fill-white" /></span>
                </div>}
                {isCurrent && <div className="absolute bottom-0 inset-x-0 h-1 bg-white/30"><div className="h-full bg-brand" style={{ width: `${(saved.position / saved.duration) * 100}%` }} /></div>}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-3 mb-1">
                  <span className="font-semibold text-[15px] truncate"><span className="sm:hidden">{ep.episode}. </span>{ep.name}</span>
                  <span className="text-sm text-white/80 shrink-0">{ep.runtime ? `${ep.runtime}m` : ''}</span>
                </div>
                <p className="text-sm text-muted line-clamp-2 md:line-clamp-3">{ep.overview || 'No description available.'}</p>
                {!ok && item.playable && <p className="text-xs text-[#777] mt-1 flex items-center gap-1"><Ban className="size-3" /> Not in the NetGo library</p>}
              </div>
              {ok && <button aria-label={`Download episode ${ep.episode}`} title="Download episode" onClick={(e) => { e.stopPropagation(); startDownload(item, ep) }} className="hidden md:grid size-9 place-items-center rounded-full hover:bg-white/10 shrink-0">
                <Download className="size-5 text-white/70" />
              </button>}
            </li>
          )
        })}
      </ol>
      {eps?.length > 10 && (
        <button onClick={() => setShowAll((s) => !s)} className="mx-auto -mt-4 relative flex size-10 rounded-full border-2 border-white/50 bg-[#2a2a2a] items-center justify-center hover:border-white" aria-label={showAll ? 'Show fewer episodes' : 'Show all episodes'}>
          <ChevronDown className={cx('size-5 transition-transform', showAll && 'rotate-180')} />
        </button>
      )}
    </section>
  )
}

function MiniCard({ item, onOpen }) {
  const { inList, toggleList } = useApp()
  const has = inList(item.id)
  return (
    <div className="bg-[#2f2f2f] rounded-md overflow-hidden cursor-pointer group" onClick={() => onOpen(item)}>
      <div className="relative">
        <Artwork item={item} className="aspect-video" titleSize="text-base" />
        <span className="absolute top-2 right-2 text-xs font-semibold bg-black/60 px-1.5 rounded">{fmtRuntime(item.runtime, item)}</span>
      </div>
      <div className="p-3 md:p-4">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 text-sm flex-wrap">
            {matchPct(item) && <span className="text-[#46d369] font-semibold">{matchPct(item)}% Match</span>}
            <MaturityBadge value={item.certification} />
            <span className="text-white/80">{item.year}</span>
          </div>
          <CircleBtn label={has ? 'Remove from My List' : 'Add to My List'} onClick={(e) => { e.stopPropagation(); toggleList(item) }}>
            {has ? <Check className="size-4" /> : <Plus className="size-4" />}
          </CircleBtn>
        </div>
        <p className="text-sm text-muted line-clamp-4">{item.overview}</p>
      </div>
    </div>
  )
}

function TrailerPlayer({ video, item, onClose }) {
  const play = usePlay()
  useEscape(onClose)
  return createPortal(
    <div className="fixed inset-0 z-[140] bg-black/90 grid place-items-center p-4 animate-fade-in" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full max-w-5xl">
        <div className="flex justify-between items-center mb-3">
          <h4 className="font-semibold">{item.title} — {video.name}</h4>
          <button onClick={onClose} aria-label="Close trailer"><X /></button>
        </div>
        {video.demo && canPlay(item) ? (
          <div className="aspect-video relative rounded-lg overflow-hidden">
            <Artwork item={item} className="absolute inset-0" titleSize="text-5xl" />
            <div className="absolute inset-0 grid place-items-center bg-black/30">
              <button onClick={() => { onClose(); play(item) }} className="bg-white text-black font-semibold rounded px-6 py-3 flex items-center gap-2"><Play className="fill-black size-5" /> Play</button>
            </div>
          </div>
        ) : video.demo ? (
          <div className="aspect-video relative rounded-lg overflow-hidden"><Artwork item={item} className="absolute inset-0" titleSize="text-5xl" /><p className="absolute inset-x-0 bottom-6 text-center text-sm text-white/80">Demo title — no trailer video exists.</p></div>
        ) : (
          <iframe className="w-full aspect-video rounded-lg bg-black" src={`https://www.youtube-nocookie.com/embed/${video.key}?autoplay=1&rel=0`} title={video.name}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
        )}
      </div>
    </div>,
    document.body,
  )
}

function DetailsModal({ id, seed, onClose, onOpen }) {
  const { inList, toggleList, progress, startDownload, downloads, openReport, hasReminder, toggleReminder, likes } = useApp()
  const play = usePlay()
  const [item, setItem] = useState(seed)
  const [error, setError] = useState(null)
  const [muted, setMuted] = useState(true)
  const [trailer, setTrailer] = useState(null)
  const [showAllSimilar, setShowAllSimilar] = useState(false)
  const scroller = useRef(null)
  useLockScroll(true)
  useEscape(trailer ? () => {} : onClose)

  useEffect(() => {
    let alive = true
    const p = seed ? getDetails(seed) : getItemById(id)
    p.then((d) => { if (!alive) return; if (!d) setError('This title isn’t available.'); else setItem(d) })
      .catch((e) => alive && setError(e.message))
    return () => { alive = false }
  }, [id]) // eslint-disable-line

  const saved = item && progress[item.id]
  const has = item && inList(item.id)
  const downloaded = item && downloads.some((d) => d.id === item.id)
  const moods = item ? moodsFor(item.genres) : []
  const myRating = item && likes[item.id]?.value

  return createPortal(
    <div ref={scroller} className="fixed inset-0 z-[110] bg-black/70 overflow-y-auto animate-fade-in" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="relative mx-auto my-0 md:my-8 w-full md:w-[min(92vw,880px)] bg-panel md:rounded-lg overflow-hidden shadow-2xl shadow-black animate-pop-in min-h-screen md:min-h-0" role="dialog" aria-modal="true" aria-label={item?.title || 'Details'}>
        <button onClick={onClose} aria-label="Close" className="absolute top-3 right-3 md:top-4 md:right-4 z-20 size-9 rounded-full bg-[#181818] grid place-items-center hover:bg-[#333]">
          <X className="size-5" />
        </button>

        {error && <div className="pt-16"><ErrorState message={error} onRetry={() => location.reload()} /></div>}
        {!item && !error && <div className="h-[70vh] grid place-items-center"><Spinner /></div>}

        {item && (
          <>
            {/* backdrop */}
            <div className="relative aspect-[16/10] md:aspect-video">
              {item.backdrop && <img src={item.backdrop} alt="" className="absolute inset-0 size-full object-cover" />}
              <PreviewVideo item={item} muted={muted} delay={1200} />
              <div className="absolute inset-0 bg-gradient-to-t from-panel via-panel/20 to-transparent" />
              <div className="absolute inset-0 bg-gradient-to-r from-black/50 to-transparent" />
              <div className="absolute left-5 md:left-12 bottom-6 md:bottom-12 right-5 md:right-12">
                {item.logo ? (
                  <img src={item.logo} alt={item.title} className="max-w-[60%] md:max-w-[45%] max-h-28 md:max-h-36 object-contain object-left mb-5 drop-shadow-2xl" />
                ) : (
                  <h2 className={cx(`logo-${item.logoFont || 'black'}`, 'text-4xl md:text-6xl mb-5 max-w-[80%] title-shadow')}>{item.title}</h2>
                )}
                <div className="flex items-center gap-2 md:gap-3">
                  {item.comingSoon ? (
                    <button onClick={() => toggleReminder(item)} className="bg-white text-black font-semibold rounded px-5 md:px-7 h-10 md:h-11 flex items-center gap-2 hover:bg-white/80">
                      {hasReminder(item.id) ? <BellRing className="size-5" /> : <Bell className="size-5" />} {hasReminder(item.id) ? 'Reminder Set' : 'Remind Me'}
                    </button>
                  ) : canPlay(item) ? (
                    <button onClick={() => play(item)} className="bg-white text-black font-semibold rounded px-5 md:px-7 h-10 md:h-11 flex items-center gap-2 hover:bg-white/80">
                      <Play className="size-6 fill-black" /> {saved ? 'Resume' : 'Play'}
                    </button>
                  ) : item.videos?.some((v) => !v.demo) ? (
                    <button onClick={() => setTrailer(item.videos.find((v) => !v.demo))} className="bg-white text-black font-semibold rounded px-5 md:px-7 h-10 md:h-11 flex items-center gap-2 hover:bg-white/80">
                      <Film className="size-5" /> Trailer
                    </button>
                  ) : (
                    <span className="bg-white/20 text-white/80 font-semibold rounded px-5 md:px-7 h-10 md:h-11 flex items-center gap-2 cursor-not-allowed" title="Not in the NetGo library">
                      <Ban className="size-5" /> Not available
                    </span>
                  )}
                  <CircleBtn size="size-10 md:size-11" label={has ? 'Remove from My List' : 'Add to My List'} onClick={() => toggleList(item)}>
                    {has ? <Check className="size-5" /> : <Plus className="size-5" />}
                  </CircleBtn>
                  <RatingButtons item={item} />
                  {!item.comingSoon && canPlay(item) && (
                    <CircleBtn size="size-10 md:size-11" label={downloaded ? 'Downloaded' : 'Download'} active={downloaded} onClick={() => startDownload(item)}>
                      {downloaded ? <Check className="size-5" /> : <Download className="size-5" />}
                    </CircleBtn>
                  )}
{canPlay(item) && (
                  <CircleBtn size="size-10 md:size-11" className="ml-auto" label={muted ? 'Unmute' : 'Mute'} onClick={() => setMuted((m) => !m)}>
                    {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
                  </CircleBtn>
                  )}
                </div>
                {saved && (
                  <div className="mt-4 flex items-center gap-3 text-sm max-w-md">
                    <div className="h-1 flex-1 bg-white/30 rounded"><div className="h-full bg-brand rounded" style={{ width: `${(saved.position / saved.duration) * 100}%` }} /></div>
                    <span className="text-white/80 whitespace-nowrap">{saved.season ? `S${saved.season}:E${saved.episode} · ` : ''}{fmtTime(saved.duration - saved.position)} left</span>
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 md:px-12 pb-12">
              <div className="grid md:grid-cols-[2fr_1fr] gap-6 md:gap-8">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-[15px] text-white/80 mb-2">
                    {matchPct(item) && <span className="text-[#46d369] font-semibold">{matchPct(item)}% Match</span>}
                    <span>{item.comingSoon && item.releaseDate ? `Coming ${new Date(item.releaseDate).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}` : item.year}</span>
                    <span>{fmtRuntime(item.runtime, item)}</span>
                    {canPlay(item) ? (
                      <span className="bg-[#46d369]/15 text-[#46d369] border border-[#46d369]/40 px-1.5 rounded-[3px] text-[10px] font-bold leading-4 uppercase tracking-wide">Free on NetGo</span>
                    ) : item.source !== 'demo' && <span className="border border-white/30 px-1.5 rounded-[3px] text-[10px] font-semibold leading-4 text-white/60">Details only</span>}
                    {item.source === 'demo' && <><HdBadge /><span className="border border-white/40 px-1 rounded-[3px] text-[10px] font-semibold leading-4 text-white/80 flex items-center gap-0.5"><AudioLines className="size-3" />AD</span><Subtitles className="size-4 text-white/70" aria-label="Subtitles available" /></>}
                  </div>
                  <div className="flex items-center gap-2 mb-5 text-sm">
                    <MaturityBadge value={item.certification || 'NR'} />
                    {moods.length > 0 && <span className="text-white/80">{moods.join(', ').toLowerCase()}</span>}
                  </div>
                  {item.tagline && <p className="italic text-white/70 mb-2">“{item.tagline}”</p>}
                  <p className="text-[15px] leading-relaxed text-white/90">{item.overview || 'No synopsis available yet.'}</p>
                </div>
                <div className="text-sm space-y-3 leading-relaxed">
                  {item.cast?.length > 0 && <p><span className="text-[#777]">Cast: </span>{item.cast.slice(0, 4).map((c) => c.name).join(', ')}, <a href="#about" className="italic hover:underline">more</a></p>}
                  <p><span className="text-[#777]">Genres: </span>{item.genres.join(', ') || '—'}</p>
                  {moods.length > 0 && <p><span className="text-[#777]">This {item.mediaType === 'tv' ? 'show' : 'movie'} is: </span>{moods.join(', ')}</p>}
                  <div className="flex items-center gap-2 pt-1">
                    <Star className="size-4 fill-[#f5c518] text-[#f5c518]" />
                    <span className="font-semibold">{item.rating ? item.rating.toFixed(1) : '—'}</span>
                    <span className="text-[#777]">/ 10 · {item.voteCount ? `${item.voteCount.toLocaleString()} ratings` : 'Not yet rated'}</span>
                  </div>
                  {myRating && <p className="text-[#777]">Your rating: <span className="text-white">{['', 'Not for me', 'I like this', 'Love this!'][myRating]}</span></p>}
                </div>
              </div>

              {item.mediaType === 'tv' && <EpisodeList item={item} />}

              {item.collection?.parts?.length > 1 && (
                <section className="mt-10">
                  <h3 className="text-xl md:text-2xl font-semibold mb-1">{item.collection.name}</h3>
                  <p className="text-sm text-muted mb-4">{item.collection.parts.length} titles in this collection</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 md:gap-4">
                    {item.collection.parts.map((p) => <MiniCard key={p.id} item={p} onOpen={onOpen} />)}
                  </div>
                </section>
              )}

              {item.similar?.length > 0 && (
                <section className="mt-10">
                  <h3 className="text-xl md:text-2xl font-semibold mb-4">More Like This</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 md:gap-4">
                    {(showAllSimilar ? item.similar : item.similar.slice(0, 9)).map((s) => <MiniCard key={s.id} item={s} onOpen={onOpen} />)}
                  </div>
                  {item.similar.length > 9 && (
                    <div className="relative mt-2 border-b-2 border-[#404040] h-6">
                      <button onClick={() => setShowAllSimilar((s) => !s)} aria-label={showAllSimilar ? 'Show less' : 'Show more'} className="absolute left-1/2 -translate-x-1/2 top-1 size-10 rounded-full border-2 border-white/50 bg-[#2a2a2a] grid place-items-center hover:border-white">
                        <ChevronDown className={cx('size-5 transition-transform', showAllSimilar && 'rotate-180')} />
                      </button>
                    </div>
                  )}
                </section>
              )}

              <section className="mt-12">
                <h3 className="text-xl md:text-2xl font-semibold mb-4">Trailers &amp; More</h3>
                {item.videos?.length ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 md:gap-4">
                    {item.videos.map((v) => (
                      <button key={v.id} onClick={() => setTrailer(v)} className="text-left group">
                        <div className="relative aspect-video rounded overflow-hidden bg-panel-2">
                          <img src={v.thumb} alt="" loading="lazy" className="size-full object-cover" />
                          <span className="absolute inset-0 grid place-items-center bg-black/20 group-hover:bg-black/40 transition-colors">
                            <span className="size-11 rounded-full border-2 border-white bg-black/40 grid place-items-center"><Play className="size-5 fill-white" /></span>
                          </span>
                        </div>
                        <p className="text-sm mt-2 line-clamp-1 font-medium">{v.name}</p>
                        <p className="text-xs text-muted">{v.type}</p>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted flex items-center gap-2"><Film className="size-4" /> No trailers available yet.</p>
                )}
              </section>

              <section id="about" className="mt-12 text-sm space-y-2.5 leading-relaxed">
                <h3 className="text-xl md:text-2xl mb-4"><span className="font-normal">About </span><span className="font-semibold">{item.title}</span></h3>
                {item.director && <p><span className="text-[#777]">{item.mediaType === 'tv' ? 'Creators' : 'Director'}: </span>{item.director}</p>}
                {item.cast?.length > 0 && (
                  <p><span className="text-[#777]">Cast: </span>{item.cast.map((c, i) => (
                    <span key={c.id}>{i > 0 && ', '}<a className="hover:underline" href={`/search?q=${encodeURIComponent(c.name)}`}>{c.name}</a>{c.character && <span className="text-[#777]"> ({c.character})</span>}</span>
                  ))}</p>
                )}
                {item.writers?.length > 0 && <p><span className="text-[#777]">Writer: </span>{item.writers.join(', ')}</p>}
                <p><span className="text-[#777]">Genres: </span>{item.genres.join(', ')}</p>
                {moods.length > 0 && <p><span className="text-[#777]">This {item.mediaType === 'tv' ? 'show' : 'movie'} is: </span>{moods.join(', ')}</p>}
                <p className="flex items-center gap-2"><span className="text-[#777]">Maturity rating: </span><MaturityBadge value={item.certification || 'NR'} /><span className="text-muted">{item.certification ? 'Suitable per regional rating' : 'Not yet rated'}</span></p>
                {item.license && (
                  <div className="!mt-5 rounded-md border border-white/10 bg-white/[.03] p-3 space-y-1">
                    <p className="flex items-center gap-2 font-semibold"><BadgeCheck className="size-4 text-[#46d369]" /> Licence: {item.license.url ? <a className="underline hover:text-white" href={item.license.url} target="_blank" rel="noreferrer">{item.license.type}</a> : item.license.type}</p>
                    {item.license.attribution && <p className="text-muted">{item.license.attribution}</p>}
                    {item.license.page && <a className="text-muted hover:text-white inline-flex items-center gap-1" href={item.license.page} target="_blank" rel="noreferrer">Source page <ExternalLink className="size-3" /></a>}
                  </div>
                )}
                {item.watchProviders && (
                  <div className="!mt-5">
                    <p className="text-[#777] mb-2">Also available in {item.watchProviders.region} on:</p>
                    <div className="flex flex-wrap gap-2">
                      {[...item.watchProviders.stream, ...item.watchProviders.free, ...item.watchProviders.rent, ...item.watchProviders.buy].filter((p, i, a) => a.findIndex((x) => x.id === p.id) === i).slice(0, 10).map((p) => (
                        <a key={p.id} href={item.watchProviders.link} target="_blank" rel="noreferrer" title={p.name} className="size-9 rounded-md overflow-hidden ring-1 ring-white/10 hover:ring-white/50">{p.logo ? <img src={p.logo} alt={p.name} className="size-full" /> : p.name}</a>
                      ))}
                    </div>
                    <p className="text-[11px] text-[#666] mt-1">Availability data from JustWatch via TMDB.</p>
                  </div>
                )}
                {item.source === 'tmdb' && <p className="text-xs text-[#666] pt-2">Metadata and artwork provided by TMDB.</p>}
                <button onClick={() => openReport({ context: item.title })} className="!mt-6 flex items-center gap-2 text-muted hover:text-white">
                  <Flag className="size-4" /> Report a problem with this title
                </button>
              </section>
            </div>
          </>
        )}
      </div>
      {trailer && item && <TrailerPlayer video={trailer} item={item} onClose={() => setTrailer(null)} />}
    </div>,
    document.body,
  )
}
