import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Hls from 'hls.js'
import {
  ArrowLeft, Play, Pause, RotateCcw, RotateCw, Volume2, Volume1, VolumeX, Maximize, Minimize, Subtitles, Settings,
  SkipForward, ListVideo, Flag, Check, X, AlertTriangle, Gauge, ChevronRight, Upload, Info, Ban,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { getItemById, getSeason, getDetails } from '../lib/catalog'
import { getPlayback } from '../lib/api'
import { Spinner, cx, fmtTime } from '../components/ui'

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2]
const ERROR_TITLES = {
  NOT_IN_LIBRARY: 'Not available on NetGo',
  NOT_PUBLISHED: 'Not available yet',
  RIGHTS_PENDING: 'Not available yet',
  EPISODE_NOT_IN_LIBRARY: 'Episode not available',
  SOURCE_UNAVAILABLE: 'Video temporarily unavailable',
  OFFLINE: 'Server unreachable',
}

/** Pick the starting rendition for progressive files based on the quality setting and screen. */
function pickSource(sources, pref) {
  if (!sources.length) return null
  const byH = [...sources].sort((a, b) => (a.height || 0) - (b.height || 0))
  if (pref === 'low') return byH.find((s) => (s.height || 0) >= 360) || byH[0]
  if (pref === 'high') return byH[byH.length - 1]
  const target = Math.min(1080, Math.round((window.screen?.height || 1080) * Math.min(window.devicePixelRatio || 1, 2)) * 0.75)
  return byH.find((s) => (s.height || 0) >= target) || byH[byH.length - 1]
}

function IconBtn({ label, onClick, children, className = '', active }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick}
      className={cx('grid place-items-center size-10 md:size-12 rounded-full transition-transform hover:scale-110', active && 'text-brand', className)}>
      {children}
    </button>
  )
}

function Panel({ title, onClose, children, className = '' }) {
  return (
    <div className={cx('absolute bottom-28 md:bottom-32 right-3 md:right-8 bg-[#262626]/[.97] rounded-md shadow-2xl shadow-black/70 animate-pop-in origin-bottom-right overflow-hidden z-30', className)}
      onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between px-5 pt-4 pb-2">
        <h3 className="text-lg md:text-xl font-semibold">{title}</h3>
        <button onClick={onClose} aria-label="Close panel" className="text-muted hover:text-white"><X className="size-5" /></button>
      </div>
      {children}
    </div>
  )
}

export default function Watch() {
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { settings, progress, saveProgress, openReport, toast } = useApp()

  const season = params.get('s') ? Number(params.get('s')) : undefined
  const episode = params.get('e') ? Number(params.get('e')) : undefined

  const [item, setItem] = useState(location.state?.item?.detailed ? location.state.item : null)
  const [loadError, setLoadError] = useState(null)
  const [episodes, setEpisodes] = useState([])
  const [panelSeason, setPanelSeason] = useState(season || 1)
  const [panelEpisodes, setPanelEpisodes] = useState([])

  const video = useRef(null)
  const wrap = useRef(null)
  const hlsRef = useRef(null)
  const hideTimer = useRef(null)
  const lastSave = useRef(0)

  const [playing, setPlaying] = useState(false)
  const [waiting, setWaiting] = useState(true)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [buffered, setBuffered] = useState(0)
  const [volume, setVolume] = useState(() => Number(localStorage.getItem('netgo:volume') ?? 1))
  const [muted, setMuted] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [showUI, setShowUI] = useState(true)
  const [panel, setPanel] = useState(null) // 'episodes' | 'subs' | 'settings'
  const [levels, setLevels] = useState([])
  const [level, setLevel] = useState(-1)
  const [autoLevel, setAutoLevel] = useState(null)
  const [speed, setSpeed] = useState(1)
  const [tracks, setTracks] = useState([])
  const [activeTrack, setActiveTrack] = useState(-1)
  const [error, setError] = useState(null)
  const [ended, setEnded] = useState(false)
  const [countdown, setCountdown] = useState(null)
  const [hover, setHover] = useState(null) // { x, t }
  const [flash, setFlash] = useState(null) // center feedback icon
  const [retryKey, setRetryKey] = useState(0)
  const [pb, setPb] = useState(null) // playback descriptor from /api/play
  const [pbError, setPbError] = useState(null)
  const [fileSrc, setFileSrc] = useState(null) // current progressive rendition
  const [audioTracks, setAudioTracks] = useState([])
  const [audioTrack, setAudioTrack] = useState(0)

  // ── load title ──
  useEffect(() => {
    let alive = true
    if (item?.id === id && item.detailed) return
    const p = location.state?.item ? getDetails(location.state.item) : getItemById(id)
    p.then((d) => { if (alive && d) setItem((cur) => ({ ...cur, ...d })) })
      .catch(() => { /* metadata is optional: the playback response carries the essentials */ })
    return () => { alive = false }
  }, [id]) // eslint-disable-line

  // ── resolve playback (rights-cleared library media only) ──
  useEffect(() => {
    let alive = true
    setPb(null); setPbError(null)
    getPlayback(id, { season, episode })
      .then((d) => {
        if (!alive) return
        setPb(d)
        setItem((cur) => (cur ? { ...d.item, ...cur, playable: true, license: d.license, playableEpisodes: d.item.playableEpisodes, libraryEpisodes: d.item.libraryEpisodes } : d.item))
        // series opened without an episode: the server chose the first available one
        if (d.episode && (d.episode.season !== season || d.episode.episode !== episode)) {
          setParams({ s: d.episode.season, e: d.episode.episode }, { replace: true, state: location.state })
        }
      })
      .catch((e) => alive && setPbError({ message: e.message, code: e.code }))
    return () => { alive = false }
  }, [id, season, episode, retryKey]) // eslint-disable-line

  const isTv = item?.mediaType === 'tv'
  useEffect(() => {
    if (!isTv || !season) return
    let alive = true
    getSeason(item, season).then((e) => alive && setEpisodes(e)).catch(() => {})
    setPanelSeason(season)
    return () => { alive = false }
  }, [item, season, isTv])
  useEffect(() => {
    if (!isTv) return
    if (panelSeason === season) { setPanelEpisodes(episodes); return }
    getSeason(item, panelSeason).then(setPanelEpisodes).catch(() => setPanelEpisodes([]))
  }, [panelSeason, episodes, item, season, isTv])

  const currentEp = episodes.find((e) => e.episode === episode) || (pb?.episode && { ...pb.episode, overview: pb.episode.overview })
  const nextEp = pb?.next || null // the server only offers episodes that are actually playable

  // ── attach stream ──
  const stream = useMemo(() => {
    if (!pb || pb.type === 'embed') return null
    if (pb.type === 'hls') return { type: 'hls', url: pb.sources[0]?.url }
    const v = document.createElement('video')
    const supported = pb.sources.filter((s) => v.canPlayType(s.mime))
    return { type: 'file', sources: supported, initial: pickSource(supported, settings.quality) }
  }, [pb]) // eslint-disable-line

  useEffect(() => {
    const v = video.current
    if (!stream || !v) return
    setError(null); setEnded(false); setCountdown(null); setWaiting(true); setLevels([]); setLevel(-1); setTime(0); setDuration(0); setAudioTracks([]); setAudioTrack(0)
    const saved = progress[item.id]
    const resumeAt = saved && saved.season === season && saved.episode === episode && saved.position < saved.duration * 0.95 ? saved.position : 0

    const onReady = () => {
      if (resumeAt > 5) { v.currentTime = resumeAt; toast(`Resuming from ${fmtTime(resumeAt)}`, { icon: 'info', duration: 2000 }) }
      v.play().catch(() => setPlaying(false))
    }

    if (stream.type === 'hls' && Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true, capLevelToPlayerSize: false, startLevel: -1 })
      hlsRef.current = hls
      hls.loadSource(stream.url)
      hls.attachMedia(v)
      hls.on(Hls.Events.MANIFEST_PARSED, (_, data) => {
        const ls = data.levels.map((l, i) => ({ index: i, height: l.height, bitrate: l.bitrate })).filter((l) => l.height)
        setLevels(ls)
        if (settings.quality !== 'auto' && ls.length) {
          const sorted = [...ls].sort((a, b) => a.height - b.height)
          const pick = settings.quality === 'low' ? sorted[0] : sorted[sorted.length - 1]
          hls.currentLevel = pick.index; setLevel(pick.index)
        }
        onReady()
      })
      hls.on(Hls.Events.LEVEL_SWITCHED, (_, d) => setAutoLevel(hls.levels[d.level]?.height || null))
      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, (_, d) => { setAudioTracks(d.audioTracks.map((t, i) => ({ i, label: t.name || t.lang || `Track ${i + 1}`, lang: t.lang }))); setAudioTrack(hls.audioTrack) })
      hls.on(Hls.Events.ERROR, (_, d) => {
        if (!d.fatal) return
        if (d.type === Hls.ErrorTypes.NETWORK_ERROR && !hls.__retried) { hls.__retried = true; hls.startLoad(); return }
        if (d.type === Hls.ErrorTypes.MEDIA_ERROR && !hls.__recovered) { hls.__recovered = true; hls.recoverMediaError(); return }
        setError(d.details || 'Playback error')
      })
    } else if (stream.type === 'hls' && v.canPlayType('application/vnd.apple.mpegurl')) {
      v.src = stream.url; v.addEventListener('loadedmetadata', onReady, { once: true })
    } else if (stream.type === 'file') {
      if (!stream.initial) { setError('This browser can’t play any of the available video formats (WebM/MP4). Try a recent Chrome, Edge, Firefox or Safari.'); return }
      setFileSrc(stream.initial)
      v.src = stream.initial.url; v.addEventListener('loadedmetadata', onReady, { once: true })
    } else {
      setError('This browser can’t play HLS streams.')
    }
    return () => {
      if (v.duration && v.currentTime > 3) saveProgress(item, v.currentTime, v.duration, { season, episode, name: currentEpRef.current?.name, hasNext: !!nextEpRef.current })
      hlsRef.current?.destroy(); hlsRef.current = null
      v.removeAttribute('src'); v.load()
    }
  }, [stream, retryKey]) // eslint-disable-line

  // refs so the cleanup above sees fresh values
  const currentEpRef = useRef(); currentEpRef.current = currentEp
  const nextEpRef = useRef(); nextEpRef.current = nextEp

  const refreshTracks = useCallback(() => {
    const v = video.current
    if (!v) return
    const list = [...v.textTracks].map((t, i) => ({ i, label: t.label || t.language || `Track ${i + 1}`, lang: t.language, mode: t.mode })).filter((t) => v.textTracks[t.i].kind !== 'metadata')
    setTracks(list)
    const showing = list.find((t) => t.mode === 'showing')
    setActiveTrack(showing ? showing.i : -1)
  }, [])

  useEffect(() => {
    const v = video.current
    if (!v) return
    const h = () => refreshTracks()
    v.textTracks.addEventListener('addtrack', h)
    v.textTracks.addEventListener('change', h)
    return () => { v.textTracks.removeEventListener('addtrack', h); v.textTracks.removeEventListener('change', h) }
  }, [refreshTracks])

  const selectTrack = useCallback((idx) => {
    const v = video.current
    if (hlsRef.current && hlsRef.current.subtitleTracks?.length) {
      const label = idx >= 0 ? v.textTracks[idx]?.label : null
      const hIdx = hlsRef.current.subtitleTracks.findIndex((t) => t.name === label)
      hlsRef.current.subtitleTrack = hIdx
    }
    ;[...v.textTracks].forEach((t, i) => { t.mode = i === idx ? 'showing' : 'disabled' })
    setActiveTrack(idx)
    refreshTracks()
  }, [refreshTracks])

  // apply default subtitle language once tracks exist
  const appliedDefault = useRef(false)
  useEffect(() => {
    if (appliedDefault.current || !tracks.length || settings.subtitleLang === 'off') return
    const t = tracks.find((x) => x.lang?.startsWith(settings.subtitleLang))
    if (t) { appliedDefault.current = true; selectTrack(t.i) }
  }, [tracks, settings.subtitleLang, selectTrack])

  const loadVtt = (file) => {
    if (!file) return
    if (!/\.vtt$/i.test(file.name)) { toast('Please choose a WebVTT (.vtt) subtitle file', { icon: 'error' }); return }
    const v = video.current
    const el = document.createElement('track')
    el.kind = 'subtitles'; el.label = file.name.replace(/\.vtt$/i, ''); el.srclang = 'xx'; el.src = URL.createObjectURL(file)
    v.appendChild(el)
    el.addEventListener('load', () => refreshTracks())
    setTimeout(() => { selectTrack(v.textTracks.length - 1) }, 50)
    toast(`Loaded subtitles “${el.label}”`)
  }

  // ── video events ──
  useEffect(() => {
    const v = video.current
    if (!v) return
    v.volume = volume
    const on = {
      play: () => setPlaying(true),
      pause: () => setPlaying(false),
      waiting: () => setWaiting(true),
      playing: () => setWaiting(false),
      canplay: () => setWaiting(false),
      loadedmetadata: () => {
        setDuration(v.duration); refreshTracks()
        // progressive files: native audio tracks (only exposed by some browsers)
        if (!hlsRef.current && v.audioTracks?.length > 1) setAudioTracks([...v.audioTracks].map((t, i) => ({ i, label: t.label || t.language || `Track ${i + 1}`, lang: t.language })))
      },
      durationchange: () => setDuration(v.duration),
      timeupdate: () => {
        setTime(v.currentTime)
        if (v.buffered.length) setBuffered(v.buffered.end(v.buffered.length - 1))
        if (Date.now() - lastSave.current > 5000 && v.currentTime > 3) {
          lastSave.current = Date.now()
          saveProgress(item, v.currentTime, v.duration, { season, episode, name: currentEpRef.current?.name, hasNext: !!nextEpRef.current })
        }
      },
      ended: () => { setEnded(true); setShowUI(true); saveProgress(item, v.duration, v.duration, { season, episode, hasNext: !!nextEpRef.current }) },
      volumechange: () => { setMuted(v.muted); setVolume(v.volume); localStorage.setItem('netgo:volume', v.volume) },
      error: () => !hlsRef.current && setError(v.error?.message || 'This video could not be loaded.'),
    }
    Object.entries(on).forEach(([k, f]) => v.addEventListener(k, f))
    return () => Object.entries(on).forEach(([k, f]) => v.removeEventListener(k, f))
  }, [item, season, episode]) // eslint-disable-line

  // ── next-episode countdown ──
  useEffect(() => {
    if (!ended || !nextEp) return
    if (!settings.autoplayNext) return
    setCountdown(8)
  }, [ended, nextEp, settings.autoplayNext])
  useEffect(() => {
    if (countdown == null) return
    if (countdown <= 0) { goEpisode(nextEp); return }
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [countdown]) // eslint-disable-line

  const goEpisode = useCallback((ep) => {
    if (!ep) return
    setPanel(null); setCountdown(null); appliedDefault.current = false
    setParams({ s: ep.season, e: ep.episode }, { replace: true, state: location.state })
  }, [setParams, location.state])

  // ── controls ──
  const poke = useCallback(() => {
    setShowUI(true)
    clearTimeout(hideTimer.current)
    hideTimer.current = setTimeout(() => { if (!video.current?.paused && !panelRef.current) setShowUI(false) }, 3200)
  }, [])
  const panelRef = useRef(null)
  panelRef.current = panel
  useEffect(() => { if (panel) { setShowUI(true); clearTimeout(hideTimer.current) } else poke() }, [panel]) // eslint-disable-line
  useEffect(() => { poke(); return () => clearTimeout(hideTimer.current) }, [poke])
  useEffect(() => { if (!playing) setShowUI(true); else poke() }, [playing, poke])

  const doFlash = (icon) => { setFlash({ icon, k: Date.now() }); }
  const togglePlay = useCallback(() => {
    const v = video.current
    if (!v) return
    if (ended) { v.currentTime = 0; setEnded(false); setCountdown(null) }
    if (v.paused) { v.play().catch(() => {}); doFlash('play') } else { v.pause(); doFlash('pause') }
  }, [ended])
  const seekBy = useCallback((s) => { const v = video.current; if (v) { v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + s)); doFlash(s > 0 ? 'fwd' : 'back'); poke() } }, [poke])
  const setVol = useCallback((val) => { const v = video.current; if (!v) return; v.volume = Math.max(0, Math.min(1, val)); v.muted = v.volume === 0 }, [])
  const toggleMute = useCallback(() => { const v = video.current; if (!v) return; v.muted = !v.muted; if (!v.muted && v.volume === 0) v.volume = 0.5 }, [])
  const toggleFs = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen()
    else wrap.current?.requestFullscreen?.().catch(() => toast('Fullscreen isn’t available here', { icon: 'error' }))
  }, [toast])
  useEffect(() => {
    const h = () => setFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', h)
    return () => document.removeEventListener('fullscreenchange', h)
  }, [])

  const exit = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen()
    if (window.history.length > 1 && location.key !== 'default') navigate(-1)
    else navigate('/')
  }, [navigate, location.key])

  // keyboard shortcuts
  useEffect(() => {
    const h = (e) => {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return
      const k = e.key.toLowerCase()
      const map = {
        ' ': togglePlay, k: togglePlay, arrowleft: () => seekBy(-10), arrowright: () => seekBy(10), j: () => seekBy(-10), l: () => seekBy(10),
        arrowup: () => setVol((video.current?.volume || 0) + 0.1), arrowdown: () => setVol((video.current?.volume || 0) - 0.1),
        m: toggleMute, f: toggleFs, n: () => nextEp && goEpisode(nextEp),
        c: () => { const first = tracks[0]; if (activeTrack >= 0) selectTrack(-1); else if (first) selectTrack(first.i) },
        escape: () => (panel ? setPanel(null) : !document.fullscreenElement && exit()),
      }
      if (map[k]) { e.preventDefault(); map[k](); poke() }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [togglePlay, seekBy, setVol, toggleMute, toggleFs, nextEp, goEpisode, tracks, activeTrack, selectTrack, panel, exit, poke])

  useEffect(() => { if (video.current) video.current.playbackRate = speed }, [speed])

  const setFileQuality = (src) => {
    const v = video.current
    if (!v || !src || src.url === fileSrc?.url) return
    const t = v.currentTime, paused = v.paused, rate = v.playbackRate
    setFileSrc(src); setWaiting(true)
    v.src = src.url
    v.addEventListener('loadedmetadata', () => { v.currentTime = t; v.playbackRate = rate; if (!paused) v.play().catch(() => {}) }, { once: true })
    toast(`Quality: ${src.label}`, { icon: 'info', duration: 1500 })
  }
  const selectAudio = (i) => {
    if (hlsRef.current) hlsRef.current.audioTrack = i
    else if (video.current?.audioTracks) [...video.current.audioTracks].forEach((t, k) => { t.enabled = k === i })
    setAudioTrack(i)
  }
  const inIntro = pb?.intro && time >= pb.intro.start && time < pb.intro.end - 1
  const inCredits = nextEp && pb?.creditsStart && time >= pb.creditsStart && !ended

  const setQuality = (idx) => {
    if (!hlsRef.current) return
    hlsRef.current.currentLevel = idx
    setLevel(idx)
    toast(idx === -1 ? 'Quality: Auto' : `Quality: ${hlsRef.current.levels[idx]?.height}p`, { icon: 'info', duration: 1500 })
  }

  // seek bar
  const bar = useRef(null)
  const dragging = useRef(false)
  const posToTime = (clientX) => {
    const r = bar.current.getBoundingClientRect()
    return Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * (duration || 0)
  }
  const onBarDown = (e) => {
    dragging.current = true
    e.currentTarget.setPointerCapture(e.pointerId)
    const t = posToTime(e.clientX); setTime(t); video.current.currentTime = t
  }
  const onBarMove = (e) => {
    const r = bar.current.getBoundingClientRect()
    setHover({ x: Math.max(0, Math.min(r.width, e.clientX - r.left)), t: posToTime(e.clientX) })
    if (dragging.current) { const t = posToTime(e.clientX); setTime(t); video.current.currentTime = t }
  }

  if (pbError) {
    return (
      <div className="fixed inset-0 bg-black grid place-items-center text-center p-6">
        <div className="max-w-md">
          {pbError.code === 'NOT_IN_LIBRARY' || pbError.code === 'EPISODE_NOT_IN_LIBRARY' ? <Ban className="size-12 text-white/70 mx-auto mb-4" /> : <AlertTriangle className="size-12 text-brand mx-auto mb-4" />}
          <p className="text-xl font-semibold mb-2">{ERROR_TITLES[pbError.code] || 'We can’t play this title right now'}</p>
          <p className="text-muted mb-6">{pbError.message}</p>
          <div className="flex gap-3 justify-center">
            {['SOURCE_UNAVAILABLE', 'OFFLINE'].includes(pbError.code) || !pbError.code ? <button onClick={() => setRetryKey((k) => k + 1)} className="bg-white text-black font-semibold rounded px-5 py-2.5">Try again</button> : null}
            <button onClick={() => navigate(`/?title=${encodeURIComponent(id)}`, { replace: true })} className={cx('rounded px-5 py-2.5', pbError.code === 'NOT_IN_LIBRARY' ? 'bg-white text-black font-semibold' : 'border border-white/40')}>See details</button>
            <button onClick={exit} className="px-5 py-2.5 text-muted hover:text-white">Back</button>
          </div>
        </div>
      </div>
    )
  }

  if (pb?.type === 'embed') {
    // Authorised embed (provider's own player). NetGo can't control it, so only Back is shown.
    return (
      <div className="fixed inset-0 bg-black z-[60]">
        <iframe src={pb.embedUrl} title={item?.title} className="absolute inset-0 size-full" allow="autoplay; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
        <div className="absolute top-0 left-0 p-3 md:p-6"><IconBtn label="Back" onClick={exit}><ArrowLeft className="size-7 md:size-8" /></IconBtn></div>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="fixed inset-0 bg-black grid place-items-center text-center p-6">
        <div>
          <AlertTriangle className="size-12 text-brand mx-auto mb-4" />
          <p className="text-xl font-semibold mb-2">We can’t play this title right now</p>
          <p className="text-muted mb-6">{loadError}</p>
          <button onClick={() => navigate('/')} className="bg-white text-black font-semibold rounded px-6 py-2.5">Back to Home</button>
        </div>
      </div>
    )
  }

  const pct = duration ? (time / duration) * 100 : 0
  const bufPct = duration ? (buffered / duration) * 100 : 0
  const VolIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2
  const subtitleClass = cx(`cue-${settings.subtitleSize}`, settings.subtitleBg && 'cue-bg')
  // one entry per resolution (keep the highest bitrate rendition of each)
  const sortedLevels = [...levels].sort((a, b) => b.height - a.height || b.bitrate - a.bitrate)
    .filter((l, i, arr) => arr.findIndex((x) => x.height === l.height) === i)

  return (
    <div ref={wrap} className={cx('fixed inset-0 bg-black z-[60] select-none', !showUI && 'cursor-none', subtitleClass)}
      onMouseMove={poke} onTouchStart={poke}>
      <video ref={video} className="absolute inset-0 size-full object-contain" playsInline preload="auto"
        onClick={() => (panel ? setPanel(null) : window.matchMedia('(hover:hover)').matches ? togglePlay() : setShowUI((s) => !s))}
        onDoubleClick={toggleFs}>
        {pb?.subtitles.map((t) => <track key={t.id} kind="subtitles" src={t.src} srcLang={t.lang} label={t.label} />)}
      </video>

      {/* skip intro / next episode during credits */}
      {(inIntro || inCredits) && !error && (
        <div className={cx('absolute right-4 md:right-10 z-30 transition-all', showUI ? 'bottom-32 md:bottom-36' : 'bottom-10 md:bottom-14')}>
          {inIntro ? (
            <button onClick={() => { video.current.currentTime = pb.intro.end; setTime(pb.intro.end); poke() }} className="bg-black/60 border-2 border-white/80 rounded px-5 py-2.5 font-semibold hover:bg-white hover:text-black transition-colors">Skip Intro</button>
          ) : (
            <button onClick={() => goEpisode(nextEp)} className="bg-white text-black rounded px-5 py-2.5 font-semibold flex items-center gap-2 hover:bg-white/80"><Play className="size-5 fill-black" /> Next Episode</button>
          )}
        </div>
      )}

      {/* buffering */}
      {(waiting || !pb) && !error && !ended && (
        <div className="absolute inset-0 grid place-items-center pointer-events-none"><Spinner className="!size-16" /></div>
      )}

      {/* center feedback */}
      {flash && (
        <div key={flash.k} className="absolute inset-0 grid place-items-center pointer-events-none">
          <div className="size-20 rounded-full bg-black/50 grid place-items-center animate-[pop-in_.25s_ease-out_both] [animation-fill-mode:both]" onAnimationEnd={() => setTimeout(() => setFlash(null), 250)}>
            {flash.icon === 'play' && <Play className="size-9 fill-white" />}
            {flash.icon === 'pause' && <Pause className="size-9 fill-white" />}
            {flash.icon === 'fwd' && <RotateCw className="size-9" />}
            {flash.icon === 'back' && <RotateCcw className="size-9" />}
          </div>
        </div>
      )}

      {/* error */}
      {error && (
        <div className="absolute inset-0 bg-black/85 grid place-items-center text-center p-6 z-40">
          <div>
            <AlertTriangle className="size-12 text-brand mx-auto mb-4" />
            <p className="text-xl font-semibold mb-1">Playback error</p>
            <p className="text-muted mb-1 text-sm">Something went wrong while playing this video.</p>
            <p className="text-xs text-[#666] mb-6 font-mono">{error}</p>
            <div className="flex gap-3 justify-center">
              <button onClick={() => setRetryKey((k) => k + 1)} className="bg-white text-black font-semibold rounded px-5 py-2.5">Try again</button>
              <button onClick={() => openReport({ context: `${item?.title} – playback` })} className="border border-white/40 rounded px-5 py-2.5 flex items-center gap-2"><Flag className="size-4" /> Report</button>
              <button onClick={exit} className="px-5 py-2.5 text-muted hover:text-white">Back</button>
            </div>
          </div>
        </div>
      )}

      {/* end screen / next episode */}
      {ended && !error && (
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-black/30 z-30 flex items-end p-6 md:p-14 animate-fade-in">
          <div className="max-w-xl">
            {nextEp ? (
              <>
                <p className="text-muted text-sm uppercase tracking-wider mb-1">Next Episode</p>
                <p className="text-2xl md:text-3xl font-bold mb-1">S{nextEp.season}:E{nextEp.episode} {nextEp.name && `“${nextEp.name}”`}</p>
                {countdown != null && <p className="text-white/80 mb-5">Playing in {countdown}s</p>}
                <div className="flex gap-3 mt-4">
                  <button onClick={() => goEpisode(nextEp)} className="bg-white text-black font-semibold rounded px-6 py-2.5 flex items-center gap-2"><Play className="size-5 fill-black" /> Next Episode</button>
                  {countdown != null && <button onClick={() => setCountdown(null)} className="border border-white/40 rounded px-5 py-2.5">Cancel</button>}
                  <button onClick={togglePlay} className="px-4 py-2.5 text-muted hover:text-white flex items-center gap-2"><RotateCcw className="size-4" /> Replay</button>
                </div>
              </>
            ) : (
              <>
                <p className="text-3xl font-bold mb-2">{item?.title}</p>
                <p className="text-muted mb-5">Thanks for watching.</p>
                <div className="flex gap-3">
                  <button onClick={togglePlay} className="bg-white text-black font-semibold rounded px-6 py-2.5 flex items-center gap-2"><RotateCcw className="size-5" /> Watch again</button>
                  <button onClick={() => navigate(`/?title=${item.id}`)} className="border border-white/40 rounded px-5 py-2.5">More like this</button>
                  <button onClick={exit} className="px-4 py-2.5 text-muted hover:text-white">Back to browse</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* top bar */}
      <div className={cx('absolute top-0 inset-x-0 p-3 md:p-6 flex items-center gap-3 bg-gradient-to-b from-black/80 to-transparent transition-opacity duration-300 z-20', showUI ? 'opacity-100' : 'opacity-0 pointer-events-none')}>
        <IconBtn label="Back" onClick={exit}><ArrowLeft className="size-7 md:size-8" /></IconBtn>
        <div className="flex-1 min-w-0 md:hidden">
          <p className="font-semibold truncate">{item?.title}</p>
          {currentEp && <p className="text-xs text-muted truncate">S{season}:E{episode} {currentEp.name}</p>}
        </div>
 {pb?.license && <IconBtn label={`${pb.license.type} — ${pb.license.attribution}`} className="ml-auto hidden md:grid" onClick={() => toast(pb.license.attribution, { icon: 'info', duration: 5000 })}><Info className="size-6" /></IconBtn>}
        <IconBtn label="Report a problem" className={pb?.license ? 'md:ml-0 ml-auto' : 'ml-auto'} onClick={() => { videoPause(video); openReport({ context: `${item?.title}${isTv ? ` S${season}:E${episode}` : ''} – player` }) }}><Flag className="size-6" /></IconBtn>
      </div>

      {/* bottom controls */}
      <div className={cx('absolute bottom-0 inset-x-0 px-3 md:px-8 pb-3 md:pb-6 pt-16 bg-gradient-to-t from-black/90 via-black/50 to-transparent transition-opacity duration-300 z-20', showUI ? 'opacity-100' : 'opacity-0 pointer-events-none')}>
        {/* seek bar */}
        <div className="flex items-center gap-3 md:gap-4 mb-1 md:mb-2">
          <div ref={bar} className="relative flex-1 h-5 flex items-center cursor-pointer group/bar touch-none"
            onPointerDown={onBarDown} onPointerMove={onBarMove} onPointerUp={() => { dragging.current = false }} onPointerLeave={() => !dragging.current && setHover(null)}
            role="slider" aria-label="Seek" aria-valuemin={0} aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(time)} tabIndex={0}>
            <div className="relative w-full h-1 group-hover/bar:h-1.5 transition-all bg-white/25 rounded">
              <div className="absolute inset-y-0 left-0 bg-white/40 rounded" style={{ width: `${bufPct}%` }} />
              {hover && <div className="absolute inset-y-0 left-0 bg-white/30 rounded" style={{ width: hover.x }} />}
              <div className="absolute inset-y-0 left-0 bg-brand rounded" style={{ width: `${pct}%` }} />
              <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 size-4 rounded-full bg-brand scale-0 group-hover/bar:scale-100 transition-transform" style={{ left: `${pct}%` }} />
            </div>
            {hover && duration > 0 && (
              <span className="absolute -top-8 -translate-x-1/2 bg-black/90 text-xs px-2 py-1 rounded pointer-events-none" style={{ left: hover.x }}>{fmtTime(hover.t)}</span>
            )}
          </div>
          <span className="text-xs md:text-sm tabular-nums text-white/90 shrink-0">{fmtTime(duration - time)}</span>
        </div>

        <div className="flex items-center gap-0.5 md:gap-2">
          <IconBtn label={playing ? 'Pause (k)' : 'Play (k)'} onClick={togglePlay}>
            {playing ? <Pause className="size-7 md:size-9 fill-white" /> : <Play className="size-7 md:size-9 fill-white" />}
          </IconBtn>
          <IconBtn label="Back 10 seconds" onClick={() => seekBy(-10)}>
            <span className="relative"><RotateCcw className="size-7 md:size-8" /><span className="absolute inset-0 grid place-items-center text-[9px] font-bold pt-0.5">10</span></span>
          </IconBtn>
          <IconBtn label="Forward 10 seconds" onClick={() => seekBy(10)}>
            <span className="relative"><RotateCw className="size-7 md:size-8" /><span className="absolute inset-0 grid place-items-center text-[9px] font-bold pt-0.5">10</span></span>
          </IconBtn>
          <div className="flex items-center group/vol">
            <IconBtn label={muted ? 'Unmute (m)' : 'Mute (m)'} onClick={toggleMute}><VolIcon className="size-7 md:size-8" /></IconBtn>
            <input type="range" min={0} max={1} step={0.02} value={muted ? 0 : volume} onChange={(e) => setVol(Number(e.target.value))} aria-label="Volume"
              className="ng-range w-0 opacity-0 group-hover/vol:w-24 group-hover/vol:opacity-100 focus:w-24 focus:opacity-100 transition-all hidden sm:block" style={{ '--val': `${(muted ? 0 : volume) * 100}%` }} />
          </div>

          <div className="hidden md:block flex-1 min-w-0 text-center px-4 truncate">
            <span className="font-semibold text-lg">{item?.title}</span>
            {currentEp && <span className="text-white/80 ml-3">S{season}:E{episode} <span className="ml-1">{currentEp.name}</span></span>}
          </div>
          <div className="flex-1 md:hidden" />

          {nextEp && <IconBtn label="Next episode (n)" onClick={() => goEpisode(nextEp)}><SkipForward className="size-7 md:size-8" /></IconBtn>}
          {isTv && <IconBtn label="Episodes" active={panel === 'episodes'} onClick={() => setPanel(panel === 'episodes' ? null : 'episodes')}><ListVideo className="size-7 md:size-8" /></IconBtn>}
          <IconBtn label="Audio & Subtitles (c)" active={panel === 'subs'} onClick={() => setPanel(panel === 'subs' ? null : 'subs')}><Subtitles className="size-7 md:size-8" /></IconBtn>
          <IconBtn label="Quality & speed" active={panel === 'settings'} onClick={() => setPanel(panel === 'settings' ? null : 'settings')}><Settings className="size-7 md:size-8" /></IconBtn>
          <IconBtn label={fullscreen ? 'Exit fullscreen (f)' : 'Fullscreen (f)'} onClick={toggleFs}>
            {fullscreen ? <Minimize className="size-7 md:size-8" /> : <Maximize className="size-7 md:size-8" />}
          </IconBtn>
        </div>
      </div>

      {/* panels */}
      {panel === 'subs' && (
        <Panel title="Audio & Subtitles" onClose={() => setPanel(null)} className="w-[min(92vw,460px)]">
          <div className="grid grid-cols-2 gap-4 px-5 pb-5">
            <div>
              <p className="text-sm text-muted mb-2">Audio</p>
              {audioTracks.length > 1 ? (
                <ul className="max-h-56 overflow-y-auto">
                  {audioTracks.map((t) => (
                    <li key={t.i}><button onClick={() => selectAudio(t.i)} className={cx('flex items-center gap-2 py-1.5 text-sm w-full text-left', audioTrack === t.i ? 'text-white' : 'text-white/60 hover:text-white')}>{audioTrack === t.i ? <Check className="size-4" /> : <span className="w-4" />}{t.label}</button></li>
                  ))}
                </ul>
              ) : <p className="flex items-center gap-2 py-1.5 text-sm"><Check className="size-4" /> Original audio</p>}
            </div>
            <div>
              <p className="text-sm text-muted mb-2">Subtitles</p>
              <ul className="max-h-56 overflow-y-auto">
                <li><button onClick={() => selectTrack(-1)} className={cx('flex items-center gap-2 py-1.5 text-sm w-full text-left', activeTrack === -1 ? 'text-white' : 'text-white/60 hover:text-white')}>{activeTrack === -1 ? <Check className="size-4" /> : <span className="w-4" />}Off</button></li>
                {tracks.map((t) => (
                  <li key={t.i}><button onClick={() => selectTrack(t.i)} className={cx('flex items-center gap-2 py-1.5 text-sm w-full text-left', activeTrack === t.i ? 'text-white' : 'text-white/60 hover:text-white')}>{activeTrack === t.i ? <Check className="size-4" /> : <span className="w-4" />}{t.label}</button></li>
                ))}
              </ul>
              <label className="mt-2 flex items-center gap-2 text-xs text-muted hover:text-white cursor-pointer">
                <Upload className="size-3.5" /> Load .vtt file
                <input type="file" accept=".vtt,text/vtt" className="hidden" onChange={(e) => { loadVtt(e.target.files[0]); e.target.value = '' }} />
              </label>
            </div>
          </div>
        </Panel>
      )}

      {panel === 'settings' && (
        <Panel title="Playback settings" onClose={() => setPanel(null)} className="w-[min(92vw,420px)]">
          <div className="grid grid-cols-2 gap-4 px-5 pb-5">
            <div>
              <p className="text-sm text-muted mb-2 flex items-center gap-1.5"><Settings className="size-3.5" /> Quality</p>
              {stream?.type === 'file' && stream.sources.length > 1 ? (
                <ul className="max-h-56 overflow-y-auto">
                  {[...stream.sources].sort((a, b) => (b.height || 0) - (a.height || 0)).map((s) => (
                    <li key={s.url}><button onClick={() => setFileQuality(s)} className={cx('flex items-center gap-2 py-1.5 text-sm', fileSrc?.url === s.url ? 'text-white' : 'text-white/60 hover:text-white')}>
                      {fileSrc?.url === s.url ? <Check className="size-4" /> : <span className="w-4" />}{s.label}{s.height >= 720 && <span className="text-[9px] border border-current px-0.5 rounded-sm">HD</span>}
                    </button></li>
                  ))}
                </ul>
              ) : levels.length ? (
                <ul className="max-h-56 overflow-y-auto">
                  <li><button onClick={() => setQuality(-1)} className={cx('flex items-center gap-2 py-1.5 text-sm', level === -1 ? 'text-white' : 'text-white/60 hover:text-white')}>{level === -1 ? <Check className="size-4" /> : <span className="w-4" />}Auto{level === -1 && autoLevel ? ` (${autoLevel}p)` : ''}</button></li>
                  {sortedLevels.map((l) => (
                    <li key={l.index}><button onClick={() => setQuality(l.index)} className={cx('flex items-center gap-2 py-1.5 text-sm', level === l.index ? 'text-white' : 'text-white/60 hover:text-white')}>
                      {level === l.index ? <Check className="size-4" /> : <span className="w-4" />}{l.height}p{l.height >= 720 && <span className="text-[9px] border border-current px-0.5 rounded-sm">HD</span>}
                    </button></li>
                  ))}
                </ul>
              ) : <p className="text-sm text-white/60">Original</p>}
            </div>
            <div>
              <p className="text-sm text-muted mb-2 flex items-center gap-1.5"><Gauge className="size-3.5" /> Speed</p>
              <ul>
                {SPEEDS.map((s) => (
                  <li key={s}><button onClick={() => setSpeed(s)} className={cx('flex items-center gap-2 py-1.5 text-sm', speed === s ? 'text-white' : 'text-white/60 hover:text-white')}>{speed === s ? <Check className="size-4" /> : <span className="w-4" />}{s === 1 ? '1x (Normal)' : `${s}x`}</button></li>
                ))}
              </ul>
            </div>
          </div>
          {pb?.license && <p className="px-5 pb-4 text-[11px] text-[#777]">{pb.license.attribution} · <a className="underline" href={pb.license.url || pb.license.page} target="_blank" rel="noreferrer">{pb.license.type}</a></p>}
        </Panel>
      )}

      {panel === 'episodes' && isTv && (
        <Panel title={item.title} onClose={() => setPanel(null)} className="w-[min(94vw,560px)]">
          {item.seasonList?.length > 1 && (
            <div className="px-5 pb-2">
              <select className="ng-select !bg-[#333]" value={panelSeason} onChange={(e) => setPanelSeason(Number(e.target.value))} aria-label="Season">
                {item.seasonList.map((s) => <option key={s.number} value={s.number}>{s.name || `Season ${s.number}`}</option>)}
              </select>
            </div>
          )}
          <ul className="max-h-[50vh] overflow-y-auto pb-2">
            {panelEpisodes.map((ep) => {
              const current = ep.season === season && ep.episode === episode
              const saved = progress[item.id]
              return (
                <li key={ep.id}>
                  <button onClick={() => ep.playable !== false && goEpisode(ep)} disabled={ep.playable === false} title={ep.playable === false ? 'Not in the NetGo library' : undefined}
                    className={cx('w-full flex gap-3 px-5 py-3 text-left hover:bg-white/5 disabled:opacity-40 disabled:hover:bg-transparent', current && 'bg-white/10')}>
                    <span className="text-white/60 w-5 shrink-0 pt-0.5">{ep.episode}</span>
                    <span className="relative w-28 aspect-video rounded overflow-hidden shrink-0 bg-black">
                      {ep.still && <img src={ep.still} alt="" loading="lazy" className="size-full object-cover" />}
                      {current && <span className="absolute bottom-0 inset-x-0 h-1 bg-white/30"><span className="block h-full bg-brand" style={{ width: `${pct}%` }} /></span>}
                      {!current && saved?.season === ep.season && saved?.episode === ep.episode && <span className="absolute bottom-0 inset-x-0 h-1 bg-white/30"><span className="block h-full bg-brand" style={{ width: `${(saved.position / saved.duration) * 100}%` }} /></span>}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex justify-between gap-2"><span className="font-semibold text-sm truncate">{ep.name}</span>{ep.runtime && <span className="text-xs text-muted shrink-0">{ep.runtime}m</span>}</span>
                      <span className="text-xs text-muted line-clamp-2">{ep.overview}</span>
                    </span>
                    {current ? <span className="text-[10px] font-bold text-brand self-center shrink-0">PLAYING</span> : <ChevronRight className="size-4 text-muted self-center shrink-0" />}
                  </button>
                </li>
              )
            })}
            {!panelEpisodes.length && <li className="py-8 grid place-items-center"><Spinner className="!size-8" /></li>}
          </ul>
        </Panel>
      )}
    </div>
  )
}

function videoPause(ref) { ref.current?.pause() }
