import { useEffect, useRef, useState } from 'react'
import { useApp } from '../context/AppContext'
import { getPlayback, isPlayable } from '../lib/api'
import { cx } from './ui'

/**
 * Silent, looping background preview behind hero banners and the details modal.
 * Only titles NetGo can actually stream get a preview, using the real licensed video
 * (smallest rendition) — nothing else is substituted.
 */
export default function PreviewVideo({ item, muted = true, delay = 1800, startAt = 30, className = '', onPlaying }) {
  const { settings } = useApp()
  const ref = useRef(null)
  const [visible, setVisible] = useState(false)
  const enabled = settings.autoplayPreviews && item && !item.comingSoon && (item.playable || isPlayable(item))

  useEffect(() => {
    if (!enabled) return
    const video = ref.current
    const ctrl = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const p = await getPlayback(item.id)
        if (ctrl.signal.aborted || p.type !== 'file') return
        const playableHere = p.sources.filter((s) => video.canPlayType(s.mime))
        const src = [...playableHere].sort((a, b) => (a.height || 0) - (b.height || 0)).find((s) => (s.height || 0) >= 360) || playableHere[0]
        if (!src) return
        video.src = src.url
        video.addEventListener('loadedmetadata', () => {
          try { video.currentTime = Math.min(startAt, (video.duration || 60) / 3) } catch { /* ignore */ }
          video.play().catch(() => {})
        }, { once: true })
      } catch { /* preview is optional */ }
    }, delay)
    return () => { ctrl.abort(); clearTimeout(timer); video.removeAttribute('src'); video.load?.() }
  }, [enabled, item?.id]) // eslint-disable-line

  useEffect(() => { if (ref.current) ref.current.muted = muted }, [muted])

  if (!enabled) return null
  return (
    <video ref={ref} muted={muted} playsInline loop preload="metadata"
      onPlaying={() => { setVisible(true); onPlaying?.() }}
      className={cx('absolute inset-0 size-full object-cover transition-opacity duration-1000 pointer-events-none', visible ? 'opacity-100' : 'opacity-0', className)} />
  )
}
