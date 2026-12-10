import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cx } from './ui'

/** Horizontally scrollable carousel with Netflix-style paging arrows and page indicator. */
export default function Row({ title, subtitle, children, action, className = '' }) {
  const track = useRef(null)
  const [state, setState] = useState({ canLeft: false, canRight: false, page: 0, pages: 1 })

  const measure = () => {
    const el = track.current
    if (!el) return
    const pages = Math.max(1, Math.ceil(el.scrollWidth / el.clientWidth - 0.05))
    setState({
      canLeft: el.scrollLeft > 4,
      canRight: el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
      page: Math.round(el.scrollLeft / el.clientWidth),
      pages,
    })
  }

  useEffect(() => {
    measure()
    const ro = new ResizeObserver(measure)
    track.current && ro.observe(track.current)
    return () => ro.disconnect()
  }, [children])

  const scroll = (dir) => {
    const el = track.current
    if (!el) return
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4
    if (dir > 0 && atEnd) return el.scrollTo({ left: 0, behavior: 'smooth' })
    el.scrollBy({ left: dir * (el.clientWidth - 48), behavior: 'smooth' })
  }

  return (
    <section className={cx('relative group/row mb-6 md:mb-10', className)} aria-label={title}>
      <div className="flex items-end justify-between px-4 md:px-8 mb-2 md:mb-3 gap-4">
        <div className="min-w-0">
          <h2 className="text-lg md:text-[22px] font-bold tracking-tight text-[#e5e5e5]">{title}</h2>
          {subtitle && <p className="text-xs text-muted mt-0.5">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-4">
          {action}
          {state.pages > 1 && (
            <div className="hidden md:flex gap-0.5 opacity-0 group-hover/row:opacity-100 transition-opacity" aria-hidden>
              {Array.from({ length: state.pages }).map((_, i) => (
                <span key={i} className={cx('h-0.5 w-3', i === state.page ? 'bg-white/90' : 'bg-white/25')} />
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="relative">
        <button aria-label={`Scroll ${title} left`} onClick={() => scroll(-1)}
          className={cx('absolute left-0 top-0 bottom-0 z-10 w-8 md:w-12 bg-black/50 hover:bg-black/70 hidden sm:grid place-items-center transition-opacity opacity-0 group-hover/row:opacity-100 rounded-r', !state.canLeft && '!hidden')}>
          <ChevronLeft className="size-8 md:size-10 transition-transform hover:scale-125" />
        </button>
        <div ref={track} onScroll={measure} className="flex gap-1.5 md:gap-2 overflow-x-auto no-scrollbar scroll-smooth snap-x snap-mandatory px-4 md:px-8 scroll-px-4 md:scroll-px-8 py-1">
          {children}
        </div>
        <button aria-label={`Scroll ${title} right`} onClick={() => scroll(1)}
          className={cx('absolute right-0 top-0 bottom-0 z-10 w-8 md:w-12 bg-black/50 hover:bg-black/70 hidden sm:grid place-items-center transition-opacity opacity-0 group-hover/row:opacity-100 rounded-l', state.pages <= 1 && '!hidden')}>
          <ChevronRight className="size-8 md:size-10 transition-transform hover:scale-125" />
        </button>
      </div>
    </section>
  )
}
