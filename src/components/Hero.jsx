import { useState } from 'react'
import { Play, Info, Plus, Check, Volume2, VolumeX, Film } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useDetails, usePlay, canPlay } from './DetailsModal'
import PreviewVideo from './PreviewVideo'
import { cx, fmtRuntime } from './ui'

export function HeroSkeleton() {
  return <div className="mx-3 md:mx-8 mt-16 md:mt-[76px] mb-6 rounded-xl md:rounded-2xl skeleton h-[62vh] md:h-[78vh] max-h-[820px]" />
}

export default function Hero({ item }) {
  const { inList, toggleList, progress } = useApp()
  const { open } = useDetails()
  const play = usePlay()
  const [muted, setMuted] = useState(true)
  const [playing, setPlaying] = useState(false)
  if (!item) return null
  const has = inList(item.id)
  const meta = [item.mediaType === 'tv' ? (item.isAnime ? 'Anime' : 'Series') : 'Film', ...item.genres.filter((g) => g !== 'Anime').slice(0, 2), item.year, item.mediaType === 'movie' ? (item.runtime ? `${item.runtime} min` : null) : fmtRuntime(null, item), item.certification].filter(Boolean)

  return (
    <section className="relative mx-3 md:mx-8 mt-16 md:mt-[76px] mb-6 md:mb-10 rounded-xl md:rounded-2xl overflow-hidden h-[62vh] md:h-[78vh] min-h-[420px] max-h-[820px] bg-panel-2 animate-fade-in" aria-label="Featured">
      {item.backdrop && <img src={item.backdrop} alt="" className="absolute inset-0 size-full object-cover" fetchPriority="high" />}
      <PreviewVideo key={item.id} item={item} muted={muted} delay={2500} startAt={45} onPlaying={() => setPlaying(true)} />
      <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/35 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/80 to-transparent" />

      <div className="absolute left-5 md:left-10 right-5 bottom-8 md:bottom-12 max-w-[min(560px,90%)]">
        {item.logo ? (
          <img src={item.logo} alt={item.title} className={cx('max-h-24 md:max-h-40 max-w-[85%] object-contain object-left mb-4 drop-shadow-[0_4px_20px_rgba(0,0,0,.6)] transition-transform duration-700 origin-bottom-left', playing && 'scale-90')} />
        ) : (
          <h1 className={cx(`logo-${item.logoFont || 'black'}`, 'text-5xl md:text-7xl mb-4 title-shadow transition-transform duration-700 origin-bottom-left', playing && 'scale-90')}>{item.title}</h1>
        )}
        <ul className="flex flex-wrap items-center text-xs md:text-sm text-white/90 font-medium mb-2.5">
          {meta.map((m, i) => (
            <li key={i} className="flex items-center">{i > 0 && <span className="mx-1.5 text-white/60">•</span>}{m}</li>
          ))}
        </ul>
        <p className={cx('text-sm md:text-[15px] leading-snug text-white/90 title-shadow transition-all duration-700', playing ? 'line-clamp-2' : 'line-clamp-3 md:line-clamp-5')}>{item.overview}</p>
        <div className="flex items-center gap-2.5 md:gap-3 mt-4 md:mt-5">
          {canPlay(item) ? (
            <button onClick={() => play(item)} className="flex items-center gap-2 bg-white text-black font-semibold rounded-full pl-4 pr-6 h-10 md:h-11 hover:bg-white/80 transition-colors">
              <Play className="size-6 fill-black" /> {progress[item.id] ? 'Resume' : 'Play'}
            </button>
          ) : (
            <button onClick={() => open(item)} className="flex items-center gap-2 bg-white text-black font-semibold rounded-full pl-4 pr-6 h-10 md:h-11 hover:bg-white/80 transition-colors">
              <Film className="size-5" /> Trailers &amp; Info
            </button>
          )}
          {canPlay(item) && <button onClick={() => open(item)} className="flex items-center gap-2 bg-[#6d6d6eb3] text-white font-semibold rounded-full pl-3.5 pr-5 h-10 md:h-11 hover:bg-[#6d6d6e66] transition-colors">
            <Info className="size-6" /> Info
          </button>}
          <button onClick={() => toggleList(item)} aria-label={has ? 'Remove from My List' : 'Add to My List'} title={has ? 'Remove from My List' : 'Add to My List'}
            className="size-10 md:size-11 rounded-full border-2 border-white/60 bg-black/30 grid place-items-center hover:border-white">
            {has ? <Check className="size-5" /> : <Plus className="size-5" />}
          </button>
        </div>
      </div>

      <div className="absolute right-0 bottom-8 md:bottom-12 hidden sm:flex items-center gap-3">
        {playing && (
          <button onClick={() => setMuted((m) => !m)} aria-label={muted ? 'Unmute preview' : 'Mute preview'} className="size-9 md:size-10 rounded-full border border-white/70 grid place-items-center hover:bg-white/10">
            {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
          </button>
        )}
        {item.certification && (
          <span className="bg-black/40 border-l-[3px] border-white/80 pl-3 pr-8 md:pr-12 py-1.5 text-sm md:text-[15px]">{item.certification}</span>
        )}
      </div>
    </section>
  )
}
