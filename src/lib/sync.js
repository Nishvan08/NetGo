// Keeps profiles and per-profile viewing data (progress, history, My List, ratings…) on the NetGo server,
// so they survive clearing the browser, a new device or a move to another domain. The sync code is the
// only credential; it lives in this browser and can be entered on another device to link them.
//
// Each section has its own timestamp and the newest copy wins (server- and client-side), which suits one
// person moving between devices. Device-specific settings (subtitle look, autoplay) are not synced.
import { load, save, remove } from './storage'

const KEY = 'sync-key'
const META = 'sync-meta' // { profiles: at, data: { [profileId]: at } }
const meta = () => ({ data: {}, ...load(META, {}) })
export const syncKey = () => load(KEY, null)
export const syncStatus = { enabled: false, lastSync: null, error: null }

async function call(method, path, body, key = syncKey()) {
  const res = await fetch(`/api/sync${path}`, {
    method, keepalive: method === 'PUT',
    headers: { ...(key ? { Authorization: `Sync ${key}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(json.error || `Sync failed (${res.status})`), { status: res.status })
  return json
}

function localState() {
  const m = meta()
  const state = { data: {} }
  if (m.profiles) state.profiles = { at: m.profiles, value: load('profiles', []) }
  for (const [pid, at] of Object.entries(m.data)) {
    const value = load(`data:${pid}`, null)
    if (value) state.data[pid] = { at, value }
  }
  return state
}

/** Write every remote section that is newer than ours into localStorage. */
function applyRemote(remote, { force = false } = {}) {
  const m = meta()
  let changed = false
  if (remote.profiles && (force || remote.profiles.at > (m.profiles || 0))) {
    save('profiles', remote.profiles.value); m.profiles = remote.profiles.at; changed = true
  }
  for (const [pid, sec] of Object.entries(remote.data || {})) {
    if (force || sec.at > (m.data[pid] || 0)) { save(`data:${pid}`, sec.value); m.data[pid] = sec.at; changed = true }
  }
  save(META, m)
  return changed
}

async function register() {
  const { key } = await call('POST', '')
  save(KEY, key)
  // Upload what this browser already has (progress saved before sync existed, or before a server reset).
  const m = meta()
  const now = Date.now()
  if (localStorage.getItem('netgo:profiles')) m.profiles = m.profiles || now
  for (const k of Object.keys(localStorage)) {
    const pid = k.startsWith('netgo:data:') && k.slice('netgo:data:'.length)
    if (pid) m.data[pid] = m.data[pid] || now
  }
  save(META, m)
  return key
}

/** Called once before the app renders: pull newer state, then push anything newer locally. */
export async function initSync(serverOnline) {
  if (!serverOnline || load('sync-off', false)) return
  try {
    if (!syncKey()) await register()
    let remote
    try { remote = (await call('GET', '/state')).state }
    catch (e) { if (e.status !== 404) throw e; await register(); remote = {} } // server data was reset: re-register
    applyRemote(remote)
    await push()
    syncStatus.enabled = true
  } catch (e) {
    syncStatus.error = e.message
  }
}

let timer = null
async function push() {
  if (!syncKey()) return
  const { state } = await call('PUT', '/state', { state: localState() })
  applyRemote(state) // another device may have been newer for some sections
  syncStatus.lastSync = Date.now(); syncStatus.error = null
}
// Playback saves progress every few seconds; upload at most once per 30 s (and right away when the tab
// is hidden or closed) so a film doesn't turn into hundreds of uploads.
const MIN_GAP = 30_000
let lastPush = 0
function schedulePush() {
  if (!syncKey() || load('sync-off', false) || timer) return
  const wait = Math.max(4000, MIN_GAP - (Date.now() - lastPush))
  timer = setTimeout(() => { timer = null; lastPush = Date.now(); push().catch((e) => { syncStatus.error = e.message }) }, wait)
}
function flush() { if (timer) { clearTimeout(timer); timer = null; lastPush = Date.now(); push().catch(() => {}) } }
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flush)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush() })
}

/** Persist a synced section, but only mark it changed when the value really changed. */
export function persist(section, value, profileId) {
  const storageKey = section === 'profiles' ? 'profiles' : `data:${profileId}`
  const next = JSON.stringify(value)
  if (localStorage.getItem('netgo:' + storageKey) === next) return
  save(storageKey, value)
  const m = meta()
  if (section === 'profiles') m.profiles = Date.now()
  else m.data[profileId] = Date.now()
  save(META, m)
  schedulePush()
}

/** Link this device to an existing sync code: the server's copy replaces this browser's. */
export async function linkSyncCode(code) {
  const key = String(code || '').trim()
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(key)) throw new Error('That doesn’t look like a NetGo sync code.')
  const { state } = await call('GET', '/state', null, key)
  save(KEY, key); remove('sync-off')
  applyRemote(state, { force: true })
}

export function disableSync() { remove(KEY); remove(META); save('sync-off', true); syncStatus.enabled = false }
export async function enableSync() { remove('sync-off'); await initSync(true) }
