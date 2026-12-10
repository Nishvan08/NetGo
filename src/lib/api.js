// Client for the NetGo server (/api). Secrets never live in the browser: TMDB goes through
// /api/tmdb and playback URLs come only from /api/play, which serves rights-cleared library media.

export class ApiError extends Error {
  constructor(message, status, code) { super(message); this.status = status; this.code = code }
}

export async function api(path, { method = 'GET', body, token, signal } = {}) {
  let res
  try {
    res = await fetch(`/api${path}`, {
      method,
      signal,
      headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch (e) {
    if (e.name === 'AbortError') throw e
    throw new ApiError('Can’t reach the NetGo server. Is it running? (npm run dev starts it)', 0, 'OFFLINE')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(data.error || `Request failed (${res.status})`, res.status, data.code)
  return data
}

// ── server status (loaded once before the app renders) ─────────────────────
export const server = { online: false, tmdb: false, region: 'US', territory: 'US', admin: false }

export async function loadServerStatus() {
  // A few quick retries cover the API starting a moment after Vite in development.
  for (let attempt = 0; attempt < 4 && !server.online; attempt++) {
    try {
      const s = await api('/health', { signal: AbortSignal.timeout(4000) })
      Object.assign(server, s, { online: true })
    } catch {
      if (attempt < 3) await new Promise((r) => setTimeout(r, 600 * (attempt + 1)))
    }
  }
  await refreshLibrary()
  return server
}

// ── library (titles NetGo can actually stream) ─────────────────────────────
let library = []
let byId = new Map()
export async function refreshLibrary() {
  if (!server.online) { library = []; byId = new Map(); return library }
  try {
    library = (await api('/library')).items
    byId = new Map(library.map((i) => [i.id, i]))
  } catch { /* keep previous */ }
  window.dispatchEvent(new CustomEvent('netgo:library'))
  return library
}
export const libraryItems = () => library
export const libraryEntry = (id) => byId.get(id)
export const isPlayable = (item) => Boolean(item && byId.get(item.id)?.playable)

/** Annotate catalogue items with what NetGo can stream for them. */
export function markPlayable(items) {
  return items.map((i) => {
    const lib = byId.get(i.id)
    return lib ? { ...i, playable: true, free: true, libraryId: lib.libraryId, license: lib.license, playableEpisodes: lib.playableEpisodes } : i.playable ? { ...i, playable: false } : i
  })
}

export const getPlayback = (id, { season, episode, token } = {}) => {
  const qs = new URLSearchParams()
  if (season) qs.set('s', season)
  if (episode) qs.set('e', episode)
  return api(`/play/${encodeURIComponent(id)}${qs.size ? `?${qs}` : ''}`, { token })
}
export const getLibraryTitle = (id) => api(`/library/${encodeURIComponent(id)}`)
