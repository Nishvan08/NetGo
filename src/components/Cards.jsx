import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Play, Plus, Check, ChevronDown, ThumbsUp, Heart, ThumbsDown, X, Bell, BellRing } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useDetails, usePlay, canPlay } from './DetailsModal'
import { Artwork, CircleBtn, HdBadge, MaturityBadge, cx, fmtRuntime, fmtTime, matchPct } from './ui'

// ── hover preview (single shared popup) ─────────────────────────────────────
const HoverCtx = createContext(null)
const canHover = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches

export function HoverPreviewProvider({ children }) {
  const [state, setState] = useState(null) // { item, rect, extra }
  const timer = useRef(null)
  const show = useCallback((item, el, extra) => {
    if (!canHover()) return
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setState({ item, rect: el.getBoundingClientRect(), extra }), 520)
  }, [])
  const cancel = useCallback(() => clearTimeout(timer.current), [])
  const hide = useCallback(() => { clearTimeout(timer.current); setState(null) }, [])

  useEffect(() => {
    if (!state) return
    const close = () => setState(null)
    window.addEventListener('scroll', close, { passive: true })
    window.addEventListener('resize', close)
    return () => { window.removeEventListener('scroll', close); window.removeEventListener('resize', close) }
  }, [state])

  return (
    <HoverCtx.Provider value={{ show, cancel, hide }}>
      {children}
      {state && <HoverPopup {...state} onClose={hide} />}
    </HoverCtx.Provider>
  )
}
export const useHover = () => useContext(HoverCtx)

function HoverPopup({ item, rect, extra, onClose }) {
  const { inList, toggleList, likes, rate, progress } = useApp()
  const { open } = useDetails()
  const play = usePlay()
  const width = Math.max(rect.width * 1.5, 320)
  const left = Math.min(Math.max(rect.left + rect.width / 2 - width / 2, 12), window.innerWidth - width - 12)
  const artH = (width * 9) / 16
  const top = Math.max(rect.top + rect.height / 2 - artH / 2 - 10, 64)
  const has = inList(item.id)
  const liked = likes[item.id]?.value
  const saved = progress[item.id]

  return createPortal(
    <div onMouseLeave={onClose} style={{ left, top, width }}
      className="fixed z-[90] bg-panel rounded-md overflow-hidden shadow-[0_10px_40px_rgba(0,0,0,.85)] animate-pop-in origin-center">
      <button className="block w-full" onClick={() => { onClose(); open(item) }} aria-label={`More info on ${item.title}`}>
        <Artwork item={item} className="aspect-video" titleSize="text-2xl" />
      </button>
      {saved && <div className="h-1 bg-white/20"><div className="h-full bg-brand" style={{ width: `${(saved.position / saved.duration) * 100}%` }} /></div>}
      <div className="p-4 space-y-3">
        <div className="flex items-center gap-2">
          {item.comingSoon ? (
            <ReminderButton item={item} compact />
          ) : canPlay(item) ? (
            <button onClick={() => { onClose(); play(item) }} aria-label={`Play ${item.title}`} className="size-9 rounded-full bg-white grid place-items-center hover:bg-white/80">
              <Play className="size-4 fill-black text-black ml-0.5" />
            </button>
          ) : null}
          <CircleBtn label={has ? 'Remove from My List' : 'Add to My List'} onClick={() => toggleList(item)}>{has ? <Check className="size-4" /> : <Plus className="size-4" />}</CircleBtn>
          <CircleBtn label={liked === 2 ? 'Rated: I like this' : 'I like this'} active={liked === 2} onClick={() => rate(item, 2)}><ThumbsUp className={cx('size-4', liked === 2 && 'fill-white')} /></CircleBtn>
          <CircleBtn label="Love this" active={liked === 3} onClick={() => rate(item, 3)}><Heart className={cx('size-4', liked === 3 && 'fill-white')} /></CircleBtn>
          <CircleBtn label="More info" className="ml-auto" onClick={() => { onClose(); open(item) }}><ChevronDown className="size-5" /></CircleBtn>
        </div>
        <div className="flex items-center flex-wrap gap-2 text-[13px] text-white/85">
          {matchPct(item) && <span className="text-[#46d369] font-semibold">{matchPct(item)}% Match</span>}
          <MaturityBadge value={item.certification} />
          <span>{item.year}</span>
          <span>{extra?.episodeLabel || fmtRuntime(item.runtime, item)}</span>
          {canPlay(item) ? <span className="text-[#46d369] border border-[#46d369]/50 px-1 rounded-[3px] text-[10px] font-bold leading-4">FREE</span> : item.source === 'demo' ? <HdBadge /> : null}
        </div>
        <ul className="flex flex-wrap items-center text-[13px] text-white/90">
          {item.genres.slice(0, 3).map((g, i) => (
            <li key={g} className="flex items-center">{i > 0 && <span className="mx-1.5 text-white/40">•</span>}{g}</li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  )
}

export function ReminderButton({ item, compact }) {
  const { hasReminder, toggleReminder } = useApp()
  const on = hasReminder(item.id)
  if (compact) return (
    <CircleBtn label={on ? 'Reminder set' : 'Remind me'} active={on} onClick={() => toggleReminder(item)}>
      {on ? <BellRing className="size-4" /> : <Bell className="size-4" />}
    </CircleBtn>
  )
  return (
    <button onClick={() => toggleReminder(item)} className="flex flex-col items-center gap-1 text-[11px] text-white/80 hover:text-white">
      {on ? <BellRing className="size-6" /> : <Bell className="size-6" />}
      {on ? 'Reminder Set' : 'Remind Me'}
    </button>
  )
}

// ── cards ───────────────────────────────────────────────────────────────────
function useCardHandlers(item, extra) {
  const hover = useHover()
  const { open } = useDetails()
  const ref = useRef(null)
  return {
    ref,
    onMouseEnter: () => hover.show(item, ref.current, extra),
    onMouseLeave: () => hover.cancel(),
    onClick: () => { hover.hide(); open(item) },
    onKeyDown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open(item)),
    role: 'button',
    tabIndex: 0,
    'aria-label': item.title,
  }
}

export const STANDARD_W = 'w-[46%] sm:w-[31.5%] md:w-[23.6%] lg:w-[19%] xl:w-[15.8%]'

export function TitleCard({ item, topRank }) {
  const h = useCardHandlers(item)
  return (
    <div {...h} className={cx('relative shrink-0 snap-start cursor-pointer rounded-md overflow-hidden group outline-none focus-visible:ring-2 ring-white', STANDARD_W)}>
      <Artwork item={item} className="aspect-video rounded-md transition-transform duration-300 group-hover:scale-[1.03]" titleSize="text-lg md:text-xl" titleClass={item.recentlyAdded ? 'bottom-6' : undefined} />
      {topRank && (
        <span className="absolute top-0 right-1.5 bg-brand text-[8px] font-black leading-[9px] px-1 py-0.5 rounded-b-sm text-center">TOP<br /><span className="text-[11px]">10</span></span>
      )}
      {item.recentlyAdded && (
        <span className="absolute bottom-0 left-1/2 -translate-x-1/2 bg-brand text-[10px] md:text-[11px] font-semibold px-2 py-0.5 rounded-t-sm whitespace-nowrap">Recently added</span>
      )}
    </div>
  )
}

export function ContinueCard({ entry }) {
  const { removeProgress } = useApp()
  const play = usePlay()
  const { item } = entry
  const label = entry.season ? `S${entry.season}:E${entry.episode}${entry.episodeName ? ` “${entry.episodeName}”` : ''}` : `${fmtTime(entry.duration - entry.position)} left`
  const h = useCardHandlers(item, { episodeLabel: label })
  return (
    <div className={cx('relative shrink-0 snap-start group', STANDARD_W)}>
      <div {...h} onClick={() => play(item, entry.season ? { season: entry.season, episode: entry.episode } : undefined)}
        className="relative cursor-pointer rounded-t-md overflow-hidden outline-none focus-visible:ring-2 ring-white">
        <Artwork item={item} className="aspect-video" titleSize="text-lg" />
        <span className="absolute inset-0 grid place-items-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/30">
          <span className="size-12 rounded-full border-2 border-white bg-black/50 grid place-items-center"><Play className="size-6 fill-white ml-0.5" /></span>
        </span>
      </div>
      <div className="h-[3px] bg-[#4d4d4d]"><div className="h-full bg-brand" style={{ width: `${Math.min(100, (entry.position / entry.duration) * 100)}%` }} /></div>
      <div className="flex items-center justify-between gap-2 bg-panel rounded-b-md px-2.5 py-2 text-xs">
        <span className="truncate text-white/80">{label}</span>
        <button onClick={() => removeProgress(item.id)} aria-label={`Remove ${item.title} from Continue Watching`} title="Remove from row" className="text-muted hover:text-white shrink-0"><X className="size-4" /></button>
      </div>
    </div>
  )
}

export function Top10Card({ item, rank }) {
  const h = useCardHandlers(item)
  return (
    <div {...h} className="relative shrink-0 snap-start cursor-pointer flex items-end w-[52%] sm:w-[34%] md:w-[24%] lg:w-[19%] xl:w-[15.8%] aspect-[1.4/1] outline-none group focus-visible:ring-2 ring-white rounded">
      <span className={cx('rank-num absolute left-0 bottom-[-2%] select-none pointer-events-none', rank === 10 ? 'text-[clamp(90px,12vw,170px)] tracking-[-0.12em]' : 'text-[clamp(110px,15vw,210px)]')} aria-hidden>{rank}</span>
      <div className={cx('relative ml-auto h-full aspect-[2/3] rounded-sm overflow-hidden shadow-[-6px_0_16px_rgba(0,0,0,.6)] transition-transform duration-300 group-hover:scale-[1.04]')}>
        <Artwork item={item} kind="poster" className="size-full" titleSize="text-base" />
      </div>
      <span className="sr-only">Number {rank}</span>
    </div>
  )
}

export function PosterCard({ item }) {
  const h = useCardHandlers(item)
  const date = item.releaseDate && new Date(item.releaseDate)
  return (
    <div className="shrink-0 snap-start w-[34%] sm:w-[23%] md:w-[17%] lg:w-[13.6%] xl:w-[11.6%]">
      <div {...h} className="relative cursor-pointer rounded-md overflow-hidden group outline-none focus-visible:ring-2 ring-white">
        <Artwork item={item} kind="poster" className="aspect-[2/3] transition-transform duration-300 group-hover:scale-[1.04]" titleSize="text-lg" />
        {item.comingSoon && date && (
          <span className="absolute top-2 left-2 bg-black/75 text-[11px] font-semibold px-2 py-1 rounded">
            {date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
          </span>
        )}
      </div>
      {item.comingSoon && (
        <div className="flex items-center justify-between mt-2 gap-2">
          <span className="text-xs text-muted truncate">{item.genres.slice(0, 2).join(' • ')}</span>
          <ReminderButton item={item} compact />
        </div>
      )}
    </div>
  )
}
