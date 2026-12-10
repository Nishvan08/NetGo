import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Search, Bell, ChevronDown, X, Pencil, User, Heart, HelpCircle, LogOut, Download, Flag, Home, Flame, Gamepad2, Smile, Tv, Film, Sparkles, Settings } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { getNewAndPopular } from '../lib/catalog'
import { Avatar, Logo, cx } from './ui'
import { useDetails } from './DetailsModal'

export const NAV = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/shows', label: 'Shows', icon: Tv },
  { to: '/movies', label: 'Movies', icon: Film },
  { to: '/anime', label: 'Anime', icon: Sparkles },
  { to: '/games', label: 'Games', icon: Gamepad2 },
  { to: '/latest', label: 'New & Popular', icon: Flame },
  { to: '/my-netgo', label: 'My NetGo', icon: Smile },
]

function useOutside(ref, onOut, active) {
  useEffect(() => {
    if (!active) return
    const h = (e) => ref.current && !ref.current.contains(e.target) && onOut()
    const k = (e) => e.key === 'Escape' && onOut()
    document.addEventListener('mousedown', h)
    document.addEventListener('keydown', k)
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k) }
  }, [ref, onOut, active])
}

function Dropdown({ open, children, className = '' }) {
  if (!open) return null
  return (
    <div className={cx('absolute top-full mt-3 bg-black/95 border border-white/15 rounded-md shadow-2xl shadow-black/70 animate-pop-in origin-top-right py-2 z-50', className)}>
      <span className="absolute -top-2 right-6 size-0 border-x-8 border-x-transparent border-b-8 border-b-white/80" />
      {children}
    </div>
  )
}

function SearchBox() {
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const onSearchPage = location.pathname === '/search'
  const [open, setOpen] = useState(onSearchPage)
  const [value, setValue] = useState(onSearchPage ? params.get('q') || '' : '')
  const input = useRef(null)
  const prevPath = useRef('/')

  useEffect(() => { if (!onSearchPage) { prevPath.current = location.pathname + location.search; } }, [location, onSearchPage])
  useEffect(() => { if (!onSearchPage && !value) setOpen(false) }, [onSearchPage]) // eslint-disable-line

  // "/" focuses search anywhere
  useEffect(() => {
    const h = (e) => {
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault(); setOpen(true); setTimeout(() => input.current?.focus())
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  const update = (v) => {
    setValue(v)
    if (v.trim()) navigate(`/search?q=${encodeURIComponent(v)}`, { replace: onSearchPage })
    else if (onSearchPage) navigate(prevPath.current || '/', { replace: true })
  }

  return (
    <div className={cx('flex items-center h-9 transition-all duration-300 rounded', open ? 'w-[min(56vw,280px)] bg-black/80 border border-white/70 px-2' : 'w-9')}>
      <button aria-label="Search" onClick={() => { setOpen(true); setTimeout(() => input.current?.focus()) }} className="shrink-0 grid place-items-center size-8">
        <Search className="size-[22px]" />
      </button>
      {open && (
        <>
          <input ref={input} value={value} onChange={(e) => update(e.target.value)} autoFocus
            onBlur={() => !value && setOpen(false)}
            onKeyDown={(e) => e.key === 'Escape' && (update(''), setOpen(false))}
            placeholder="Titles, people, genres" aria-label="Search titles, people, genres"
            className="bg-transparent outline-none focus-visible:outline-none text-sm flex-1 min-w-0 px-1 placeholder:text-white/50" />
          {value && <button aria-label="Clear search" onClick={() => { update(''); input.current?.focus() }}><X className="size-4" /></button>}
        </>
      )}
    </div>
  )
}

function Notifications() {
  const { profile, settings, updateSettings, reminders } = useApp()
  const { open: openDetails } = useDetails()
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState([])
  const ref = useRef(null)
  useOutside(ref, () => setOpen(false), open)

  useEffect(() => {
    let alive = true
    getNewAndPopular(profile).then((d) => {
      if (!alive) return
      const soon = d.soon.slice(0, 3).map((i) => ({ id: 'n-' + i.id, item: i, title: 'Coming Soon', text: `${i.title} arrives ${new Date(i.releaseDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` }))
      const top = d.everyone.slice(0, 4).map((i) => ({ id: 'n-' + i.id, item: i, title: 'New Arrival', text: i.title }))
      setItems([...soon, ...top])
    }).catch(() => {})
    return () => { alive = false }
  }, [profile])

  const unread = items.filter((n) => !settings.readNotifications.includes(n.id)).length
  const markAll = () => updateSettings({ readNotifications: [...new Set([...settings.readNotifications, ...items.map((n) => n.id)])] })

  return (
    <div className="relative" ref={ref}>
      <button aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} onClick={() => setOpen((o) => !o)} className="relative grid place-items-center size-9">
        <Bell className="size-[22px]" />
        {unread > 0 && <span className="absolute top-0.5 right-0 min-w-4 h-4 px-1 rounded-full bg-brand text-[10px] font-bold grid place-items-center">{unread > 9 ? '9+' : unread}</span>}
      </button>
      <Dropdown open={open} className="right-[-48px] sm:right-0 w-[min(92vw,380px)]">
        <div className="flex items-center justify-between px-4 pb-2 border-b border-white/10">
          <span className="font-semibold text-sm">Notifications</span>
          {unread > 0 && <button onClick={markAll} className="text-xs text-muted hover:text-white">Mark all as read</button>}
        </div>
        <div className="max-h-[60vh] overflow-y-auto">
          {reminders.length > 0 && <p className="px-4 pt-3 text-[11px] uppercase tracking-wider text-muted">Your reminders: {reminders.length}</p>}
          {items.length === 0 && <p className="px-4 py-6 text-sm text-muted text-center">You’re all caught up.</p>}
          {items.map((n) => {
            const isUnread = !settings.readNotifications.includes(n.id)
            return (
              <button key={n.id} onClick={() => { updateSettings({ readNotifications: [...settings.readNotifications, n.id] }); setOpen(false); openDetails(n.item) }}
                className="w-full flex gap-3 items-center px-4 py-3 hover:bg-white/5 text-left border-b border-white/5 last:border-0">
                <img src={n.item.backdrop || n.item.poster} alt="" className="w-28 aspect-video object-cover rounded shrink-0" loading="lazy" />
                <span className="min-w-0">
                  <span className="block text-[13px] text-white/90">{n.title}</span>
                  <span className="block text-sm text-muted line-clamp-2">{n.text}</span>
                </span>
                {isUnread && <span className="size-2 rounded-full bg-brand shrink-0 ml-auto" />}
              </button>
            )
          })}
        </div>
      </Dropdown>
    </div>
  )
}

function ProfileMenu() {
  const { profile, profiles, selectProfile, signOutProfile, openReport } = useApp()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const navigate = useNavigate()
  useOutside(ref, () => setOpen(false), open)
  const go = (to) => { setOpen(false); navigate(to) }

  const Item = ({ icon: Icon, children, onClick }) => (
    <button onClick={onClick} className="w-full flex items-center gap-3 px-4 py-2 text-[13px] text-white/90 hover:underline text-left">
      <Icon className="size-5 text-muted" /> {children}
    </button>
  )

  return (
    <div className="relative" ref={ref} onMouseEnter={() => window.matchMedia('(hover:hover)').matches && setOpen(true)} onMouseLeave={() => window.matchMedia('(hover:hover)').matches && setOpen(false)}>
      <button onClick={() => setOpen((o) => !o)} aria-label="Account menu" aria-expanded={open} className="flex items-center gap-1.5 py-2">
        <Avatar avatar={profile.avatar} className="size-8" rounded="rounded" />
        <ChevronDown className={cx('size-4 transition-transform hidden sm:block', open && 'rotate-180')} />
      </button>
      <Dropdown open={open} className="right-0 w-60 !mt-0">
        {profiles.filter((p) => p.id !== profile.id).map((p) => (
          <button key={p.id} onClick={() => { setOpen(false); selectProfile(p.id); navigate('/') }} className="w-full flex items-center gap-3 px-4 py-1.5 text-[13px] hover:underline">
            <Avatar avatar={p.avatar} className="size-8" /> {p.name}
          </button>
        ))}
        <Item icon={Pencil} onClick={() => { setOpen(false); signOutProfile() }}>Manage Profiles</Item>
        <Item icon={User} onClick={() => go('/account')}>Account Settings</Item>
        <Item icon={Heart} onClick={() => go('/favorites')}>Favorites</Item>
        <Item icon={Download} onClick={() => go('/downloads')}>Downloads</Item>
        <Item icon={HelpCircle} onClick={() => go('/help')}>Help Center</Item>
        <Item icon={Flag} onClick={() => { setOpen(false); openReport({ context: 'General' }) }}>Report an Issue</Item>
        <div className="border-t border-white/15 mt-2 pt-2">
          <button onClick={() => { setOpen(false); signOutProfile() }} className="w-full flex items-center justify-center gap-2 py-2 text-[13px] hover:underline">
            <LogOut className="size-4" /> Switch profile
          </button>
        </div>
      </Dropdown>
    </div>
  )
}

function MoreMenu({ label = 'More', items }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const location = useLocation()
  useOutside(ref, () => setOpen(false), open)
  useEffect(() => setOpen(false), [location.pathname])
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className={cx('px-3 py-1.5 rounded-full text-sm transition-colors flex items-center gap-1', open ? 'bg-white/15 text-white' : 'text-white/80 hover:text-white')}>
        {label} {label !== 'More' && <ChevronDown className="size-4" />}
      </button>
      <Dropdown open={open} className="left-0 w-56">
        {items.map(({ to, label: l, icon: Icon, onClick }) => (
          to ? (
            <NavLink key={l} to={to} end className={({ isActive }) => cx('flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-white/5', isActive ? 'font-semibold text-white' : 'text-white/80')}>
              <Icon className="size-4 text-muted" /> {l}
            </NavLink>
          ) : (
            <button key={l} onClick={() => { setOpen(false); onClick() }} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-white/5 text-white/80">
              <Icon className="size-4 text-muted" /> {l}
            </button>
          )
        ))}
      </Dropdown>
    </div>
  )
}

export default function Navbar() {
  const { profile, openReport } = useApp()
  const [scrolled, setScrolled] = useState(false)
  const location = useLocation()
  useEffect(() => {
    const h = () => setScrolled(window.scrollY > 10)
    h()
    window.addEventListener('scroll', h, { passive: true })
    return () => window.removeEventListener('scroll', h)
  }, [])

  const more = [
    { to: '/downloads', label: 'Downloads', icon: Download },
    { to: '/favorites', label: 'Favorites', icon: Heart },
    { to: '/account', label: 'Account Settings', icon: Settings },
    { to: '/help', label: 'Help Center', icon: HelpCircle },
    { label: 'Report an Issue', icon: Flag, onClick: () => openReport({ context: 'General' }) },
  ]
  const current = NAV.find((n) => (n.end ? location.pathname === n.to : location.pathname.startsWith(n.to)))

  return (
    <>
      <header className={cx('fixed top-0 inset-x-0 z-50 transition-colors duration-300', scrolled ? 'bg-ink/[.97] shadow-lg shadow-black/30' : 'bg-gradient-to-b from-black/80 to-transparent')}>
        <nav className="flex items-center h-14 md:h-[68px] px-4 md:px-8 gap-3 md:gap-6" aria-label="Main">
          <Link to="/" aria-label="NetGo home" className="shrink-0"><Logo className="text-[28px] md:text-[32px]" /></Link>

          {/* desktop links */}
          <ul className="hidden lg:flex items-center gap-1">
            {NAV.map((n) => (
              <li key={n.to}>
                <NavLink to={n.to} end={n.end} className={({ isActive }) => cx('px-3 py-1.5 rounded-full text-sm transition-colors whitespace-nowrap', isActive ? 'bg-white/15 text-white font-semibold' : 'text-white/80 hover:text-white')}>
                  {n.label}
                </NavLink>
              </li>
            ))}
            <li><MoreMenu items={more} /></li>
          </ul>

          {/* tablet/mobile browse menu */}
          <div className="lg:hidden hidden sm:block">
            <MoreMenu label={current?.label || 'Browse'} items={[...NAV, ...more]} />
          </div>

          <div className="ml-auto flex items-center gap-2 md:gap-4">
            <SearchBox />
            {profile.kids && <span className="hidden md:inline text-xs font-bold tracking-wide px-2 py-1 rounded bg-white/10">KIDS</span>}
            <Notifications />
            <ProfileMenu />
          </div>
        </nav>
      </header>

      {/* mobile bottom tab bar */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-50 bg-black/95 border-t border-white/10 grid grid-cols-5 pb-[env(safe-area-inset-bottom)]" aria-label="Mobile">
        {[NAV[0], NAV[1], NAV[5], NAV[4], NAV[6]].map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cx('flex flex-col items-center gap-0.5 py-2 text-[10px]', isActive ? 'text-white' : 'text-white/55')}>
            <n.icon className="size-5" />
            {n.label === 'New & Popular' ? 'New & Hot' : n.label}
          </NavLink>
        ))}
      </nav>
    </>
  )
}
