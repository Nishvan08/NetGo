// Stream resolution — the single seam between the player and a streaming backend.
//
// Today this returns legally hosted public HLS test streams (open-source films such as
// "Big Buck Bunny" and "Tears of Steel", © Blender Foundation, CC-BY) or a URL the user
// configured in Account → Playback. To plug in a licensed backend, replace `resolveStream`
// with a call to your entitlement/manifest API and return the same shape.

export const DEMO_STREAMS = [
  { id: 'bbb', label: 'Big Buck Bunny (Blender Foundation, CC-BY)', url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8' },
  { id: 'tos', label: 'Tears of Steel (Blender Foundation, CC-BY)', url: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8' },
]

// Technical reference streams (test patterns) — handy when debugging a backend, not used for titles.
export const TEST_STREAMS = [
  { id: 'bipbop', label: 'Apple HLS reference stream', url: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8' },
  { id: 'mux', label: 'Mux test stream', url: 'https://test-streams.mux.dev/test_001/stream.m3u8' },
]

function hash(s) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

/**
 * @returns {{ url: string, type: 'hls'|'file', label: string, drm?: object, subtitles: Array<{lang,label,src?}> }}
 */
export function resolveStream(item, { season, episode, customUrl } = {}) {
  if (customUrl) {
    return { url: customUrl, type: /\.m3u8(\?|$)/i.test(customUrl) ? 'hls' : 'file', label: 'Custom stream', subtitles: [] }
  }
  const key = `${item.id}-${season || 0}-${episode || 0}`
  const s = DEMO_STREAMS[hash(key) % DEMO_STREAMS.length]
  return { url: s.url, type: 'hls', label: s.label, subtitles: [] }
}

// Demo caption cues so the subtitle menu can be exercised on streams that ship without text
// tracks. Real deployments should deliver WebVTT tracks from the backend.
export const DEMO_CAPTIONS = {
  en: ['[soft music]', 'Where are we going?', 'Somewhere they can’t follow us.', '[wind howling]', 'Hold on — do you hear that?', 'We should keep moving.', '[distant thunder]', 'Trust me. Just this once.'],
  es: ['[música suave]', '¿Adónde vamos?', 'A un lugar donde no puedan seguirnos.', '[viento aullando]', 'Espera, ¿oyes eso?', 'Deberíamos seguir.', '[truenos a lo lejos]', 'Confía en mí. Solo esta vez.'],
  hi: ['[हल्का संगीत]', 'हम कहाँ जा रहे हैं?', 'ऐसी जगह जहाँ वे हमारा पीछा न कर सकें।', '[हवा की आवाज़]', 'रुको — क्या तुमने वह सुना?', 'हमें चलते रहना चाहिए।', '[दूर गरज]', 'मुझ पर भरोसा करो। बस इस बार।'],
}
