import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Pencil, Plus, Database, CheckCircle2, AlertTriangle, Link2, Trash2 } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { ProfileEditor } from '../components/ProfileGate'
import { Avatar, cx } from '../components/ui'
import { TMDB_CONFIGURED, usingTmdb } from '../lib/catalog'

const PLANS = [
  { id: 'basic', name: 'Basic', price: '$6.99', quality: '720p', screens: 1 },
  { id: 'standard', name: 'Standard', price: '$15.49', quality: '1080p', screens: 2 },
  { id: 'premium', name: 'Premium', price: '$22.99', quality: '4K + HDR', screens: 4 },
]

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
  const [streamUrl, setStreamUrl] = useState(settings.customStreamUrl)
  const [streamErr, setStreamErr] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)
  const { hash } = useLocation()

  useEffect(() => { if (hash) setTimeout(() => document.querySelector(hash)?.scrollIntoView({ behavior: 'smooth' }), 100) }, [hash])

  const saveEmail = (e) => {
    e.preventDefault()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setEmailErr('Enter a valid email address.')
    setEmailErr(''); updateSettings({ email }); toast('Email updated')
  }
  const saveStream = (e) => {
    e.preventDefault()
    const v = streamUrl.trim()
    if (v) {
      try {
        const u = new URL(v)
        if (!['https:', 'http:'].includes(u.protocol)) throw new Error()
      } catch { return setStreamErr('Enter a full http(s) URL to an .m3u8 or .mp4 you have rights to play.') }
    }
    setStreamErr(''); updateSettings({ customStreamUrl: v }); toast(v ? 'Custom stream saved — it will be used for all playback' : 'Using NetGo demo streams')
  }

  return (
    <div className="pt-20 md:pt-28 px-4 md:px-8 max-w-5xl mx-auto min-h-screen pb-10">
      <h1 className="text-3xl md:text-4xl font-semibold mb-1">Account</h1>
      <p className="text-sm text-muted mb-6 flex items-center gap-2">Member since {new Date(settings.memberSince).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>

      <Section title="Membership" desc="Billing is not active in this build.">
        <form onSubmit={saveEmail} className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1">
            <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" aria-label="Email" className={cx('w-full bg-[#2a2a2a] rounded px-3 py-2 outline-none border', emailErr ? 'border-brand' : 'border-transparent focus:border-white/50')} />
            {emailErr && <p className="text-xs text-brand mt-1">{emailErr}</p>}
          </div>
          <button className="border border-white/40 rounded px-4 py-2 text-sm hover:border-white">Change email</button>
        </form>
        <div className="grid sm:grid-cols-3 gap-3">
          {PLANS.map((p) => (
            <button key={p.id} onClick={() => { updateSettings({ plan: p.id }); toast(`Plan changed to ${p.name}`) }}
              className={cx('text-left rounded-lg p-4 border-2 transition-colors', settings.plan === p.id ? 'border-brand bg-brand/10' : 'border-line hover:border-white/40')}>
              <span className="flex items-center justify-between font-semibold">{p.name}{settings.plan === p.id && <CheckCircle2 className="size-4 text-brand" />}</span>
              <span className="block text-xl font-bold mt-1">{p.price}<span className="text-xs font-normal text-muted">/mo</span></span>
              <span className="block text-xs text-muted mt-1">{p.quality} · {p.screens} screen{p.screens > 1 ? 's' : ''}</span>
            </button>
          ))}
        </div>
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
        <form onSubmit={saveStream} className="bg-panel rounded-lg p-4 space-y-2">
          <p className="font-medium flex items-center gap-2"><Link2 className="size-4" /> Custom stream URL</p>
          <p className="text-xs text-muted">Use your own licensed HLS (.m3u8) or MP4 source for every title. Leave empty to use NetGo’s legally hosted demo streams.</p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input value={streamUrl} onChange={(e) => setStreamUrl(e.target.value)} placeholder="https://example.com/stream/master.m3u8" aria-label="Custom stream URL"
              className={cx('flex-1 bg-[#2a2a2a] rounded px-3 py-2 outline-none border text-sm', streamErr ? 'border-brand' : 'border-transparent focus:border-white/50')} />
            <button className="bg-white text-black rounded px-4 py-2 text-sm font-semibold">Save</button>
          </div>
          {streamErr && <p className="text-xs text-brand">{streamErr}</p>}
        </form>
      </Section>

      <Section title="Subtitles" desc="Appearance applies on this device.">
        <label className="flex items-center justify-between gap-6">
          <span>Default subtitle language</span>
          <select className="ng-select" value={settings.subtitleLang} onChange={(e) => updateSettings({ subtitleLang: e.target.value })}>
            <option value="off">Off</option><option value="en">English</option><option value="es">Español</option><option value="hi">हिन्दी</option>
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
        <div className={cx('rounded-lg p-4 border', usingTmdb() ? 'border-[#46d369]/40 bg-[#46d369]/5' : 'border-[#f5b50a]/40 bg-[#f5b50a]/5')}>
          <p className="font-medium flex items-center gap-2">
            {usingTmdb() ? <CheckCircle2 className="size-4 text-[#46d369]" /> : <AlertTriangle className="size-4 text-[#f5b50a]" />}
            {usingTmdb() ? 'Connected to TMDB' : TMDB_CONFIGURED ? 'TMDB credentials were rejected — using demo catalog' : 'Demo catalog (no TMDB credentials)'}
          </p>
          {!usingTmdb() && (
            <div className="text-sm text-muted mt-2 space-y-1">
              <p>To load real movie & TV metadata and artwork:</p>
              <ol className="list-decimal ml-5 space-y-1">
                <li>Create a free API key at <a className="underline" href="https://www.themoviedb.org/settings/api" target="_blank" rel="noreferrer">themoviedb.org/settings/api</a>.</li>
                <li>Copy <code className="text-white">.env.example</code> to <code className="text-white">.env.local</code> in the project root.</li>
                <li>Set <code className="text-white">VITE_TMDB_READ_TOKEN</code> (or <code className="text-white">VITE_TMDB_API_KEY</code>) and restart <code className="text-white">npm run dev</code>.</li>
              </ol>
            </div>
          )}
        </div>
      </Section>

      <Section title="Privacy & data" desc="Stored locally in this browser.">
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
