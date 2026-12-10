import { useRef, useState } from 'react'
import { X, ImagePlus, CheckCircle2, Trash2 } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { cx, useEscape, useLockScroll } from './ui'

const TYPES = [
  ['video', 'Video not playing'],
  ['audio', 'Audio issue'],
  ['subtitle', 'Subtitle issue'],
  ['buffer', 'Buffering or slow playback'],
  ['metadata', 'Wrong title info or artwork'],
  ['account', 'Account or profile problem'],
  ['other', 'Other'],
]
const MAX_MB = 5

/** Downscale screenshots so they fit comfortably in local storage. */
function compress(file) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, 1280 / img.width)
      const c = document.createElement('canvas')
      c.width = img.width * scale
      c.height = img.height * scale
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      resolve(c.toDataURL('image/jpeg', 0.8))
      URL.revokeObjectURL(img.src)
    }
    img.onerror = () => reject(new Error('That file could not be read as an image.'))
    img.src = URL.createObjectURL(file)
  })
}

export default function ReportIssue() {
  const { reportOpen, closeReport, submitReport, profile, toast } = useApp()
  const [type, setType] = useState('')
  const [desc, setDesc] = useState('')
  const [shot, setShot] = useState(null) // { name, size, data }
  const [errors, setErrors] = useState({})
  const [drag, setDrag] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null)
  const fileRef = useRef(null)
  useLockScroll(!!reportOpen)
  useEscape(closeReport, !!reportOpen)
  if (!reportOpen) return null

  const reset = () => { setType(''); setDesc(''); setShot(null); setErrors({}); setDone(null) }
  const close = () => { reset(); closeReport() }

  const attach = async (file) => {
    if (!file) return
    if (!file.type.startsWith('image/')) return setErrors((e) => ({ ...e, shot: 'Please attach an image (PNG, JPG, GIF or WebP).' }))
    if (file.size > MAX_MB * 1024 * 1024) return setErrors((e) => ({ ...e, shot: `Screenshots must be under ${MAX_MB} MB.` }))
    try {
      setErrors((e) => ({ ...e, shot: null }))
      setShot({ name: file.name, size: file.size, data: await compress(file) })
    } catch (err) {
      setErrors((e) => ({ ...e, shot: err.message }))
    }
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!type) return setErrors({ type: 'Please choose the type of issue.' })
    setBusy(true)
    await new Promise((r) => setTimeout(r, 700)) // simulated network round-trip
    try {
      const saved = submitReport({
        type, typeLabel: TYPES.find((t) => t[0] === type)[1], description: desc.trim(), context: reportOpen.context || 'General',
        screenshot: shot?.data || null, profile: profile?.name, page: location.pathname, userAgent: navigator.userAgent,
      })
      setDone(saved)
    } catch {
      toast('Could not save your report. Try removing the screenshot.', { icon: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[150] bg-black/75 grid place-items-center p-4 animate-fade-in" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div role="dialog" aria-modal="true" aria-labelledby="report-title" className="w-full max-w-md bg-panel rounded-lg shadow-2xl animate-pop-in max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <h2 id="report-title" className="text-xl font-semibold">Report an Issue</h2>
          <button onClick={close} aria-label="Close" className="text-2xl text-muted hover:text-white"><X /></button>
        </div>

        {done ? (
          <div className="px-6 pb-6 text-center animate-fade-in">
            <CheckCircle2 className="size-14 text-[#46d369] mx-auto mb-3" />
            <p className="font-semibold text-lg">Thanks — we got it.</p>
            <p className="text-sm text-muted mt-1">Reference <span className="text-white font-mono">{done.id}</span>. You can track it in the Help Center.</p>
            {done.screenshotDropped && <p className="text-xs text-[#f5b50a] mt-2">The screenshot was too large to keep on this device, so it was left out.</p>}
            <div className="flex gap-3 justify-center mt-6">
              <button onClick={reset} className="border border-white/40 rounded px-4 py-2 text-sm hover:border-white">Report another</button>
              <button onClick={close} className="bg-white text-black rounded px-5 py-2 text-sm font-semibold">Done</button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="px-6 pb-6 space-y-4" noValidate>
            {reportOpen.context && reportOpen.context !== 'General' && (
              <p className="text-xs text-muted bg-white/5 rounded px-3 py-2">About: <span className="text-white">{reportOpen.context}</span></p>
            )}
            <label className="block">
              <span className="text-sm text-white/80 block mb-1.5">Issue Type</span>
              <select value={type} onChange={(e) => { setType(e.target.value); setErrors({}) }} aria-invalid={!!errors.type}
                className={cx('ng-select w-full !bg-[#2a2a2a]', errors.type && '!border-brand')}>
                <option value="">Select an issue</option>
                {TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              {errors.type && <span className="text-xs text-brand mt-1 block">{errors.type}</span>}
            </label>
            <label className="block">
              <span className="text-sm text-white/80 block mb-1.5">Description (optional)</span>
              <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={4} maxLength={1000} placeholder="Describe the problem"
                className="w-full bg-[#2a2a2a] border border-white/20 rounded px-3 py-2 text-sm outline-none focus:border-white/60 resize-none" />
              <span className="text-[11px] text-muted float-right">{desc.length}/1000</span>
            </label>
            <div>
              <span className="text-sm text-white/80 block mb-1.5">Screenshot (optional)</span>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { attach(e.target.files[0]); e.target.value = '' }} />
              {shot ? (
                <div className="flex items-center gap-3 bg-[#2a2a2a] rounded p-2">
                  <img src={shot.data} alt="Screenshot preview" className="w-24 aspect-video object-cover rounded" />
                  <div className="min-w-0 flex-1 text-xs">
                    <p className="truncate">{shot.name}</p>
                    <p className="text-muted">{(shot.size / 1024).toFixed(0)} KB</p>
                  </div>
                  <button type="button" onClick={() => setShot(null)} aria-label="Remove screenshot" className="p-2 text-muted hover:text-white"><Trash2 className="size-4" /></button>
                </div>
              ) : (
                <button type="button" onClick={() => fileRef.current.click()}
                  onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
                  onDrop={(e) => { e.preventDefault(); setDrag(false); attach(e.dataTransfer.files[0]) }}
                  className={cx('w-full border-2 border-dashed rounded py-5 flex flex-col items-center gap-1 text-sm transition-colors', drag ? 'border-white bg-white/5' : 'border-white/25 text-muted hover:border-white/50 hover:text-white')}>
                  <ImagePlus className="size-6" />
                  Attach a screenshot
                  <span className="text-[11px] text-muted">or drag & drop · PNG/JPG up to {MAX_MB} MB</span>
                </button>
              )}
              {errors.shot && <span className="text-xs text-brand mt-1 block">{errors.shot}</span>}
            </div>
            <button type="submit" disabled={busy} className="w-full bg-brand hover:bg-brand-dark disabled:opacity-60 rounded py-2.5 font-semibold flex items-center justify-center gap-2">
              {busy && <span className="size-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />}
              {busy ? 'Submitting…' : 'Submit'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
