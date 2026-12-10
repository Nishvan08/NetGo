import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Link } from 'react-router-dom'
import { Pencil, Plus, Database, CheckCircle2, AlertTriangle, Library, Trash2, ShieldCheck, RefreshCw, Copy, Eye, EyeOff } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { ProfileEditor } from '../components/ProfileGate'
import { Avatar, cx } from '../components/ui'
import { tmdbConfigured, usingTmdb } from '../lib/catalog'
import { server, libraryItems } from '../lib/api'
import { syncKey, syncStatus, linkSyncCode, disableSync, enableSync } from '../lib/sync'

/** Server-side backup of profiles and viewing progress, shared between devices with a sync code. */
function SyncPanel() {
  const { toast } = useApp()
  const [key, setKey] = useState(syncKey)
  const [show, setShow] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  if (!server.online) return <p className="text-sm text-muted">Sync needs the NetGo server. Progress is kept in this browser until it’s back.</p>
  const run = async (fn, msg) => { setBusy(true); try { await fn(); toast(msg, { icon: 'check' }); setKey(syncKey()) } catch (e) { toast(e.message, { icon: 'error' }) } finally { setBusy(false) } }
  return (
    <div className="space-y-3 text-sm">
      {key ? (
        <>
          <p className="flex items-center gap-2"><CheckCircle2 className="size-4 text-[#46d369]" /> Profiles, Continue Watching, history and My List are saved on the server{syncStatus.lastSync ? ` · last synced ${new Date(syncStatus.lastSync).toLocaleTimeString()}` : ''}.</p>
          {syncStatus.error && <p className="text-brand">Last sync failed: {syncStatus.error}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <code className="bg-[#2a2a2a] rounded px-3 py-2 font-mono text-xs break-all">{show ? key : '•'.repeat(24)}</code>
            <button className="border border-white/30 rounded px-3 py-2 hover:border-white" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide sync code' : 'Show sync code'}>{show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button>
            <button className="flex items-center gap-2 border border-white/30 rounded px-3 py-2 hover:border-white" onClick={() => navigator.clipboard.writeText(key).then(() => toast('Sync code copied', { icon: 'check' }))}><Copy className="size-4" /> Copy code</button>
          </div>
          <p className="text-muted">Enter this code on another device or a new NetGo address to continue where you left off. Treat it like a password.</p>
        </>
      ) : <p className="text-muted">Sync is off on this device — progress is only stored in this browser.</p>}
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); run(async () => { await linkSyncCode(code); location.reload() }, 'Linked — loading your profiles') }}>
        <input className="flex-1 min-w-56 bg-[#2a2a2a] rounded px-3 py-2 outline-none border border-transparent focus:border-white/50" placeholder="Sync code from another device" value={code} onChange={(e) => setCode(e.target.value)} aria-label="Sync code from another device" />
        <button className="flex items-center gap-2 border border-white/30 rounded px-4 py-2 hover:border-white disabled:opacity-40" disabled={!code.trim() || busy}><RefreshCw className="size-4" /> Use this code</button>
      </form>
      {key
        ? <button className="text-muted hover:text-white underline" onClick={() => { disableSync(); setKey(null); toast('Sync turned off on this device') }}>Turn off sync on this device</button>
        : <button className="text-muted hover:text-white underline" disabled={busy} onClick={() => run(enableSync, 'Sync turned on')}>Turn sync on</button>}
    </div>
  )
}


function Section({ id, title, children, desc }) {
  return (
    <section id={id} className="grid md:grid-cols-[220px_1fr] gap-3 md:gap-8 py-7 border-t border-line scroll-mt-24">
      <div>
        <h2 className="text-muted uppercase tracking-wide text-sm font-semibold">{title}</h2>
        {desc && <p className="text-xs text-[#777] mt-1">{desc}</p>}
      </div>
      <div className="space-y-4 min-w-0">{children}</div>
    </section>
  )
}

function Toggle({ label, desc, checked, onChange }) {
  return (
    <label className="flex items-center justify-between gap-6 cursor-pointer">
      <span><span className="block">{label}</span>{desc && <span className="block text-xs text-muted">{desc}</span>}</span>
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
        className={cx('relative w-11 h-6 rounded-full shrink-0 transition-colors', checked ? 'bg-brand' : 'bg-white/25')}>
        <span className={cx('absolute top-0.5 size-5 rounded-full bg-white transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
      </button>
    </label>
  )
}

export default function Account() {
  const { settings, updateSettings, profiles, profile, clearHistory, resetEverything, toast, continueWatching } = useApp()
  const [editing, setEditing] = useState(null)
  const [email, setEmail] = useState(settings.email)
  const [emailErr, setEmailErr] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)
  const { hash } = useLocation()

  useEffect(() => { if (hash) setTimeout(() => document.querySelector(hash)?.scrollIntoView({ behavior: 'smooth' }), 100) }, [hash])

  const saveEmail = (e) => {
    e.preventDefault()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setEmailErr('Enter a valid email address.')
    setEmailErr(''); updateSettings({ email }); toast('Email updated')
  }
  return (
    <div className="pt-20 md:pt-28 px-4 md:px-8 max-w-5xl mx-auto min-h-screen pb-10">
      <h1 className="text-3xl md:text-4xl font-semibold mb-1">Account</h1>
      <p className="text-sm text-muted mb-6 flex items-center gap-2">Member since {new Date(settings.memberSince).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>

      <Section title="Membership" desc="Free — no billing.">
        <form onSubmit={saveEmail} className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1">
            <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" aria-label="Email" className={cx('w-full bg-[#2a2a2a] rounded px-3 py-2 outline-none border', emailErr ? 'border-brand' : 'border-transparent focus:border-white/50')} />
            {emailErr && <p className="text-xs text-brand mt-1">{emailErr}</p>}
          </div>
          <button className="border border-white/40 rounded px-4 py-2 text-sm hover:border-white">Change email</button>
        </form>
        <p className="text-sm text-muted">NetGo is a free personal streaming library — there is no subscription or billing. Everything you can play here is public domain or openly licensed.</p>
      </Section>

      <Section id="profiles" title="Profiles" desc="Up to 5 profiles per account.">
        <ul className="divide-y divide-line bg-panel rounded-lg">
          {profiles.map((p) => (
            <li key={p.id} className="flex items-center gap-3 p-3">
              <Avatar avatar={p.avatar} className="size-10" />
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{p.name} {p.id === profile.id && <span className="text-xs text-muted">(you)</span>}</p>
                <p className="text-xs text-muted">{p.kids ? 'Kids profile' : p.maturity >= 18 ? 'All maturity ratings' : `Up to ${p.maturity}+`} · {p.language}</p>
              </div>
              <button onClick={() => setEditing(p)} className="flex items-center gap-1.5 text-sm text-muted hover:text-white px-2 py-1"><Pencil className="size-4" /> Edit</button>
            </li>
          ))}
        </ul>
        {profiles.length < 5 && <button onClick={() => setEditing('new')} className="flex items-center gap-2 text-sm border border-white/30 rounded px-4 py-2 hover:border-white"><Plus className="size-4" /> Add profile</button>}
      </Section>

      <Section title="Playback">
        <Toggle label="Autoplay next episode" desc="Start the next episode automatically on all devices." checked={settings.autoplayNext} onChange={(v) => updateSettings({ autoplayNext: v })} />
        <Toggle label="Autoplay previews" desc="Play muted previews while browsing." checked={settings.autoplayPreviews} onChange={(v) => updateSettings({ autoplayPreviews: v })} />
        <label className="flex items-center justify-between gap-6">
          <span>Default video quality</span>
          <select className="ng-select" value={settings.quality} onChange={(e) => updateSettings({ quality: e.target.value })}>
            <option value="auto">Auto (recommended)</option><option value="low">Low – saves data</option><option value="high">High</option>
          </select>
        </label>
      </Section>

      <Section title="Subtitles" desc="Appearance applies on this device.">
        <label className="flex items-center justify-between gap-6">
          <span>Default subtitle language</span>
          <select className="ng-select" value={settings.subtitleLang} onChange={(e) => updateSettings({ subtitleLang: e.target.value })}>
            <option value="off">Off</option><option value="en">English</option><option value="ar">العربية</option><option value="es">Español</option><option value="fr">Français</option><option value="de">Deutsch</option><option value="hi">हिन्दी</option>
          </select>
        </label>
        <label className="flex items-center justify-between gap-6">
          <span>Text size</span>
          <select className="ng-select" value={settings.subtitleSize} onChange={(e) => updateSettings({ subtitleSize: e.target.value })}>
            <option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option>
          </select>
        </label>
        <Toggle label="Subtitle background" checked={settings.subtitleBg} onChange={(v) => updateSettings({ subtitleBg: v })} />
        <div className={cx('rounded-lg bg-[url(https://picsum.photos/seed/ng-sub-preview/800/200)] bg-cover h-24 grid place-items-end pb-3', `cue-${settings.subtitleSize}`)}>
          <span className={cx('px-2 py-0.5 rounded-sm', settings.subtitleBg && 'bg-black/75', settings.subtitleSize === 'small' ? 'text-sm' : settings.subtitleSize === 'large' ? 'text-2xl' : 'text-lg')} style={{ textShadow: '0 0 4px #000' }}>This is how subtitles will look.</span>
        </div>
      </Section>

      <Section title="Content source">
        {!server.online && (
          <div className="rounded-lg p-4 border border-brand/50 bg-brand/5 text-sm">
            <p className="font-medium flex items-center gap-2"><AlertTriangle className="size-4 text-brand" /> NetGo server offline</p>
            <p className="text-muted mt-1">Start it with <code className="text-white">npm run dev</code> (development) or <code className="text-white">npm start</code> (production). Without it there is no TMDB data and nothing to play.</p>
          </div>
        )}
        <div className={cx('rounded-lg p-4 border', usingTmdb() ? 'border-[#46d369]/40 bg-[#46d369]/5' : 'border-[#f5b50a]/40 bg-[#f5b50a]/5')}>
          <p className="font-medium flex items-center gap-2">
            {usingTmdb() ? <CheckCircle2 className="size-4 text-[#46d369]" /> : <AlertTriangle className="size-4 text-[#f5b50a]" />}
            {usingTmdb() ? `Metadata from TMDB (region ${server.region})` : tmdbConfigured() ? 'TMDB requests are failing — showing the demo catalog' : 'Demo catalog (TMDB not configured on the server)'}
          </p>
          {!usingTmdb() && server.online && (
            <p className="text-sm text-muted mt-2">Set <code className="text-white">TMDB_READ_TOKEN</code> (or <code className="text-white">TMDB_API_KEY</code>) in the server’s <code className="text-white">.env</code> and restart. Get one free at <a className="underline" href="https://www.themoviedb.org/settings/api" target="_blank" rel="noreferrer">themoviedb.org/settings/api</a>. The key stays on the server.</p>
          )}
        </div>
        <div className="rounded-lg p-4 border border-line bg-panel">
          <p className="font-medium flex items-center gap-2"><Library className="size-4" /> NetGo library: {libraryItems().length} title{libraryItems().length === 1 ? '' : 's'} ready to stream</p>
          <p className="text-sm text-muted mt-1">Titles from the Internet Archive and Wikimedia Commons whose licence has been verified or approved. Other titles show their details and trailers only. Licence checks use territory <b className="text-white">{server.territory}</b>.</p>
          {server.admin && <Link to="/admin" className="inline-flex items-center gap-2 mt-3 text-sm border border-white/30 rounded px-4 py-2 hover:border-white"><ShieldCheck className="size-4" /> Open content manager</Link>}
        </div>
      </Section>

      <Section title="Sync & backup" desc="Keep your progress across devices.">
        <SyncPanel />
      </Section>

      <Section title="Privacy & data" desc="Stored in this browser, and on your NetGo server when sync is on.">
        <div className="flex flex-wrap gap-3">
          <button onClick={clearHistory} disabled={!continueWatching.length} className="flex items-center gap-2 border border-white/30 rounded px-4 py-2 text-sm hover:border-white disabled:opacity-40"><Database className="size-4" /> Clear viewing activity</button>
          {confirmReset ? (
            <span className="flex items-center gap-2 text-sm">
              Remove all profiles, lists and settings?
              <button onClick={resetEverything} className="bg-brand rounded px-3 py-2 font-semibold">Reset</button>
              <button onClick={() => setConfirmReset(false)} className="px-3 py-2 text-muted hover:text-white">Cancel</button>
            </span>
          ) : (
            <button onClick={() => setConfirmReset(true)} className="flex items-center gap-2 border border-brand/60 text-brand rounded px-4 py-2 text-sm hover:bg-brand/10"><Trash2 className="size-4" /> Reset all NetGo data</button>
          )}
        </div>
      </Section>

      {editing && <ProfileEditor profile={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
