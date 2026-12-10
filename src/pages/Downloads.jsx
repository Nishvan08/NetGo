import { Link } from 'react-router-dom'
import { Download, Play, Trash2, CheckCircle2, Pause, RotateCw, Info, HardDrive } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { usePlay, useDetails } from '../components/DetailsModal'
import { Artwork, EmptyState, MaturityBadge } from '../components/ui'

const DEVICE_GB = 64

export default function Downloads() {
  const { downloads, deleteDownload, updateDownload, settings, updateSettings } = useApp()
  const play = usePlay()
  const { open } = useDetails()
  const usedMb = downloads.reduce((s, d) => s + (d.sizeMb || 0) * (d.progress / 100), 0)
  const usedPct = Math.min(100, (usedMb / 1024 / DEVICE_GB) * 100)

  return (
    <div className="pt-20 md:pt-28 px-4 md:px-8 max-w-4xl mx-auto min-h-screen">
      <div className="flex items-center justify-between gap-4 mb-2">
        <h1 className="text-2xl md:text-4xl font-bold">Downloads</h1>
        <label className="text-sm flex items-center gap-2">
          <span className="text-muted hidden sm:inline">Quality</span>
          <select className="ng-select !py-1" value={settings.downloadQuality} onChange={(e) => updateSettings({ downloadQuality: e.target.value })}>
            <option value="standard">Standard</option>
            <option value="higher">Higher</option>
          </select>
        </label>
      </div>
      <p className="text-xs text-muted mb-6 flex items-start gap-1.5"><Info className="size-3.5 mt-0.5 shrink-0" />
        Downloads save the original video file from its source (Internet Archive or Wikimedia Commons) under its open licence — your browser stores it, and any video player can play it offline. Only NetGo library titles can be downloaded; this list is a record of what you saved.
      </p>

      <div className="bg-panel rounded-lg p-4 mb-8">
        <div className="flex items-center justify-between text-sm mb-2">
          <span className="flex items-center gap-2"><HardDrive className="size-4 text-muted" /> This device</span>
          <span className="text-muted">{(usedMb / 1024).toFixed(1)} GB used of {DEVICE_GB} GB</span>
        </div>
        <div className="h-2 rounded bg-white/10 overflow-hidden"><div className="h-full bg-[#2f6fed] transition-all" style={{ width: `${Math.max(usedPct, downloads.length ? 1 : 0)}%` }} /></div>
      </div>

      {downloads.length === 0 ? (
        <EmptyState icon={Download} title="Never be without NetGo" action={<Link to="/" className="bg-white text-black font-semibold rounded px-6 py-2.5">Find something to download</Link>}>
          Download shows and movies so you’ll never be without something to watch — even when you’re offline. Look for the download button on a title’s details page.
        </EmptyState>
      ) : (
        <ul className="space-y-3 pb-10">
          {downloads.map((d) => (
            <li key={d.id} className="flex items-center gap-3 md:gap-4 bg-panel rounded-lg p-2.5 md:p-3 animate-fade-in">
              <button onClick={() => (d.status === 'done' ? play(d.item, d.episode || undefined) : open(d.item))} className="relative w-32 md:w-44 shrink-0 rounded overflow-hidden group">
                <Artwork item={d.item} className="aspect-video" titleSize="text-sm" />
                {d.status === 'done' && <span className="absolute inset-0 grid place-items-center bg-black/30 opacity-0 group-hover:opacity-100"><Play className="size-8 fill-white" /></span>}
              </button>
              <div className="flex-1 min-w-0">
                <p className="font-semibold truncate">{d.item.title}</p>
                {d.episode && <p className="text-sm text-white/80 truncate">S{d.episode.season}:E{d.episode.episode} · {d.episode.name}</p>}
                <div className="flex items-center gap-2 text-xs text-muted mt-1">
                  <MaturityBadge value={d.item.certification} />
                  {d.sizeMb ? <><span>{d.sizeMb >= 1024 ? `${(d.sizeMb / 1024).toFixed(1)} GB` : `${d.sizeMb} MB`}</span><span>·</span></> : null}
                  {d.quality && <><span>{d.quality}</span><span>·</span></>}
                  <span>{d.status === 'done' ? 'Downloaded' : d.status === 'paused' ? 'Paused' : `Downloading ${Math.floor(d.progress)}%`}</span>
                </div>
                {d.status !== 'done' && <div className="h-1 bg-white/15 rounded mt-2 overflow-hidden"><div className="h-full bg-[#2f6fed] transition-all" style={{ width: `${d.progress}%` }} /></div>}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {d.url && <a href={d.url} target="_blank" rel="noopener noreferrer" download aria-label={`Download ${d.item.title} again`} title="Download again" className="p-2 rounded-full hover:bg-white/10"><Download className="size-5" /></a>}
                {d.status === 'done' && <CheckCircle2 className="size-5 text-[#2f6fed] mr-1" aria-label="Downloaded" />}
                {d.status === 'downloading' && <button onClick={() => updateDownload(d.id, { status: 'paused' })} aria-label="Pause download" className="p-2 rounded-full hover:bg-white/10"><Pause className="size-5" /></button>}
                {d.status === 'paused' && <button onClick={() => updateDownload(d.id, { status: 'downloading' })} aria-label="Resume download" className="p-2 rounded-full hover:bg-white/10"><RotateCw className="size-5" /></button>}
                <button onClick={() => deleteDownload(d.id)} aria-label={`Delete download ${d.item.title}`} className="p-2 rounded-full hover:bg-white/10"><Trash2 className="size-5 text-muted" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
