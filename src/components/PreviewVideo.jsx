import { useEffect, useRef, useState } from 'react'
import Hls from 'hls.js'
import { resolveStream } from '../lib/streams'
import { useApp } from '../context/AppContext'
import { cx } from './ui'

/** Silent/looping background preview used behind hero banners and the details modal. */
export default function PreviewVideo({ item, muted = true, delay = 1800, startAt = 30, className = '', onPlaying }) {
  const { settings } = useApp()
  const ref = useRef(null)
  const [visible, setVisible] = useState(false)
  const enabled = settings.autoplayPreviews && item && !item.comingSoon

  useEffect(() => {
    if (!enabled) return
    const video = ref.current
    let hls
    const timer = setTimeout(() => {
      const { url, type } = resolveStream(item, { customUrl: settings.customStreamUrl })
      const start = () => { try { video.currentTime = startAt } catch { /* ignore */ } video.play().catch(() => {}) }
      if (type === 'hls' && Hls.isSupported()) {
        hls = new Hls({ capLevelToPlayerSize: true, maxBufferLength: 10, startLevel: 0, renderTextTracksNatively: false, subtitleDisplay: false })
        hls.loadSource(url)
        hls.attachMedia(video)
        hls.on(Hls.Events.MANIFEST_PARSED, start)
        hls.on(Hls.Events.ERROR, (_, d) => d.fatal && setVisible(false))
      } else {
        video.src = url
        video.addEventListener('loadedmetadata', start, { once: true })
      }
    }, delay)
    return () => { clearTimeout(timer); hls?.destroy(); video.removeAttribute('src'); video.load?.() }
  }, [enabled, item?.id]) // eslint-disable-line

  useEffect(() => { if (ref.current) ref.current.muted = muted }, [muted])

  if (!enabled) return null
  return (
    <video ref={ref} muted={muted} playsInline loop
      onPlaying={() => { setVisible(true); onPlaying?.() }}
      className={cx('absolute inset-0 size-full object-cover transition-opacity duration-1000 pointer-events-none', visible ? 'opacity-100' : 'opacity-0', className)} />
  )
}
