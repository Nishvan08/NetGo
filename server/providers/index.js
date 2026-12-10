// Provider registry. To add a new authorised source, implement { id, name, hosts, search(), get() }
// returning the same candidate shape as archive.js / commons.js, and register it here.
import { archive } from './archive.js'
import { commons } from './commons.js'

export const providers = { archive, commons }

/** Hosts NetGo is allowed to stream or fetch subtitles from. Anything else is rejected. */
export const ALLOWED_MEDIA_HOSTS = [
  /(^|\.)archive\.org$/i,
  /^upload\.wikimedia\.org$/i,
  /^commons\.wikimedia\.org$/i,
  /^download\.blender\.org$/i, // official host of the Blender Foundation open movies (CC BY)
]

export function isAllowedMediaUrl(raw) {
  try {
    const u = new URL(raw)
    return u.protocol === 'https:' && !u.username && !u.password && ALLOWED_MEDIA_HOSTS.some((re) => re.test(u.hostname))
  } catch {
    return false
  }
}

export function provider(id) {
  const p = providers[id]
  if (!p) throw Object.assign(new Error(`Unknown provider “${id}”`), { status: 400 })
  return p
}
