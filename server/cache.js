import zlib from 'node:zlib'

// In-process cache for the public library listing. Any write to the library bumps the version.
let version = 0
let cached = null
export const invalidateLibrary = () => { version++; cached = null }
export const libraryVersion = () => version
export function cachedLibrary(build) {
  if (cached && cached.version === version) return cached
  const items = build()
  const json = Buffer.from(JSON.stringify({ items }))
  cached = { version, items, json, gzip: zlib.gzipSync(json), etag: `W/"lib-${version}-${items.length}"` }
  return cached
}
