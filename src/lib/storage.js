// Tiny namespaced localStorage helpers. Everything NetGo persists goes through here,
// so swapping to a real backend means replacing these four functions.
const NS = 'netgo:'

export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(NS + key)
    return raw == null ? fallback : JSON.parse(raw)
  } catch {
    return fallback
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(NS + key, JSON.stringify(value))
  } catch (err) {
    // Quota exceeded (e.g. large screenshot attachments) – surface to caller.
    console.warn('[netgo] could not persist', key, err)
    throw err
  }
}

export function remove(key) {
  localStorage.removeItem(NS + key)
}

export function clearAll() {
  Object.keys(localStorage)
    .filter((k) => k.startsWith(NS))
    .forEach((k) => localStorage.removeItem(k))
}

export const session = {
  get: (k) => sessionStorage.getItem(NS + k),
  set: (k, v) => sessionStorage.setItem(NS + k, v),
  del: (k) => sessionStorage.removeItem(NS + k),
}
