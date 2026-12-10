import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { load, save, session, clearAll } from '../lib/storage'
import { getPlayback } from '../lib/api'
import { persist } from '../lib/sync'

const AppCtx = createContext(null)
export const useApp = () => useContext(AppCtx)

export const AVATARS = [
  { id: 'red', bg: '#e50914', face: 'smile' },
  { id: 'blue', bg: '#2f6fed', face: 'smile' },
  { id: 'green', bg: '#25a55f', face: 'smile' },
  { id: 'yellow', bg: '#f5b50a', face: 'wink' },
  { id: 'purple', bg: '#8b3fd9', face: 'cool' },
  { id: 'teal', bg: '#0f9fa8', face: 'wink' },
  { id: 'pink', bg: '#e2459a', face: 'smile' },
  { id: 'orange', bg: '#f06a1d', face: 'cool' },
  { id: 'kids', bg: 'kids', face: 'kids' },
]

const DEFAULT_PROFILES = [
  { id: 'p1', name: 'Person 1', avatar: 'red', kids: false, maturity: 18, language: 'English' },
  { id: 'p2', name: 'Person 2', avatar: 'blue', kids: false, maturity: 18, language: 'English' },
  { id: 'p3', name: 'Person 3', avatar: 'green', kids: false, maturity: 18, language: 'English' },
  { id: 'kids', name: 'Kids', avatar: 'kids', kids: true, maturity: 7, language: 'English' },
]

const DEFAULT_SETTINGS = {
  email: 'member@netgo.example',
  phone: '',
  plan: 'premium',
  memberSince: new Date().toISOString().slice(0, 10),
  autoplayNext: true,
  autoplayPreviews: true,
  quality: 'auto',
  subtitleLang: 'off',
  subtitleSize: 'medium',
  subtitleBg: true,
  downloadQuality: 'standard',
  readNotifications: [],
}

const EMPTY_DATA = { myList: [], progress: {}, history: [], likes: {}, downloads: [], reminders: [], searches: [] }

/** Minimal copy of an item that we persist (so My List works offline / across sources). */
export function snapshot(item) {
  const keys = ['id', 'source', 'mediaType', 'tmdbId', 'title', 'poster', 'backdrop', 'logo', 'year', 'rating', 'genres',
    'certification', 'runtime', 'seasons', 'isAnime', 'logoFont', 'overview', 'releaseDate', 'comingSoon', 'playable', 'free']
  return Object.fromEntries(keys.filter((k) => item[k] !== undefined).map((k) => [k, item[k]]))
}

export function AppProvider({ children }) {
  const [profiles, setProfiles] = useState(() => load('profiles', DEFAULT_PROFILES))
  const [activeId, setActiveId] = useState(() => (session.get('chosen') ? load('active', null) : null))
  const [lastId] = useState(() => load('active', null))
  const [settings, setSettings] = useState(() => ({ ...DEFAULT_SETTINGS, ...load('settings', {}) }))
  const [data, setData] = useState(() => (activeId ? { ...EMPTY_DATA, ...load(`data:${activeId}`, {}) } : EMPTY_DATA))
  const [reports, setReports] = useState(() => load('reports', []))
  const [toasts, setToasts] = useState([])
  const [reportOpen, setReportOpen] = useState(null) // null | { context?: string }
  const toastId = useRef(0)

  useEffect(() => persist('profiles', profiles), [profiles])
  useEffect(() => save('settings', settings), [settings])
  useEffect(() => { if (activeId) persist('data', data, activeId) }, [data, activeId])

  const profile = profiles.find((p) => p.id === activeId) || null

  const toast = useCallback((message, opts = {}) => {
    const id = ++toastId.current
    setToasts((t) => [...t, { id, message, ...opts }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), opts.duration || 2800)
  }, [])

  // ── profiles ──
  const selectProfile = useCallback((id) => {
    save('active', id)
    session.set('chosen', '1')
    setData({ ...EMPTY_DATA, ...load(`data:${id}`, {}) })
    setActiveId(id)
  }, [])
  const signOutProfile = useCallback(() => { session.del('chosen'); setActiveId(null) }, [])
  const addProfile = useCallback((p) => {
    const id = 'p' + Date.now().toString(36)
    setProfiles((ps) => [...ps, { maturity: p.kids ? 7 : 18, language: 'English', ...p, id }])
    return id
  }, [])
  const updateProfile = useCallback((id, patch) => setProfiles((ps) => ps.map((p) => (p.id === id ? { ...p, ...patch } : p))), [])
  const deleteProfile = useCallback((id) => {
    setProfiles((ps) => ps.filter((p) => p.id !== id))
    localStorage.removeItem(`netgo:data:${id}`)
    if (id === activeId) signOutProfile()
  }, [activeId, signOutProfile])

  // ── My List ──
  const inList = useCallback((id) => data.myList.some((i) => i.id === id), [data.myList])
  const toggleList = useCallback((item) => {
    const has = data.myList.some((i) => i.id === item.id)
    setData((d) => ({ ...d, myList: has ? d.myList.filter((i) => i.id !== item.id) : [{ ...snapshot(item), addedAt: Date.now() }, ...d.myList] }))
    toast(has ? `Removed “${item.title}” from My List` : `Added “${item.title}” to My List`, { icon: has ? 'check' : 'plus' })
  }, [data.myList, toast])

  // ── ratings: 1 = not for me, 2 = like, 3 = love ──
  const rate = useCallback((item, value) => {
    setData((d) => {
      const likes = { ...d.likes }
      if (likes[item.id]?.value === value) delete likes[item.id]
      else likes[item.id] = { value, item: snapshot(item), at: Date.now() }
      return { ...d, likes }
    })
  }, [])

  // ── continue watching ──
  const saveProgress = useCallback((item, position, duration, ep) => {
    if (!duration || !isFinite(duration)) return
    setData((d) => {
      const progress = { ...d.progress }
      const pct = position / duration
      const finished = pct > 0.95
      if (finished && !ep?.hasNext) delete progress[item.id]
      else progress[item.id] = { item: snapshot(item), position, duration, season: ep?.season, episode: ep?.episode, episodeName: ep?.name, at: Date.now() }
      // Recently Watched: one entry per title, newest first
      const entry = { id: item.id, item: snapshot(item), season: ep?.season, episode: ep?.episode, episodeName: ep?.name, position, duration, finished, at: Date.now() }
      const history = [entry, ...(d.history || []).filter((h) => h.id !== item.id)].slice(0, 60)
      return { ...d, progress, history }
    })
  }, [])
  const removeProgress = useCallback((id) => setData((d) => { const p = { ...d.progress }; delete p[id]; return { ...d, progress: p } }), [])
  const removeHistory = useCallback((id) => setData((d) => ({ ...d, history: (d.history || []).filter((h) => h.id !== id) })), [])
  const continueWatching = useMemo(() => Object.values(data.progress).sort((a, b) => b.at - a.at), [data.progress])

  // ── downloads: openly licensed library titles can be saved as the original file from its source ──
  const startDownload = useCallback(async (item, ep) => {
    const id = ep ? `${item.id}-s${ep.season}e${ep.episode}` : item.id
    try {
      const pb = await getPlayback(item.id, ep ? { season: ep.season, episode: ep.episode } : {})
      const files = [...pb.sources].sort((a, b) => (a.height || 0) - (b.height || 0))
      const pick = settings.downloadQuality === 'higher'
        ? [...files].reverse().find((f) => (f.height || 0) <= 1080) || files.at(-1)
        : files.find((f) => (f.height || 0) >= 360) || files[0]
      if (!pick) throw new Error('No downloadable file')
      const a = document.createElement('a')
      a.href = pick.url; a.target = '_blank'; a.rel = 'noopener'; a.download = ''
      document.body.appendChild(a); a.click(); a.remove()
      const entry = { id, item: snapshot(item), episode: ep || null, sizeMb: pick.bytes ? Math.round(pick.bytes / 1048576) : null, quality: pick.label, url: pick.url, license: pb.license, progress: 100, status: 'done', at: Date.now() }
      setData((d) => ({ ...d, downloads: [entry, ...d.downloads.filter((x) => x.id !== id)] }))
      toast(`Downloading “${ep ? `${item.title} E${ep.episode}` : item.title}” (${pick.label}) from ${pb.license.provider === 'commons' ? 'Wikimedia Commons' : 'the Internet Archive'}`, { icon: 'download', duration: 4000 })
    } catch (e) {
      toast(e.code === 'NOT_IN_LIBRARY' ? 'Only titles in the NetGo library can be downloaded.' : `Download failed: ${e.message}`, { icon: 'error' })
    }
  }, [settings.downloadQuality, toast])
  const updateDownload = useCallback((id, patch) => setData((d) => ({ ...d, downloads: d.downloads.map((x) => (x.id === id ? { ...x, ...patch } : x)) })), [])
  const deleteDownload = useCallback((id) => setData((d) => ({ ...d, downloads: d.downloads.filter((x) => x.id !== id) })), [])

  // ── reminders (Notify Me / Remind Me) ──
  const hasReminder = useCallback((id) => data.reminders.some((r) => r.id === id), [data.reminders])
  const toggleReminder = useCallback((item) => {
    const has = data.reminders.some((r) => r.id === item.id)
    setData((d) => ({ ...d, reminders: has ? d.reminders.filter((r) => r.id !== item.id) : [...d.reminders, { ...snapshot(item), at: Date.now() }] }))
    toast(has ? 'Reminder removed' : `We’ll remind you when “${item.title}” arrives`, { icon: 'bell' })
  }, [data.reminders, toast])

  const addSearch = useCallback((q) => setData((d) => ({ ...d, searches: [q, ...d.searches.filter((s) => s !== q)].slice(0, 8) })), [])
  const clearSearches = useCallback(() => setData((d) => ({ ...d, searches: [] })), [])

  const updateSettings = useCallback((patch) => setSettings((s) => ({ ...s, ...patch })), [])
  const clearHistory = useCallback(() => { setData((d) => ({ ...d, progress: {}, history: [] })); toast('Viewing activity cleared') }, [toast])
  const resetEverything = useCallback(() => { clearAll(); session.del('chosen'); location.href = '/' }, [])

  const submitReport = useCallback((report) => {
    const entry = { id: 'R' + Date.now().toString(36).toUpperCase(), status: 'Received', at: Date.now(), ...report }
    const next = [entry, ...reports]
    try {
      save('reports', next)
    } catch {
      // Attachment too large for local storage: keep the report but drop the image.
      next[0] = { ...entry, screenshot: null, screenshotDropped: true }
      save('reports', next)
    }
    setReports(next)
    return next[0]
  }, [reports])

  const value = {
    profiles, profile, lastId, selectProfile, signOutProfile, addProfile, updateProfile, deleteProfile,
    myList: data.myList, inList, toggleList,
    likes: data.likes, rate,
    progress: data.progress, continueWatching, saveProgress, removeProgress, history: data.history || [], removeHistory,
    downloads: data.downloads, startDownload, updateDownload, deleteDownload,
    reminders: data.reminders, hasReminder, toggleReminder,
    searches: data.searches, addSearch, clearSearches,
    settings, updateSettings, clearHistory, resetEverything,
    reports, submitReport, reportOpen, openReport: (ctx = {}) => setReportOpen(ctx), closeReport: () => setReportOpen(null),
    toasts, toast,
  }
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>
}
