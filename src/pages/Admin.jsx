// Admin content manager: discover legally streamable titles, review their rights, match them to TMDB,
// import them, and maintain the library. Every request is authenticated server-side; nothing here is
// trusted by the server (it re-fetches source metadata itself before importing).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ShieldCheck, Search, Loader2, LogOut, Library, Compass, CheckCircle2, AlertTriangle, XCircle, ExternalLink, RefreshCw,
  Trash2, Film, Tv, Clock, Upload, Plus, X, Save, Link2, Unlink, Eye, Layers, ListChecks, FileWarning, StopCircle,
} from 'lucide-react'
import { api, server, refreshLibrary } from '../lib/api'
import { useApp } from '../context/AppContext'
import { cx, fmtTime } from '../components/ui'

const TOKEN_KEY = 'netgo:admin-token'
const input = 'w-full bg-[#2a2a2a] rounded px-3 py-2 text-sm outline-none border border-transparent focus:border-white/50'
const btn = 'inline-flex items-center gap-2 rounded px-3 py-2 text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed'
const btnPrimary = cx(btn, 'bg-white text-black hover:bg-white/80')
const btnGhost = cx(btn, 'border border-white/30 hover:border-white')
const btnDanger = cx(btn, 'border border-brand/60 text-brand hover:bg-brand/10')

function useAdminApi() {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY))
  const call = useCallback(async (path, opts = {}) => {
    try {
      return await api(`/admin${path}`, { ...opts, token })
    } catch (e) {
      if (e.status === 401) { sessionStorage.removeItem(TOKEN_KEY); setToken(null) }
      throw e
    }
  }, [token])
  const login = async (password) => {
    const r = await api('/admin/login', { method: 'POST', body: { password } })
    sessionStorage.setItem(TOKEN_KEY, r.token); setToken(r.token)
  }
  const logout = () => { sessionStorage.removeItem(TOKEN_KEY); setToken(null) }
  return { token, call, login, logout }
}

function LicenseBadge({ license, verification }) {
  const v = verification || license?.verification
  const ok = license ? license.eligible !== false : true
  const tone = !ok ? 'border-brand/60 text-brand' : v === 'license-verified' || v === 'admin-approved' ? 'border-[#46d369]/60 text-[#46d369]' : v === 'rejected' ? 'border-brand/60 text-brand' : 'border-[#f5b50a]/60 text-[#f5b50a]'
  const Icon = !ok || v === 'rejected' ? XCircle : v === 'license-verified' || v === 'admin-approved' ? CheckCircle2 : AlertTriangle
  const label = { 'license-verified': 'verified', 'admin-approved': 'approved', declared: 'needs review', rejected: 'rejected' }[v] || ''
  return (
    <span className={cx('inline-flex items-center gap-1 border rounded px-1.5 py-0.5 text-[11px] font-semibold', tone)}>
      <Icon className="size-3" />{license?.type || license?.shortName || 'Unknown'}{label && ` · ${label}`}
    </span>
  )
}

function Login({ onLogin }) {
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  if (!server.online) return <Notice tone="error" title="Server offline">Start the NetGo server (<code>npm run dev</code>) to use the content manager.</Notice>
  if (!server.admin) return <Notice tone="warn" title="Admin is disabled">Set <code>ADMIN_PASSWORD</code> (8+ characters) in the server’s <code>.env</code> and restart the server.</Notice>
  return (
    <form className="max-w-sm mx-auto bg-panel rounded-lg p-6 space-y-4" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setErr('')
      try { await onLogin(pw) } catch (x) { setErr(x.message) } finally { setBusy(false) }
    }}>
      <h2 className="text-xl font-semibold flex items-center gap-2"><ShieldCheck className="size-5" /> Admin sign-in</h2>
      <input type="password" autoComplete="current-password" className={input} placeholder="Admin password" value={pw} onChange={(e) => setPw(e.target.value)} aria-label="Admin password" />
      {err && <p className="text-sm text-brand">{err}</p>}
      <button className={cx(btnPrimary, 'w-full justify-center')} disabled={!pw || busy}>{busy && <Loader2 className="size-4 animate-spin" />}Sign in</button>
      <p className="text-xs text-muted">The password is <code>ADMIN_PASSWORD</code> from the server’s <code>.env</code>.</p>
    </form>
  )
}

function Notice({ tone = 'info', title, children }) {
  const c = tone === 'error' ? 'border-brand/50 bg-brand/5' : tone === 'warn' ? 'border-[#f5b50a]/40 bg-[#f5b50a]/5' : tone === 'ok' ? 'border-[#46d369]/40 bg-[#46d369]/5' : 'border-line bg-panel'
  return <div className={cx('rounded-lg border p-4 text-sm', c)}>{title && <p className="font-semibold mb-1">{title}</p>}<div className="text-white/80 space-y-1">{children}</div></div>
}

// ── Discover ────────────────────────────────────────────────────────────────
function Discover({ call, onImported }) {
  const [provider, setProvider] = useState('commons')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [review, setReview] = useState(null)
  const [hideIneligible, setHideIneligible] = useState(true)

  const run = useCallback(async (p = 1) => {
    setBusy(true); setErr('')
    try { setData(await call(`/discover?provider=${provider}&q=${encodeURIComponent(q)}&page=${p}`)); setPage(p) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }, [call, provider, q])
  useEffect(() => { run(1) }, [provider]) // eslint-disable-line

  const results = (data?.results || []).filter((r) => !hideIneligible || (r.license.eligible && !r.isExtract))
  return (
    <div className="space-y-4">
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); run(1) }}>
        <select className="ng-select" value={provider} onChange={(e) => setProvider(e.target.value)} aria-label="Source">
          {(server.providers || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <input className={cx(input, 'flex-1 min-w-48')} placeholder="Search titles, e.g. “Sintel”, “Buster Keaton”, “noir”" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search source" />
        <button className={btnPrimary} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}Search</button>
      </form>
      <label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" checked={hideIneligible} onChange={(e) => setHideIneligible(e.target.checked)} /> Hide trailers, clips and items without a usable licence</label>
      <Notice>
        {provider === 'commons'
          ? <p>Wikimedia Commons only hosts free content and publishes machine-readable licences, so Creative Commons / CC0 files are imported as <b>verified</b>. Public-domain files are verified only when Commons records a specific rationale (e.g. “PD US not renewed”) <i>and</i> the film is old enough for the <b>{server.territory}</b> term to have ended; otherwise they need your review. For many titles at once, use <b>Bulk import</b>.</p>
          : <p>Internet Archive licences are set by the uploader, so every item is imported as <b>needs review</b> and stays unpublished until you approve it with a rights note. Not every upload is public domain.</p>}
      </Notice>
      {err && <Notice tone="error" title="Search failed">{err}</Notice>}
      {data && <p className="text-xs text-muted">{data.total.toLocaleString()} matches · showing {results.length} of {data.results.length} on page {page}</p>}
      <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {results.map((r) => (
          <li key={r.externalId} className="bg-panel rounded-lg overflow-hidden flex flex-col">
            <div className="relative aspect-video bg-black">
              <img src={r.thumb} alt="" loading="lazy" className="size-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none' }} />
              {r.imported && <span className="absolute top-2 left-2 bg-[#46d369] text-black text-[10px] font-bold px-1.5 py-0.5 rounded">IN LIBRARY</span>}
              {r.isExtract && <span className="absolute top-2 right-2 bg-black/80 text-[10px] font-bold px-1.5 py-0.5 rounded">CLIP / TRAILER</span>}
            </div>
            <div className="p-3 flex-1 flex flex-col gap-2">
              <p className="font-semibold leading-tight line-clamp-2">{r.title}</p>
              <p className="text-xs text-muted flex gap-3">{r.year && <span>{r.year}</span>}{r.durationSec > 0 && <span className="flex items-center gap-1"><Clock className="size-3" />{fmtTime(r.durationSec)}</span>}</p>
              <LicenseBadge license={r.license} />
              <button className={cx(btnGhost, 'mt-auto self-start')} onClick={() => setReview(r)}><Eye className="size-4" /> Review</button>
            </div>
          </li>
        ))}
      </ul>
      {data && (
        <div className="flex gap-2">
          <button className={btnGhost} disabled={page <= 1 || busy} onClick={() => run(page - 1)}>Previous</button>
          <button className={btnGhost} disabled={busy || data.results.length < 24} onClick={() => run(page + 1)}>Next</button>
        </div>
      )}
      {review && <Review call={call} seed={review} onClose={() => setReview(null)} onImported={(t) => { setReview(null); onImported(t); run(page) }} />}
    </div>
  )
}

function Review({ call, seed, onClose, onImported }) {
  const [c, setC] = useState(null)
  const [err, setErr] = useState('')
  const [videoKey, setVideoKey] = useState(null)
  const [kind, setKind] = useState('movie')
  const [matches, setMatches] = useState(null)
  const [tmdbId, setTmdbId] = useState('')
  const [seriesId, setSeriesId] = useState('')
  const [series, setSeries] = useState([])
  const [season, setSeason] = useState(1)
  const [episode, setEpisode] = useState(1)
  const [seriesTitle, setSeriesTitle] = useState('')
  const [episodeName, setEpisodeName] = useState('')
  const [approve, setApprove] = useState(false)
  const [notes, setNotes] = useState('')
  const [subs, setSubs] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    call(`/candidate?provider=${seed.provider}&id=${encodeURIComponent(seed.externalId)}`)
      .then((d) => { setC(d); setVideoKey(d.videos[0]?.key || null); setSubs(new Set(d.subtitles.map((s) => s.url))); setEpisodeName(d.title) })
      .catch((e) => setErr(e.message))
    call(`/tmdb/search?title=${encodeURIComponent(seed.title)}&year=${seed.year || ''}&type=movie`).then((r) => { setMatches(r.results); if (r.results[0]?.score >= 2) setTmdbId(String(r.results[0].tmdbId)) }).catch(() => setMatches([]))
    call('/titles').then((r) => setSeries(r.titles.filter((t) => t.kind === 'series'))).catch(() => {})
  }, [seed]) // eslint-disable-line

  const video = c?.videos.find((v) => v.key === videoKey) || c?.videos[0]
  const declared = c?.license.verification !== 'license-verified'
  const blocked = c && (!c.license.eligible || (kind === 'movie' && c.isExtract && (video?.durationSec || 0) < 480))
  const previewSrc = video?.sources.find((s) => s.format === 'mp4' && (s.height || 0) <= 480) || video?.sources.at(-1)

  const submit = async () => {
    setBusy(true); setErr('')
    try {
      const r = await call('/import', {
        method: 'POST',
        body: {
          provider: c.provider, externalId: c.externalId, videoKey: c.videos.length > 1 ? videoKey : undefined, kind,
          tmdbId: kind === 'movie' && tmdbId ? Number(tmdbId) : undefined, seriesId: kind === 'episode' && seriesId ? Number(seriesId) : undefined,
          season: kind === 'episode' ? season : undefined, episode: kind === 'episode' ? episode : undefined,
          approve: declared && approve, rightsNotes: notes, subtitleUrls: [...subs],
          overrides: kind === 'episode' ? { seriesTitle: seriesTitle || c.title, episodeName } : {},
        },
      })
      onImported(r.title)
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  return (
    <div className="fixed inset-0 z-[120] bg-black/75 overflow-y-auto p-3 md:p-8" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mx-auto max-w-4xl bg-panel rounded-lg p-5 md:p-7 space-y-5" role="dialog" aria-modal="true" aria-label="Review title">
        <div className="flex justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold">{seed.title}</h2>
            <a href={seed.pageUrl} target="_blank" rel="noreferrer" className="text-sm text-muted hover:text-white inline-flex items-center gap-1">{seed.pageUrl.replace(/^https:\/\//, '').slice(0, 70)} <ExternalLink className="size-3" /></a>
          </div>
          <button onClick={onClose} aria-label="Close"><X /></button>
        </div>
        {err && <Notice tone="error" title="Problem">{err}</Notice>}
        {!c && !err && <div className="py-16 grid place-items-center"><Loader2 className="size-8 animate-spin" /></div>}
        {c && (
          <>
            <div className="grid md:grid-cols-[3fr_2fr] gap-5">
              <div className="space-y-2">
                <div className="aspect-video bg-black rounded overflow-hidden">
                  {previewSrc ? <video key={previewSrc.url} src={previewSrc.url} controls preload="metadata" className="size-full" /> : <p className="p-6 text-muted">No playable file.</p>}
                </div>
                <p className={cx('text-xs flex items-center gap-1', c.availability.ok ? 'text-[#46d369]' : 'text-brand')}>
                  {c.availability.ok ? <CheckCircle2 className="size-3.5" /> : <XCircle className="size-3.5" />} Source {c.availability.ok ? 'reachable' : `unreachable: ${c.availability.error}`}
                </p>
                {c.videos.length > 1 && (
                  <label className="block text-sm">Video file
                    <select className="ng-select w-full mt-1" value={videoKey} onChange={(e) => setVideoKey(e.target.value)}>
                      {c.videos.map((v) => <option key={v.key} value={v.key}>{v.name} — {fmtTime(v.durationSec)} · {v.sources.map((s) => s.height ? `${s.height}p` : s.format).join('/')}</option>)}
                    </select>
                  </label>
                )}
                <p className="text-xs text-muted">{video?.sources.length} rendition(s): {video?.sources.map((s) => `${s.height ? s.height + 'p ' : ''}${s.format}`).join(', ')} · {fmtTime(video?.durationSec || 0)}</p>
              </div>
              <div className="space-y-3 text-sm">
                <LicenseBadge license={c.license} />
                {c.license.licenseUrl && <a className="block text-muted underline break-all" href={c.license.licenseUrl} target="_blank" rel="noreferrer">{c.license.licenseUrl}</a>}
                {c.license.attributionRequired && <p className="text-muted">Attribution required — NetGo shows it on the title page and in the player.</p>}
                {c.license.reasons.map((r, i) => <p key={i} className="text-[#f5b50a]">{r}</p>)}
                {c.license.territoryNote && <p className="text-white/80"><b>Territory {server.territory}:</b> {c.license.territoryNote}</p>}
                {c.rightsText && <p className="text-muted"><b className="text-white/80">Rights statement:</b> {c.rightsText.slice(0, 400)}</p>}
                <p className="text-muted"><b className="text-white/80">Attribution:</b> {c.attribution}</p>
                {c.isExtract && <p className="text-brand">This looks like a trailer, clip or excerpt. It can’t be imported as a movie.</p>}
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-5">
              <div className="space-y-3">
                <p className="font-semibold">Import as</p>
                <div className="flex gap-2">
                  <button className={cx(btnGhost, kind === 'movie' && '!border-white bg-white/10')} onClick={() => setKind('movie')}><Film className="size-4" /> Movie</button>
                  <button className={cx(btnGhost, kind === 'episode' && '!border-white bg-white/10')} onClick={() => setKind('episode')}><Tv className="size-4" /> TV episode</button>
                </div>
                {kind === 'movie' ? (
                  <div className="space-y-2">
                    <p className="text-sm text-muted">Match to TMDB (metadata and artwork only — playback always uses this file):</p>
                    {matches === null ? <Loader2 className="size-4 animate-spin" /> : matches.length ? (
                      <ul className="space-y-1 max-h-56 overflow-y-auto">
                        {matches.map((m) => (
                          <li key={m.tmdbId}><label className={cx('flex gap-2 items-center p-1.5 rounded cursor-pointer', String(m.tmdbId) === tmdbId ? 'bg-white/10' : 'hover:bg-white/5')}>
                            <input type="radio" name="tmdb" checked={String(m.tmdbId) === tmdbId} onChange={() => setTmdbId(String(m.tmdbId))} />
                            {m.poster ? <img src={m.poster} alt="" className="w-8 rounded" /> : <span className="w-8" />}
                            <span className="text-sm">{m.title} <span className="text-muted">({m.year || '—'}) · #{m.tmdbId}</span></span>
                          </label></li>
                        ))}
                      </ul>
                    ) : <p className="text-sm text-muted">No TMDB suggestions{server.tmdb ? '' : ' (TMDB is not configured)'}.</p>}
                    <div className="flex gap-2 items-center">
                      <input className={cx(input, 'w-40')} placeholder="TMDB movie ID" value={tmdbId} onChange={(e) => setTmdbId(e.target.value.replace(/\D/g, ''))} aria-label="TMDB movie ID" />
                      {tmdbId && <button className="text-xs text-muted hover:text-white" onClick={() => setTmdbId('')}>No TMDB match</button>}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 text-sm">
                    <label className="block">Series
                      <select className="ng-select w-full mt-1" value={seriesId} onChange={(e) => setSeriesId(e.target.value)}>
                        <option value="">New series…</option>
                        {series.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
                      </select>
                    </label>
                    {!seriesId && <input className={input} placeholder="New series title" value={seriesTitle} onChange={(e) => setSeriesTitle(e.target.value)} />}
                    <div className="flex gap-2">
                      <label className="flex-1">Season<input type="number" min={1} className={input} value={season} onChange={(e) => setSeason(Number(e.target.value))} /></label>
                      <label className="flex-1">Episode<input type="number" min={1} className={input} value={episode} onChange={(e) => setEpisode(Number(e.target.value))} /></label>
                    </div>
                    <input className={input} placeholder="Episode name" value={episodeName} onChange={(e) => setEpisodeName(e.target.value)} />
                    <p className="text-xs text-muted">Link the series to TMDB afterwards from the Library tab.</p>
                  </div>
                )}
              </div>
              <div className="space-y-3">
                <p className="font-semibold">Subtitles ({c.subtitles.length})</p>
                {c.subtitles.length ? (
                  <div className="max-h-40 overflow-y-auto grid grid-cols-2 gap-1 text-sm">
                    {c.subtitles.map((s) => (
                      <label key={s.url} className="flex items-center gap-2"><input type="checkbox" checked={subs?.has(s.url)} onChange={(e) => setSubs((p) => { const n = new Set(p); e.target.checked ? n.add(s.url) : n.delete(s.url); return n })} />{s.label}</label>
                    ))}
                  </div>
                ) : <p className="text-sm text-muted">None from the source. You can add .srt/.vtt files after importing.</p>}
                {declared && c.license.eligible && (
                  <div className="space-y-2 border-t border-line pt-3">
                    <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={approve} onChange={(e) => setApprove(e.target.checked)} />
                      <span>I have checked the rights for this title and approve it for streaming in <b>{server.territory}</b>. Without this it is imported as an unpublished draft.</span></label>
                    {approve && <textarea className={cx(input, 'h-20')} placeholder="Rights note (required): e.g. “Published 1922, no renewal; confirmed via the Copyright Office catalogue; >50 years for UAE.”" value={notes} onChange={(e) => setNotes(e.target.value)} />}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <button className={btnPrimary} disabled={busy || blocked || (approve && !notes.trim())} onClick={submit}>
                {busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} {declared && !approve ? 'Import as draft' : 'Import & publish'}
              </button>
              {blocked && <span className="text-sm text-brand">{!c.license.eligible ? 'Rights unclear — cannot import.' : 'Clips and trailers can’t be imported as movies.'}</span>}
              <button className="text-sm text-muted hover:text-white" onClick={onClose}>Cancel</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

// ── Library ─────────────────────────────────────────────────────────────────
function LibraryTab({ call, openId, setOpenId }) {
  const [titles, setTitles] = useState(null)
  const [err, setErr] = useState('')
  const [checking, setChecking] = useState(false)
  const [filter, setFilter] = useState('all')
  const { toast } = useApp()
  const load = useCallback(() => call('/titles').then((r) => setTitles(r.titles)).catch((e) => setErr(e.message)), [call])
  useEffect(() => { load() }, [load, openId])

  const shown = useMemo(() => (titles || []).filter((t) => filter === 'all' || (filter === 'pending' ? t.pending > 0 : filter === 'unavailable' ? t.unavailable > 0 : t.status === filter)), [titles, filter])
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 items-center">
        {['all', 'published', 'draft', 'pending', 'unavailable'].map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={cx('rounded-full px-3 py-1 text-sm border', filter === f ? 'bg-white text-black border-white' : 'border-white/30 hover:border-white')}>
            {f === 'pending' ? 'Needs review' : f[0].toUpperCase() + f.slice(1)}
          </button>
        ))}
        <button className={cx(btnGhost, 'ml-auto')} disabled={checking} onClick={async () => {
          setChecking(true)
          try { const r = await call('/check-all', { method: 'POST' }); toast(`${r.available} of ${r.checked} videos reachable`); load(); refreshLibrary() } catch (e) { toast(e.message, { icon: 'error' }) } finally { setChecking(false) }
        }}><RefreshCw className={cx('size-4', checking && 'animate-spin')} /> Recheck availability</button>
      </div>
      {err && <Notice tone="error">{err}</Notice>}
      {!titles && !err && <Loader2 className="size-6 animate-spin" />}
      {titles && !shown.length && <p className="text-muted text-sm">Nothing here yet. Use Discover to import titles.</p>}
      <ul className="divide-y divide-line bg-panel rounded-lg">
        {shown.map((t) => (
          <li key={t.id}>
            <button className="w-full flex items-center gap-3 p-3 text-left hover:bg-white/5" onClick={() => setOpenId(t.id)}>
              {t.poster ? <img src={t.poster} alt="" className="w-10 aspect-[2/3] object-cover rounded" /> : <span className="w-10 aspect-[2/3] rounded bg-panel-2 grid place-items-center">{t.kind === 'series' ? <Tv className="size-4" /> : <Film className="size-4" />}</span>}
              <span className="flex-1 min-w-0">
                <span className="block font-medium truncate">{t.title} <span className="text-muted font-normal">{t.year && `(${t.year})`}</span></span>
                <span className="block text-xs text-muted">{t.kind === 'series' ? `Series · ${t.mediaCount} episode(s)` : 'Movie'} · {t.licenses.join(', ')} · {t.tmdb_id ? `TMDB ${t.tmdb_type} #${t.tmdb_id}` : 'no TMDB link'}</span>
              </span>
              {t.pending > 0 && <span className="text-[11px] font-semibold text-[#f5b50a] border border-[#f5b50a]/50 rounded px-1.5">{t.pending} needs review</span>}
              {t.unavailable > 0 && <span className="text-[11px] font-semibold text-brand border border-brand/50 rounded px-1.5">unavailable</span>}
              <span className={cx('text-[11px] font-bold uppercase rounded px-1.5 py-0.5', t.status === 'published' ? 'bg-[#46d369]/15 text-[#46d369]' : 'bg-white/10 text-white/70')}>{t.status}</span>
            </button>
          </li>
        ))}
      </ul>
      {openId && <TitleEditor call={call} id={openId} onClose={() => setOpenId(null)} onChanged={() => { load(); refreshLibrary() }} />}
    </div>
  )
}

function TitleEditor({ call, id, onClose, onChanged }) {
  const { toast } = useApp()
  const [t, setT] = useState(null)
  const [form, setForm] = useState({})
  const [err, setErr] = useState('')
  const [tmdbQ, setTmdbQ] = useState('')
  const [tmdbResults, setTmdbResults] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const apply = (d) => { setT(d); setForm({ title: d.title, description: d.description || '', year: d.year || '', poster: d.poster || '', backdrop: d.backdrop || '' }); setErr('') }
  useEffect(() => { call(`/titles/${id}`).then(apply).catch((e) => setErr(e.message)) }, [id]) // eslint-disable-line
  const act = async (fn, msg) => { try { const d = await fn(); if (d?.id) apply(d); onChanged(); if (msg) toast(msg) } catch (e) { setErr(e.message) } }
  const patch = (body, msg) => act(() => call(`/titles/${id}`, { method: 'PATCH', body }), msg)
  const patchMedia = (mid, body, msg) => act(() => call(`/media/${mid}`, { method: 'PATCH', body }), msg)

  return (
    <div className="fixed inset-0 z-[120] bg-black/75 overflow-y-auto p-3 md:p-8" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mx-auto max-w-4xl bg-panel rounded-lg p-5 md:p-7 space-y-6" role="dialog" aria-modal="true" aria-label="Edit title">
        <div className="flex justify-between gap-4">
          <h2 className="text-2xl font-semibold">{t?.title || 'Loading…'}</h2>
          <button onClick={onClose} aria-label="Close"><X /></button>
        </div>
        {err && <Notice tone="error">{err}</Notice>}
        {t && (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <span className={cx('text-xs font-bold uppercase rounded px-2 py-1', t.status === 'published' ? 'bg-[#46d369]/15 text-[#46d369]' : 'bg-white/10')}>{t.status}</span>
              {t.status !== 'published'
                ? <button className={btnPrimary} onClick={() => patch({ status: 'published' }, 'Published')}>Publish</button>
                : <button className={btnGhost} onClick={() => patch({ status: 'draft' }, 'Moved to drafts')}>Unpublish</button>}
              {t.status === 'published' && <Link to={`/?title=${t.item.id}`} className={btnGhost} onClick={onClose}><Eye className="size-4" /> View in app</Link>}
              <span className="ml-auto" />
              {confirmDelete ? (
                <span className="flex items-center gap-2 text-sm">Remove from library?
                  <button className={btnDanger} onClick={() => act(async () => { await call(`/titles/${id}`, { method: 'DELETE' }); onClose() }, 'Title removed')}>Remove</button>
                  <button className="text-muted" onClick={() => setConfirmDelete(false)}>Cancel</button></span>
              ) : <button className={btnDanger} onClick={() => setConfirmDelete(true)}><Trash2 className="size-4" /> Remove title</button>}
            </div>

            <section className="space-y-3">
              <h3 className="font-semibold">Metadata</h3>
              <div className="grid md:grid-cols-[1fr_120px] gap-3">
                <input className={input} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} aria-label="Title" />
                <input className={input} value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value.replace(/\D/g, '').slice(0, 4) })} placeholder="Year" aria-label="Year" />
              </div>
              <textarea className={cx(input, 'h-24')} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} aria-label="Description" />
              <div className="grid md:grid-cols-2 gap-3">
                <input className={input} value={form.poster} onChange={(e) => setForm({ ...form, poster: e.target.value })} placeholder="Poster URL (TMDB, archive.org or Wikimedia)" aria-label="Poster URL" />
                <input className={input} value={form.backdrop} onChange={(e) => setForm({ ...form, backdrop: e.target.value })} placeholder="Backdrop URL" aria-label="Backdrop URL" />
              </div>
              <button className={btnGhost} onClick={() => patch({ ...form, year: form.year ? Number(form.year) : '' }, 'Saved')}><Save className="size-4" /> Save metadata</button>
            </section>

            <section className="space-y-2">
              <h3 className="font-semibold">TMDB link</h3>
              <p className="text-sm text-muted">{t.tmdb_id ? <>Linked to TMDB {t.tmdb_type} <a className="underline" href={`https://www.themoviedb.org/${t.tmdb_type}/${t.tmdb_id}`} target="_blank" rel="noreferrer">#{t.tmdb_id}</a>. Linking replaces metadata and artwork from TMDB.</> : 'Not linked. The title uses the metadata above.'}</p>
              <form className="flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); try { setTmdbResults((await call(`/tmdb/search?title=${encodeURIComponent(tmdbQ || t.title)}&year=${t.year || ''}&type=${t.kind === 'series' ? 'tv' : 'movie'}`)).results) } catch (x) { setErr(x.message) } }}>
                <input className={cx(input, 'flex-1 min-w-40')} placeholder={`Search TMDB ${t.kind === 'series' ? 'TV' : 'movies'}…`} value={tmdbQ} onChange={(e) => setTmdbQ(e.target.value)} />
                <button className={btnGhost}><Search className="size-4" /> Find</button>
                {t.tmdb_id && <button type="button" className={btnGhost} onClick={() => patch({ tmdbId: null }, 'TMDB link removed')}><Unlink className="size-4" /> Unlink</button>}
              </form>
              {tmdbResults && (
                <ul className="space-y-1">
                  {tmdbResults.map((m) => (
                    <li key={m.tmdbId} className="flex items-center gap-2 text-sm">
                      {m.poster && <img src={m.poster} alt="" className="w-7 rounded" />}
                      <span className="flex-1">{m.title} <span className="text-muted">({m.year || '—'}) #{m.tmdbId}</span></span>
                      <button className={btnGhost} onClick={() => { setTmdbResults(null); patch({ tmdbId: m.tmdbId }, 'Linked to TMDB') }}><Link2 className="size-4" /> Link</button>
                    </li>
                  ))}
                  {!tmdbResults.length && <li className="text-sm text-muted">No results.</li>}
                </ul>
              )}
            </section>

            <section className="space-y-3">
              <h3 className="font-semibold">Videos &amp; rights ({t.media.length})</h3>
              {t.media.map((m) => <MediaCard key={m.id} m={m} call={call} act={act} patchMedia={patchMedia} />)}
            </section>
          </>
        )}
      </div>
    </div>
  )
}

function MediaCard({ m, call, act, patchMedia }) {
  const [notes, setNotes] = useState(m.rights_notes || '')
  const [marks, setMarks] = useState({ intro_start: m.intro_start ?? '', intro_end: m.intro_end ?? '', credits_start: m.credits_start ?? '' })
  const [sub, setSub] = useState({ lang: '', label: '', url: '' })
  const [confirm, setConfirm] = useState(false)
  const cleared = m.verification === 'license-verified' || m.verification === 'admin-approved'
  const toSec = (v) => (v === '' ? null : /^\d+:\d{1,2}$/.test(String(v)) ? Number(String(v).split(':')[0]) * 60 + Number(String(v).split(':')[1]) : Number(v))
  const addSub = async (content) => act(() => call(`/media/${m.id}/subtitles`, { method: 'POST', body: content ? { lang: sub.lang, label: sub.label, content } : sub }), 'Subtitle added').then(() => setSub({ lang: '', label: '', url: '' }))

  return (
    <div className="border border-line rounded-lg p-4 space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        {m.episode && <span className="font-semibold">S{m.episode.season}:E{m.episode.episode} {m.episode.name}</span>}
        <LicenseBadge license={{ type: m.license_type }} verification={m.verification} />
        <span className={cx('text-[11px] font-semibold', m.availability === 'available' ? 'text-[#46d369]' : m.availability === 'unavailable' ? 'text-brand' : 'text-muted')}>
          {m.availability}{m.last_checked && ` · checked ${new Date(m.last_checked + 'Z').toLocaleString()}`}{m.check_error && ` · ${m.check_error}`}
        </span>
        <button className={cx(btnGhost, 'ml-auto !py-1')} onClick={() => act(() => call(`/media/${m.id}/check`, { method: 'POST' }), 'Availability checked')}><RefreshCw className="size-3.5" /> Recheck</button>
      </div>
      <p className="text-muted">{m.provider === 'commons' ? 'Wikimedia Commons' : 'Internet Archive'} · <a className="underline" href={m.page_url} target="_blank" rel="noreferrer">source page</a> · {m.sources.length} rendition(s) · {fmtTime(m.duration_sec || 0)}</p>
      <p className="text-muted">{m.attribution}</p>
      {m.territory_note && <p className="text-white/80"><b>Territory:</b> {m.territory_note}</p>}
      {m.license_type !== 'Unknown' && m.verification !== 'license-verified' && (
        <div className="space-y-2 bg-black/20 rounded p-3">
          <p>{m.verification === 'admin-approved' ? `Approved ${new Date(m.approved_at).toLocaleDateString()}.` : m.verification === 'rejected' ? 'Rejected — not streamable.' : 'Rights declared by the uploader — needs your review before it can stream.'}</p>
          <textarea className={cx(input, 'h-16')} placeholder="Rights note (required to approve)" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex gap-2">
            {m.verification !== 'admin-approved' && <button className={btnPrimary} disabled={!notes.trim()} onClick={() => patchMedia(m.id, { verification: 'admin-approved', rightsNotes: notes }, 'Approved for streaming')}><CheckCircle2 className="size-4" /> Approve</button>}
            {m.verification !== 'rejected' && <button className={btnDanger} onClick={() => patchMedia(m.id, { verification: 'rejected', rightsNotes: notes || undefined }, 'Rejected')}><XCircle className="size-4" /> Reject</button>}
          </div>
        </div>
      )}
      {cleared && m.rights_notes && <p className="text-xs text-muted">Rights note: {m.rights_notes}</p>}

      <div className="grid sm:grid-cols-4 gap-2 items-end">
        {[['intro_start', 'Intro starts'], ['intro_end', 'Intro ends'], ['credits_start', 'Credits start']].map(([k, label]) => (
          <label key={k} className="text-xs text-muted">{label}<input className={input} placeholder="s or m:ss" value={marks[k]} onChange={(e) => setMarks({ ...marks, [k]: e.target.value })} /></label>
        ))}
        <button className={btnGhost} onClick={() => patchMedia(m.id, Object.fromEntries(Object.entries(marks).map(([k, v]) => [k, toSec(v)])), 'Markers saved')}><Save className="size-4" /> Save markers</button>
      </div>

      <div className="space-y-2">
        <p className="font-medium">Subtitles ({m.subtitles.length})</p>
        <div className="flex flex-wrap gap-1.5">
          {m.subtitles.map((s) => (
            <span key={s.id} className="inline-flex items-center gap-1 bg-white/10 rounded px-2 py-0.5 text-xs">{s.label}<span className="text-muted">({s.lang})</span>
              <button aria-label={`Remove ${s.label}`} onClick={() => act(() => call(`/subtitles/${s.id}`, { method: 'DELETE' }), 'Subtitle removed')}><X className="size-3" /></button></span>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <input className={cx(input, '!w-24')} placeholder="Lang (en)" value={sub.lang} onChange={(e) => setSub({ ...sub, lang: e.target.value.trim() })} aria-label="Subtitle language code" />
          <input className={cx(input, '!w-36')} placeholder="Label (optional)" value={sub.label} onChange={(e) => setSub({ ...sub, label: e.target.value })} aria-label="Subtitle label" />
          <input className={cx(input, 'flex-1 min-w-48')} placeholder="https://… .srt/.vtt on an allowed host" value={sub.url} onChange={(e) => setSub({ ...sub, url: e.target.value.trim() })} aria-label="Subtitle URL" />
          <button className={btnGhost} disabled={!sub.lang || !sub.url} onClick={() => addSub()}><Plus className="size-4" /> Add URL</button>
          <label className={cx(btnGhost, !sub.lang && 'opacity-40 pointer-events-none', 'cursor-pointer')}><Upload className="size-4" /> Upload file
            <input type="file" accept=".srt,.vtt" className="hidden" onChange={async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) addSub(await f.text()) }} />
          </label>
        </div>
      </div>
      <div className="text-right">
        {confirm ? <span className="text-xs">Remove this video? <button className="text-brand font-semibold" onClick={() => act(() => call(`/media/${m.id}`, { method: 'DELETE' }), 'Video removed')}>Remove</button> <button className="text-muted" onClick={() => setConfirm(false)}>Cancel</button></span>
          : <button className="text-xs text-muted hover:text-brand" onClick={() => setConfirm(true)}>Remove this video</button>}
      </div>
    </div>
  )
}

// ── Bulk import ─────────────────────────────────────────────────────────────
const STATUS = {
  ready: ['Verified · will publish', 'border-[#46d369]/60 text-[#46d369]'],
  'needs-approval': ['Needs approval', 'border-[#f5b50a]/60 text-[#f5b50a]'],
  'unknown-duration': ['Length unknown', 'border-white/30 text-white/70'],
  duplicate: ['Duplicate', 'border-white/20 text-muted'],
  'too-short': ['Too short', 'border-white/20 text-muted'],
  extract: ['Trailer / clip', 'border-white/20 text-muted'],
  'not-film': ['Not a film', 'border-white/20 text-muted'],
  'not-playable': ['No browser-safe video', 'border-white/20 text-muted'],
  'rights-unclear': ['Rights unclear', 'border-brand/60 text-brand'],
  failed: ['Failed', 'border-brand/60 text-brand'],
  imported: ['Published', 'border-[#46d369]/60 text-[#46d369]'],
  draft: ['Draft', 'border-[#f5b50a]/60 text-[#f5b50a]'],
  skipped: ['Skipped', 'border-white/20 text-muted'],
}
const Pill = ({ s }) => { const [label, tone] = STATUS[s] || [s, 'border-white/20 text-muted']; return <span className={cx('inline-block border rounded px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap', tone)}>{label}</span> }

/** Poll a background job until it finishes. */
function useJob(call) {
  const [job, setJob] = useState(null)
  useEffect(() => {
    if (!job || job.status !== 'running') return
    const t = setTimeout(async () => { try { setJob(await call(`/bulk/jobs/${job.id}`)) } catch { /* keep polling */ } }, 1500)
    return () => clearTimeout(t)
  }, [job, call])
  return [job, setJob]
}

function Progress({ job, call, setJob }) {
  if (!job) return null
  const pct = job.kind === 'import' && job.total ? Math.round((job.done / job.total) * 100) : null
  return (
    <div className="bg-panel rounded-lg p-3 space-y-2" aria-live="polite">
      <div className="flex items-center gap-3 text-sm">
        {job.status === 'running' ? <Loader2 className="size-4 animate-spin" /> : job.status === 'done' ? <CheckCircle2 className="size-4 text-[#46d369]" /> : <AlertTriangle className="size-4 text-[#f5b50a]" />}
        <span className="flex-1">{job.message || job.status}{job.error && <span className="text-brand"> — {job.error}</span>}</span>
        {job.status === 'running' && <button className={btnGhost} onClick={async () => setJob(await call(`/bulk/jobs/${job.id}/cancel`, { method: 'POST' }))}><StopCircle className="size-4" /> Stop</button>}
      </div>
      {pct != null && <div className="h-1.5 bg-white/10 rounded"><div className="h-full bg-brand rounded transition-all" style={{ width: `${pct}%` }} /></div>}
      {job.counts && Object.keys(job.counts).length > 0 && <p className="text-xs text-muted flex flex-wrap gap-2">{Object.entries(job.counts).map(([k, n]) => <span key={k}><Pill s={k} /> {n}</span>)}</p>}
    </div>
  )
}

function BulkImport({ call }) {
  const [providers, setProviders] = useState([])
  const [form, setForm] = useState({ provider: 'commons', preset: 'pd-us-not-renewed', q: '', minMinutes: 40, limit: 100, requireFilm: true })
  const [scan, setScan] = useJob(call)
  const [imp, setImp] = useJob(call)
  const [selected, setSelected] = useState(new Set())
  const [filter, setFilter] = useState('eligible')
  const [opts, setOpts] = useState({ matchTmdb: true, importDeclared: false })
  const [err, setErr] = useState('')

  const [contactSet, setContactSet] = useState(true)
  useEffect(() => { call('/providers').then((r) => { setProviders(r.providers); setContactSet(r.contactSet) }).catch((e) => setErr(e.message)) }, [call])
  const prov = providers.find((p) => p.id === form.provider)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  const items = scan?.items || []
  const selectable = (i) => i.status === 'ready' || i.status === 'unknown-duration' || (i.status === 'needs-approval' && opts.importDeclared)
  // Pre-select everything importable when a scan finishes.
  useEffect(() => { if (scan?.status && scan.status !== 'running') setSelected(new Set(items.filter(selectable).map((i) => i.externalId))) }, [scan?.status, opts.importDeclared]) // eslint-disable-line
  const shown = items.filter((i) => filter === 'all' || (filter === 'eligible' ? ['ready', 'needs-approval', 'unknown-duration'].includes(i.status) : !['ready', 'needs-approval', 'unknown-duration'].includes(i.status)))
  const outcome = new Map((imp?.items || []).map((r) => [r.externalId, r]))

  const startScan = async (e) => {
    e.preventDefault(); setErr(''); setImp(null)
    try { setScan(await call('/bulk/scan', { method: 'POST', body: { ...form, minMinutes: Number(form.minMinutes), limit: Number(form.limit) } })) } catch (x) { setErr(x.message) }
  }
  const startImport = async () => {
    setErr('')
    const chosen = items.filter((i) => selected.has(i.externalId)).map(({ provider, externalId, title }) => ({ provider, externalId, title }))
    try { setImp(await call('/bulk/import', { method: 'POST', body: { items: chosen, minMinutes: Number(form.minMinutes), requireFilm: form.requireFilm, ...opts } })) } catch (x) { setErr(x.message) }
  }
  useEffect(() => { if (imp?.status && imp.status !== 'running') refreshLibrary() }, [imp?.status])

  return (
    <div className="space-y-4">
      <form onSubmit={startScan} className="bg-panel rounded-lg p-4 grid gap-3 md:grid-cols-6 items-end">
        <label className="text-xs text-muted md:col-span-2">Source
          <select className={cx(input, 'mt-1')} value={form.provider} onChange={(e) => { const p = providers.find((x) => x.id === e.target.value); setForm((f) => ({ ...f, provider: e.target.value, preset: p?.presets[0]?.id || '' })) }}>
            {providers.map((p) => <option key={p.id} value={p.id}>{p.name}{p.verifiesLicense ? ' — licences reviewed by source' : ' — uploader-declared licences'}</option>)}
          </select>
        </label>
        <label className="text-xs text-muted md:col-span-2">Collection
          <select className={cx(input, 'mt-1')} value={form.preset} onChange={set('preset')}>
            <option value="">All film collections</option>
            {(prov?.presets || []).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>
        <label className="text-xs text-muted md:col-span-2">Keywords (optional)
          <input className={cx(input, 'mt-1')} value={form.q} onChange={set('q')} placeholder="e.g. western, Hitchcock, noir" />
        </label>
        <label className="text-xs text-muted">Minimum length (min)
          <input type="number" min="1" max="240" className={cx(input, 'mt-1')} value={form.minMinutes} onChange={set('minMinutes')} />
        </label>
        <label className="text-xs text-muted">Stop after (eligible)
          <input type="number" min="1" max="500" className={cx(input, 'mt-1')} value={form.limit} onChange={set('limit')} />
        </label>
        <label className="text-sm flex items-center gap-2 md:col-span-3"><input type="checkbox" checked={form.requireFilm} onChange={set('requireFilm')} /> Only items the source categorises as films</label>
        <button className={cx(btnPrimary, 'justify-center')} disabled={scan?.status === 'running'}><Search className="size-4" /> Scan</button>
      </form>
      <Notice>
        <p><b>Verified</b> titles have a licence reviewed by the source: Creative Commons on Wikimedia Commons, or a Commons public-domain rationale (e.g. “PD US not renewed”) for a film released long enough ago that the {server.territory} term has also ended. They are published on import.</p>
        <p><b>Needs approval</b> means the uploader declared the licence (e.g. most Internet Archive items). These are only imported as drafts if you tick the option, and stay hidden until you approve them in the Approvals tab.</p>
        <p>Every import re-reads the source, rechecks the length and licence, checks the video is reachable, and skips duplicates already in the library.</p>
      </Notice>
      {!contactSet && (
        <Notice tone="warn" title="Set CONTACT_URL for faster imports">
          <p>Wikimedia asks automated clients to say how to contact their operator and throttles anonymous ones much harder (HTTP 429), which slows bulk imports. Add <code>CONTACT_URL=</code> with a web page or email address of yours to the server’s <code>.env</code> and restart.</p>
        </Notice>
      )}
      {err && <Notice tone="error">{err}</Notice>}
      <Progress job={scan} call={call} setJob={setScan} />
      {items.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {[['eligible', 'Importable'], ['rejected', 'Excluded'], ['all', 'All']].map(([id, label]) => <button key={id} className={cx(btn, filter === id ? 'bg-white text-black' : 'border border-white/20')} onClick={() => setFilter(id)}>{label}</button>)}
            <span className="text-muted ml-2">{selected.size} selected</span>
            <button className={btnGhost} onClick={() => setSelected(new Set(items.filter(selectable).map((i) => i.externalId)))}>Select importable</button>
            <button className={btnGhost} onClick={() => setSelected(new Set())}>Clear</button>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={opts.matchTmdb} onChange={(e) => setOpts((o) => ({ ...o, matchTmdb: e.target.checked }))} /> Match TMDB metadata (only exact title + year)</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={opts.importDeclared} onChange={(e) => setOpts((o) => ({ ...o, importDeclared: e.target.checked }))} /> Also import drafts that need approval</label>
            <button className={cx(btnPrimary, 'ml-auto')} disabled={!selected.size || imp?.status === 'running' || scan?.status === 'running'} onClick={startImport}><Upload className="size-4" /> Import {selected.size} selected</button>
          </div>
          <Progress job={imp} call={call} setJob={setImp} />
          <ul className="divide-y divide-line bg-panel rounded-lg">
            {shown.map((i) => {
              const r = outcome.get(i.externalId)
              return (
                <li key={i.externalId} className="flex gap-3 p-2 items-center">
                  <input type="checkbox" aria-label={`Select ${i.title}`} disabled={!selectable(i)} checked={selected.has(i.externalId)} onChange={(e) => setSelected((s) => { const n = new Set(s); e.target.checked ? n.add(i.externalId) : n.delete(i.externalId); return n })} />
                  <img src={i.thumb} alt="" loading="lazy" className="w-24 aspect-video object-cover rounded bg-black shrink-0" onError={(e) => { e.currentTarget.style.visibility = 'hidden' }} />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium truncate">{i.title} <span className="text-muted font-normal">{i.year || ''}</span></p>
                    <p className="text-xs text-muted truncate">{i.durationSec ? `${Math.round(i.durationSec / 60)} min · ` : ''}{i.license?.type}{i.hasCaptions ? ' · subtitles' : ''}</p>
                    <p className="text-xs text-white/60 line-clamp-1">{r ? r.reason : i.reason}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <Pill s={r ? r.outcome : i.status} />
                    <a href={i.pageUrl} target="_blank" rel="noreferrer noopener" className="text-xs text-muted hover:text-white inline-flex items-center gap-1">Source <ExternalLink className="size-3" /></a>
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}

function Approvals({ call }) {
  const [rows, setRows] = useState(null)
  const [sel, setSel] = useState(new Set())
  const [note, setNote] = useState('')
  const [msg, setMsg] = useState(null)
  const load = useCallback(() => call('/pending').then((r) => setRows(r.media)).catch((e) => setMsg({ tone: 'error', text: e.message })), [call])
  useEffect(() => { load() }, [load])
  const approve = async () => {
    try {
      const r = await call('/bulk/approve', { method: 'POST', body: { mediaIds: [...sel], rightsNotes: note } })
      setMsg({ tone: 'ok', text: `Approved ${r.approved} video${r.approved === 1 ? '' : 's'}; ${r.titles} title${r.titles === 1 ? '' : 's'} updated.` }); setSel(new Set()); load(); refreshLibrary()
    } catch (e) { setMsg({ tone: 'error', text: e.message }) }
  }
  if (!rows) return <Loader2 className="size-6 animate-spin" />
  return (
    <div className="space-y-4">
      <Notice tone="warn" title="Approve only what you are confident about">
        <p>These videos were imported with a licence declared by the uploader. Check each source page and the territory note. Your rights note is stored with every approved video.</p>
      </Notice>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {!rows.length ? <p className="text-muted">Nothing is waiting for approval.</p> : (
        <>
          <div className="flex flex-wrap gap-2 items-center text-sm">
            <button className={btnGhost} onClick={() => setSel(new Set(rows.map((r) => r.id)))}>Select all ({rows.length})</button>
            <button className={btnGhost} onClick={() => setSel(new Set())}>Clear</button>
            <span className="text-muted">{sel.size} selected</span>
          </div>
          <ul className="divide-y divide-line bg-panel rounded-lg">
            {rows.map((r) => (
              <li key={r.id} className="flex gap-3 p-3 items-start">
                <input type="checkbox" className="mt-1" aria-label={`Select ${r.title}`} checked={sel.has(r.id)} onChange={(e) => setSel((s) => { const n = new Set(s); e.target.checked ? n.add(r.id) : n.delete(r.id); return n })} />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium">{r.title} <span className="text-muted">{r.year || ''}</span> <span className="text-xs text-muted">· {r.license_type} · {r.provider}{r.duration_sec ? ` · ${Math.round(r.duration_sec / 60)} min` : ''}</span></p>
                  {r.territory_note && <p className="text-xs text-white/70 mt-1">{r.territory_note}</p>}
                </div>
                <a href={r.page_url} target="_blank" rel="noreferrer noopener" className="text-xs text-muted hover:text-white inline-flex items-center gap-1 shrink-0">Source <ExternalLink className="size-3" /></a>
              </li>
            ))}
          </ul>
          <textarea className={cx(input, 'min-h-20')} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Rights note, e.g. “US public domain: no copyright notice (checked the opening titles); released 1959, over 50 years ago for the UAE.”" aria-label="Rights note" />
          <button className={btnPrimary} disabled={!sel.size || note.trim().length < 10} onClick={approve}><CheckCircle2 className="size-4" /> Approve {sel.size} selected</button>
        </>
      )}
    </div>
  )
}

function ImportLog({ call }) {
  const [outcome, setOutcome] = useState('failed')
  const [history, setHistory] = useState(false)
  const [rows, setRows] = useState(null)
  useEffect(() => { setRows(null); call(`/bulk/report?outcome=${outcome}${history ? '&history=1' : ''}`).then((r) => setRows(r.entries)).catch(() => setRows([])) }, [call, outcome, history])
  return (
    <div className="space-y-3">
      <div className="flex gap-2 text-sm">
        {['failed', 'skipped', 'imported', 'draft'].map((o) => <button key={o} className={cx(btn, outcome === o ? 'bg-white text-black' : 'border border-white/20')} onClick={() => setOutcome(o)}><Pill s={o} /></button>)}
      </div>
      {outcome === 'failed' && (
        <label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" checked={history} onChange={(e) => setHistory(e.target.checked)} /> Include attempts that later succeeded (full history)</label>
      )}
      {!rows ? <Loader2 className="size-6 animate-spin" /> : !rows.length ? <p className="text-muted text-sm">No {outcome} imports.</p> : (
        <ul className="divide-y divide-line bg-panel rounded-lg text-sm">
          {rows.map((r) => (
            <li key={r.id} className="p-3 flex gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium truncate">{r.title || r.external_id}</p>
                <p className="text-xs text-white/70">{r.reason}{r.attempts > 1 ? ` · ${r.attempts} attempts` : ''}</p>
              </div>
              <span className="text-xs text-muted shrink-0">{r.provider} · {r.at.slice(0, 16).replace('T', ' ')}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function Admin() {
  const { token, call, login, logout } = useAdminApi()
  const [tab, setTab] = useState('library')
  const [openId, setOpenId] = useState(null)
  return (
    <div className="pt-20 md:pt-28 px-4 md:px-8 max-w-6xl mx-auto min-h-screen pb-12 space-y-6">
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <h1 className="text-3xl md:text-4xl font-semibold flex items-center gap-3"><ShieldCheck className="size-8" /> Content manager</h1>
          <p className="text-sm text-muted mt-1">Import public-domain and openly licensed titles. Licence screening for territory <b className="text-white">{server.territory}</b>.</p>
        </div>
        {token && <button className={cx(btnGhost, 'ml-auto')} onClick={logout}><LogOut className="size-4" /> Sign out</button>}
      </div>
      {!token ? <Login onLogin={login} /> : (
        <>
          <div className="flex gap-1 md:gap-2 border-b border-line overflow-x-auto">
            {[['library', 'Library', Library], ['bulk', 'Bulk import', Layers], ['approvals', 'Approvals', ListChecks], ['discover', 'Discover', Compass], ['report', 'Import log', FileWarning]].map(([id, label, Icon]) => (
              <button key={id} onClick={() => setTab(id)} className={cx('flex items-center gap-2 px-3 md:px-4 py-2 -mb-px border-b-2 font-medium whitespace-nowrap', tab === id ? 'border-brand text-white' : 'border-transparent text-muted hover:text-white')}><Icon className="size-4" />{label}</button>
            ))}
          </div>
          {tab === 'library' && <LibraryTab call={call} openId={openId} setOpenId={setOpenId} />}
          {tab === 'bulk' && <BulkImport call={call} />}
          {tab === 'approvals' && <Approvals call={call} />}
          {tab === 'report' && <ImportLog call={call} />}
          {tab === 'discover' && <Discover call={call} onImported={(t) => { refreshLibrary(); setTab('library'); setOpenId(t.id) }} />}
          <p className="text-xs text-[#666]">This tool screens licences; it is not legal advice. Public-domain status differs by country — approve only titles you are confident can be streamed where you operate.</p>
        </>
      )}
    </div>
  )
}
