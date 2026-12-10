import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Plus, Download, Bell, Info, AlertTriangle, ImageOff } from 'lucide-react'
import { AVATARS, useApp } from '../context/AppContext'

export const cx = (...c) => c.filter(Boolean).join(' ')

export function Logo({ className = '' }) {
  return (
    <span className={cx('font-display text-brand select-none tracking-[0.04em] leading-none', className)} aria-label="NetGo">
      NETGO
    </span>
  )
}

export function Face({ face }) {
  if (face === 'kids') {
    return (
      <svg viewBox="0 0 100 100" className="size-full" aria-hidden>
        {['#ff3b5c', '#ff8a1f', '#ffd21f', '#22c55e', '#3b82f6', '#a855f7'].map((c, i) => (
          <rect key={c} x={i * 16.7} y="0" width="17" height="100" fill={c} />
        ))}
        <rect x="14" y="33" width="72" height="34" rx="10" fill="#fff" />
        <text x="50" y="59" textAnchor="middle" fontFamily="Inter,Arial" fontWeight="900" fontSize="25" fill="#e50914">kids</text>
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 100 100" className="size-full" aria-hidden>
      {face === 'cool' ? (
        <rect x="22" y="34" width="56" height="12" rx="6" fill="#fff" />
      ) : (
        <>
          <circle cx="32" cy="40" r="5.5" fill="#fff" />
          {face === 'wink' ? <rect x="62" y="38" width="13" height="4.5" rx="2.2" fill="#fff" /> : <circle cx="68" cy="40" r="5.5" fill="#fff" />}
        </>
      )}
      <path d="M26 60 Q50 80 74 60" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" />
    </svg>
  )
}

export function Avatar({ avatar, className = 'size-8', rounded = 'rounded' }) {
  const a = AVATARS.find((x) => x.id === avatar) || AVATARS[0]
  return (
    <div
      className={cx('overflow-hidden shrink-0 grid place-items-center', rounded, className)}
      style={{ background: a.bg === 'kids' ? '#111' : `linear-gradient(160deg, ${a.bg}, ${a.bg}dd)` }}
    >
      <Face face={a.face} />
    </div>
  )
}

export function Spinner({ className = '' }) {
  return <div className={cx('brand-spinner', className)} role="status" aria-label="Loading" />
}

export function PageLoader() {
  return (
    <div className="min-h-[70vh] grid place-items-center">
      <Spinner />
    </div>
  )
}

export function SkeletonRow({ kind = 'standard' }) {
  return (
    <div className="px-4 md:px-8 mb-8">
      <div className="skeleton h-5 w-48 rounded mb-3" />
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className={cx('skeleton shrink-0 rounded-md', kind === 'poster' ? 'w-[150px] aspect-[2/3]' : 'w-[46%] sm:w-[31%] md:w-[23.5%] lg:w-[19%] aspect-video')} />
        ))}
      </div>
    </div>
  )
}

export function EmptyState({ icon: Icon = Info, title, children, action }) {
  return (
    <div className="flex flex-col items-center text-center py-16 px-6 animate-fade-in">
      <div className="size-16 rounded-full bg-white/5 grid place-items-center mb-5">
        <Icon className="size-7 text-muted" />
      </div>
      <h3 className="text-xl font-semibold mb-2">{title}</h3>
      {children && <div className="text-muted max-w-md text-sm leading-relaxed">{children}</div>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}

export function ErrorState({ message, onRetry }) {
  return (
    <EmptyState icon={AlertTriangle} title="Something went wrong" action={onRetry && (
      <button onClick={onRetry} className="bg-white text-black font-semibold rounded px-5 py-2 hover:bg-white/80">Try again</button>
    )}>
      {message || 'We couldn’t load this right now. Check your connection and try again.'}
    </EmptyState>
  )
}

/** Image with graceful fallback and NetGo's title treatment when no logo art exists. */
export function Artwork({ item, kind = 'backdrop', className = '', showTitle = true, titleSize = 'text-xl', sizes, titleClass, eager }) {
  const [failed, setFailed] = useState(false)
  const src = kind === 'poster' ? item.poster || item.backdrop : item.backdrop || item.poster
  const overlayTitle = showTitle && (item.source === 'demo' || kind !== 'poster')
  return (
    <div className={cx('relative overflow-hidden bg-panel-2', className)}>
      {src && !failed ? (
        <img src={src} alt={item.title} loading={eager ? 'eager' : 'lazy'} decoding="async" sizes={sizes} onError={() => setFailed(true)}
          className="absolute inset-0 size-full object-cover" draggable={false} />
      ) : (
        <div className="absolute inset-0 grid place-items-center bg-gradient-to-br from-[#2a2a2a] to-[#121212]">
          <ImageOff className="size-6 text-white/25" />
        </div>
      )}
      {overlayTitle && (
        <>
          <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
          <div className={cx('absolute left-0 right-0 px-3 title-shadow', titleClass || (kind === 'poster' ? 'bottom-4 text-center' : 'bottom-2.5'))}>
            {item.logo && kind !== 'poster' ? (
              <img src={item.logo} alt="" className="max-h-10 max-w-[70%] object-contain object-left" />
            ) : (
              <div className={cx(`logo-${item.logoFont || 'black'}`, titleSize, 'line-clamp-2')}>{item.title}</div>
            )}
          </div>
        </>
      )}
    </div>
  )
}

export function MaturityBadge({ value, className = '' }) {
  if (!value) return null
  return <span className={cx('border border-white/40 px-1.5 py-px text-[11px] leading-4 rounded-sm text-white/90 whitespace-nowrap', className)}>{value}</span>
}

export function HdBadge() {
  return <span className="border border-white/40 px-1 rounded-[3px] text-[10px] font-semibold leading-4 text-white/80">HD</span>
}

export const fmtRuntime = (m, item) => {
  if (item?.mediaType === 'tv') return item.seasons ? `${item.seasons} Season${item.seasons > 1 ? 's' : ''}` : 'Series'
  if (!m) return ''
  const h = Math.floor(m / 60)
  return h ? `${h}h ${m % 60}m` : `${m}m`
}
export const matchPct = (item) => (item.rating ? Math.min(99, Math.round(item.rating * 10 + 6)) : null)
export const fmtTime = (s) => {
  if (!isFinite(s)) return '0:00'
  s = Math.max(0, Math.floor(s))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60
  return (h ? `${h}:${String(m).padStart(2, '0')}` : m) + ':' + String(sec).padStart(2, '0')
}

const TOAST_ICONS = { check: Check, plus: Plus, download: Download, bell: Bell, info: Info, error: AlertTriangle }
export function Toasts() {
  const { toasts } = useApp()
  return createPortal(
    <div className="fixed bottom-20 md:bottom-8 left-1/2 -translate-x-1/2 z-[200] flex flex-col items-center gap-2 pointer-events-none">
      {toasts.map((t) => {
        const Icon = TOAST_ICONS[t.icon] || Check
        return (
          <div key={t.id} role="status" className="animate-slide-up flex items-center gap-3 bg-[#2b2b2b] text-sm px-4 py-3 rounded-md shadow-2xl shadow-black/60 border border-white/10 max-w-[90vw]">
            <Icon className={cx('size-4 shrink-0', t.icon === 'error' ? 'text-brand' : 'text-white')} />
            <span>{t.message}</span>
          </div>
        )
      })}
    </div>,
    document.body,
  )
}

export function useLockScroll(active) {
  useEffect(() => {
    if (!active) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [active])
}

export function useEscape(fn, active = true) {
  useEffect(() => {
    if (!active) return
    const h = (e) => e.key === 'Escape' && fn()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [fn, active])
}

export function CircleBtn({ children, label, onClick, active, className = '', size = 'size-9' }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick}
      className={cx(size, 'shrink-0 rounded-full border-2 grid place-items-center transition-colors',
        active ? 'border-white bg-white/10' : 'border-white/50 bg-black/40 hover:border-white', className)}>
      {children}
    </button>
  )
}
