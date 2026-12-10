import { useState } from 'react'
import { Pencil, Plus, Trash2, X, Lock } from 'lucide-react'
import { AVATARS, useApp } from '../context/AppContext'
import { Avatar, Logo, cx, useEscape } from './ui'

const MATURITY = [
  { value: 7, label: 'Kids (U, U/A 7+, PG)' },
  { value: 13, label: 'Teens (up to U/A 13+, PG-13)' },
  { value: 16, label: 'Older teens (up to U/A 16+, TV-14)' },
  { value: 18, label: 'All maturity ratings (A, R, TV-MA)' },
]

export function ProfileEditor({ profile, onClose }) {
  const { addProfile, updateProfile, deleteProfile, profiles, toast } = useApp()
  const isNew = !profile
  const [name, setName] = useState(profile?.name || '')
  const [avatar, setAvatar] = useState(profile?.avatar || AVATARS[profiles.length % 8].id)
  const [kids, setKids] = useState(profile?.kids || false)
  const [maturity, setMaturity] = useState(profile?.maturity ?? 18)
  const [language, setLanguage] = useState(profile?.language || 'English')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState('')
  useEscape(onClose)

  const submit = (e) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return setError('Please enter a name.')
    if (trimmed.length > 20) return setError('Names can be up to 20 characters.')
    if (profiles.some((p) => p.name.toLowerCase() === trimmed.toLowerCase() && p.id !== profile?.id)) return setError('That name is already taken.')
    const patch = { name: trimmed, avatar: kids && avatar !== 'kids' && isNew ? 'kids' : avatar, kids, maturity: kids ? Math.min(maturity, 7) : maturity, language }
    if (isNew) { addProfile(patch); toast(`Profile “${trimmed}” created`) }
    else { updateProfile(profile.id, patch); toast('Profile saved') }
    onClose()
  }

  return (
    <div className="fixed inset-0 z-[120] bg-black/80 grid place-items-center p-4 animate-fade-in" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form onSubmit={submit} className="w-full max-w-xl bg-panel rounded-lg p-6 md:p-8 animate-pop-in max-h-[92vh] overflow-y-auto" role="dialog" aria-modal="true" aria-label={isNew ? 'Add profile' : 'Edit profile'}>
        <div className="flex items-start justify-between mb-6">
          <div>
            <h2 className="text-2xl md:text-3xl font-semibold">{isNew ? 'Add Profile' : 'Edit Profile'}</h2>
            {isNew && <p className="text-muted text-sm mt-1">Add a profile for another person watching NetGo.</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 text-muted hover:text-white"><X /></button>
        </div>

        <div className="flex flex-col sm:flex-row gap-6">
          <Avatar avatar={avatar} className="size-24 sm:size-28 mx-auto sm:mx-0" rounded="rounded-lg" />
          <div className="flex-1 space-y-5">
            <div>
              <input autoFocus value={name} onChange={(e) => { setName(e.target.value); setError('') }} placeholder="Name" maxLength={24}
                className={cx('w-full bg-[#333] px-3 py-2.5 rounded outline-none focus:ring-2', error ? 'ring-2 ring-brand' : 'focus:ring-white/60')} />
              {error && <p className="text-brand text-xs mt-1.5">{error}</p>}
            </div>
            <div>
              <p className="text-sm text-muted mb-2">Choose an icon</p>
              <div className="flex flex-wrap gap-2">
                {AVATARS.map((a) => (
                  <button key={a.id} type="button" onClick={() => setAvatar(a.id)} aria-label={`Avatar ${a.id}`}
                    className={cx('rounded-md transition-transform hover:scale-105', avatar === a.id ? 'ring-2 ring-white ring-offset-2 ring-offset-panel' : 'opacity-80')}>
                    <Avatar avatar={a.id} className="size-11" rounded="rounded-md" />
                  </button>
                ))}
              </div>
            </div>
            <label className="flex items-center justify-between gap-4 bg-white/5 rounded px-3 py-3 cursor-pointer">
              <span>
                <span className="font-medium block">Kids profile</span>
                <span className="text-xs text-muted">Only see titles rated for ages 7 and under, with a simpler experience.</span>
              </span>
              <input type="checkbox" checked={kids} onChange={(e) => setKids(e.target.checked)} className="size-5 accent-brand" />
            </label>
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="text-sm">
                <span className="text-muted block mb-1.5">Maturity rating</span>
                <select className="ng-select w-full" value={kids ? 7 : maturity} disabled={kids} onChange={(e) => setMaturity(Number(e.target.value))}>
                  {MATURITY.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                </select>
              </label>
              <label className="text-sm">
                <span className="text-muted block mb-1.5">Display language</span>
                <select className="ng-select w-full" value={language} onChange={(e) => setLanguage(e.target.value)}>
                  {['English', 'हिन्दी', 'Español', 'Français', '日本語', '한국어'].map((l) => <option key={l}>{l}</option>)}
                </select>
              </label>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 mt-8 pt-6 border-t border-line">
          <button type="submit" className="bg-white text-black font-semibold px-6 py-2 rounded hover:bg-brand hover:text-white transition-colors">Save</button>
          <button type="button" onClick={onClose} className="border border-white/40 text-white/80 px-6 py-2 rounded hover:text-white hover:border-white">Cancel</button>
          {!isNew && profiles.length > 1 && (
            confirmDelete ? (
              <div className="flex items-center gap-2 ml-auto text-sm">
                <span className="text-muted">Delete history too?</span>
                <button type="button" onClick={() => { deleteProfile(profile.id); toast('Profile deleted'); onClose() }} className="bg-brand px-4 py-2 rounded font-semibold">Delete</button>
                <button type="button" onClick={() => setConfirmDelete(false)} className="px-3 py-2 text-muted hover:text-white">Keep</button>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmDelete(true)} className="ml-auto flex items-center gap-2 text-muted hover:text-white px-3 py-2">
                <Trash2 className="size-4" /> Delete Profile
              </button>
            )
          )}
        </div>
      </form>
    </div>
  )
}

export default function ProfileGate() {
  const { profiles, selectProfile, lastId } = useApp()
  const [manage, setManage] = useState(false)
  const [editing, setEditing] = useState(null) // profile | 'new' | null
  const [leaving, setLeaving] = useState(null)

  const choose = (p) => {
    if (manage) return setEditing(p)
    setLeaving(p.id)
    setTimeout(() => selectProfile(p.id), 380)
  }

  return (
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-ink">
      {/* ambient backdrop */}
      <div className="absolute inset-0 pointer-events-none">
        <img src="https://picsum.photos/seed/ng-gate-ambient/1600/900?blur=6" alt="" className="size-full object-cover opacity-25" />
        <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/50 to-ink" />
      </div>

      <header className="relative px-5 md:px-12 pt-5 md:pt-6">
        <Logo className="text-3xl md:text-[34px]" />
      </header>

      <main className={cx('relative min-h-[calc(100vh-80px)] flex flex-col items-center justify-center px-4 pb-16 transition-all duration-300', leaving && 'opacity-0 scale-110')}>
        <h1 className="text-3xl md:text-5xl font-semibold mb-8 md:mb-10 text-center animate-slide-up">{manage ? 'Manage Profiles:' : 'Who’s watching?'}</h1>
        <ul className="flex flex-wrap justify-center gap-5 md:gap-8 max-w-4xl">
          {profiles.map((p, i) => (
            <li key={p.id} className="animate-slide-up" style={{ animationDelay: `${i * 50}ms` }}>
              <button onClick={() => choose(p)} className="group flex flex-col items-center gap-3 w-[92px] md:w-[136px] outline-none">
                <div className={cx('relative rounded-lg transition-all duration-200 group-hover:ring-4 group-focus-visible:ring-4 ring-white', lastId === p.id && !manage && 'ring-2 ring-white/40')}>
                  <Avatar avatar={p.avatar} className="size-[92px] md:size-[136px]" rounded="rounded-lg" />
                  {manage && (
                    <div className="absolute inset-0 bg-black/55 rounded-lg grid place-items-center">
                      <Pencil className="size-8 md:size-10" />
                    </div>
                  )}
                  {p.maturity < 18 && !p.kids && !manage && <Lock className="absolute bottom-1.5 right-1.5 size-4 text-white/80" />}
                </div>
                <span className="text-sm md:text-[15px] text-muted group-hover:text-white truncate max-w-full">{p.name}</span>
              </button>
            </li>
          ))}
          {profiles.length < 5 && (
            <li className="animate-slide-up" style={{ animationDelay: `${profiles.length * 50}ms` }}>
              <button onClick={() => setEditing('new')} className="group flex flex-col items-center gap-3 w-[92px] md:w-[136px]">
                <div className="size-[92px] md:size-[136px] rounded-lg bg-white/[.08] grid place-items-center group-hover:bg-white/20 group-hover:ring-4 ring-white transition-all">
                  <Plus className="size-10 md:size-14 text-muted group-hover:text-white" strokeWidth={1.5} />
                </div>
                <span className="text-sm md:text-[15px] text-muted group-hover:text-white">Add Profile</span>
              </button>
            </li>
          )}
        </ul>
        <button onClick={() => setManage((m) => !m)}
          className={cx('mt-12 md:mt-16 flex items-center gap-2 px-5 py-2 rounded-full border text-sm font-medium transition-colors',
            manage ? 'bg-white text-black border-white' : 'border-white/40 text-white/85 hover:border-white hover:text-white bg-black/30')}>
          {manage ? 'Done' : <><Pencil className="size-4" /> Manage Profiles</>}
        </button>
      </main>

      {editing && <ProfileEditor profile={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
