import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, ChevronDown, Flag, MessageCircle, Phone, User, Tv, Download, CreditCard, ShieldCheck, Wifi, Image as ImageIcon } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { cx } from '../components/ui'

const FAQ = [
  { cat: 'Watching', icon: Tv, q: 'Why won’t my video play?', a: 'Check your internet connection, then reload the page. If a title still won’t start, open the player’s menu and lower the quality, or use “Report an Issue” so we can investigate. Browser extensions that block media can also stop playback.' },
  { cat: 'Watching', icon: Wifi, q: 'How do I fix buffering?', a: 'NetGo adapts quality to your connection automatically (Auto). For slower networks choose a lower quality from the gear menu in the player, or set “Default video quality” to Low in Account → Playback.' },
  { cat: 'Watching', icon: Tv, q: 'How do subtitles work?', a: 'Open the speech-bubble menu in the player to choose a subtitle language, or load your own .vtt file. Text size and background can be changed in Account → Subtitles.' },
  { cat: 'Watching', icon: Tv, q: 'What keyboard shortcuts does the player support?', a: 'Space or K: play/pause · ←/→: seek 10s · ↑/↓: volume · M: mute · F: fullscreen · C: toggle subtitles · N: next episode · Esc: exit.' },
  { cat: 'Account', icon: User, q: 'How do I add or edit a profile?', a: 'Choose “Manage Profiles” from the profile menu, or go to Account → Profiles. Each account can have up to 5 profiles, including Kids profiles with age-appropriate titles only.' },
  { cat: 'Account', icon: ShieldCheck, q: 'What is a Kids profile?', a: 'Kids profiles only show titles rated for ages 7 and under, and hide mature games and rows. You can change any profile’s maturity rating in its settings.' },
  { cat: 'Account', icon: CreditCard, q: 'How do I change my plan?', a: 'Go to Account → Membership and choose a plan. Billing is not active in this build, so changes take effect immediately with no charge.' },
  { cat: 'Downloads', icon: Download, q: 'How do downloads work?', a: 'Tap the download button on a title or episode. Downloads appear in More → Downloads, where you can pause, resume or delete them. Offline playback requires a licensed DRM backend; this build simulates the download flow.' },
  { cat: 'My List', icon: Tv, q: 'Where is My List saved?', a: 'My List, ratings, reminders and Continue Watching are saved per profile in this browser, so each person in your household has their own.' },
  { cat: 'Content', icon: Tv, q: 'Where does the movie information come from?', a: 'When TMDB credentials are configured, metadata and artwork come from The Movie Database (TMDB). Otherwise NetGo shows its original demo catalog.' },
]

export default function Help() {
  const { openReport, reports } = useApp()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(null)
  const [cat, setCat] = useState('All')
  const cats = ['All', ...new Set(FAQ.map((f) => f.cat))]
  const results = useMemo(() => {
    const lq = q.toLowerCase().trim()
    return FAQ.filter((f) => (cat === 'All' || f.cat === cat) && (!lq || (f.q + f.a).toLowerCase().includes(lq)))
  }, [q, cat])

  return (
    <div className="pt-14 md:pt-[68px] min-h-screen">
      <div className="bg-gradient-to-b from-[#2a0a0c] to-ink px-4 md:px-8 py-12 md:py-16 text-center">
        <h1 className="text-3xl md:text-5xl font-bold mb-6">How can we help?</h1>
        <div className="max-w-xl mx-auto flex items-center bg-white rounded text-black px-3">
          <Search className="size-5 text-black/50" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a question, topic or issue" aria-label="Search help articles" className="flex-1 bg-transparent outline-none px-2 py-3" />
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 md:px-8 py-8">
        <div className="flex flex-wrap gap-2 mb-6">
          {cats.map((c) => (
            <button key={c} onClick={() => setCat(c)} className={cx('px-4 py-1.5 rounded-full text-sm border', cat === c ? 'bg-white text-black border-white font-semibold' : 'border-white/30 hover:border-white')}>{c}</button>
          ))}
        </div>

        <ul className="divide-y divide-line border-y border-line mb-12">
          {results.length === 0 && <li className="py-8 text-center text-muted">No articles match “{q}”. Try other words or contact us below.</li>}
          {results.map((f) => {
            const isOpen = open === f.q
            return (
              <li key={f.q}>
                <button onClick={() => setOpen(isOpen ? null : f.q)} aria-expanded={isOpen} className="w-full flex items-center gap-3 py-4 text-left hover:text-white text-white/90">
                  <f.icon className="size-5 text-muted shrink-0" />
                  <span className="flex-1 font-medium">{f.q}</span>
                  <ChevronDown className={cx('size-5 transition-transform', isOpen && 'rotate-180')} />
                </button>
                {isOpen && <p className="pb-5 pl-8 text-muted leading-relaxed animate-fade-in">{f.a}</p>}
              </li>
            )
          })}
        </ul>

        <h2 className="text-xl font-semibold mb-4">Need more help?</h2>
        <div className="grid sm:grid-cols-3 gap-3 mb-12">
          <button onClick={() => openReport({ context: 'Help Center' })} className="bg-panel hover:bg-panel-2 rounded-lg p-5 text-left">
            <Flag className="size-6 mb-3 text-brand" /><span className="block font-semibold">Report an issue</span><span className="text-sm text-muted">Attach a screenshot so we can see what you see.</span>
          </button>
          <a href="mailto:support@netgo.example" className="bg-panel hover:bg-panel-2 rounded-lg p-5">
            <MessageCircle className="size-6 mb-3" /><span className="block font-semibold">Email us</span><span className="text-sm text-muted">support@netgo.example</span>
          </a>
          <a href="tel:+18005550199" className="bg-panel hover:bg-panel-2 rounded-lg p-5">
            <Phone className="size-6 mb-3" /><span className="block font-semibold">Call us</span><span className="text-sm text-muted">1-800-555-0199 (demo)</span>
          </a>
        </div>

        <h2 className="text-xl font-semibold mb-4">Your reports</h2>
        {reports.length === 0 ? (
          <p className="text-muted text-sm">You haven’t reported any issues. <button onClick={() => openReport({ context: 'Help Center' })} className="underline hover:text-white">Report one now</button>.</p>
        ) : (
          <ul className="space-y-2">
            {reports.map((r) => (
              <li key={r.id} className="bg-panel rounded-lg p-4 flex gap-4 items-start">
                {r.screenshot ? <img src={r.screenshot} alt="Attached screenshot" className="w-28 aspect-video object-cover rounded shrink-0" /> : <span className="w-28 aspect-video rounded bg-white/5 grid place-items-center shrink-0"><ImageIcon className="size-5 text-muted" /></span>}
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{r.typeLabel} <span className="text-xs text-muted font-mono ml-1">{r.id}</span></p>
                  <p className="text-xs text-muted">{new Date(r.at).toLocaleString()} · {r.context} · {r.profile}</p>
                  {r.description && <p className="text-sm text-white/80 mt-1 line-clamp-2">{r.description}</p>}
                </div>
                <span className="text-xs bg-[#2f6fed]/20 text-[#8db0ff] rounded px-2 py-1 shrink-0">{r.status}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-[#666] mt-10">Looking for your account? <Link to="/account" className="underline">Go to Account Settings</Link>.</p>
      </div>
    </div>
  )
}
