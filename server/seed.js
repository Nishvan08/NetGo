// Seed or rebuild the library.
//   npm run seed              → import catalog/library.json (the committed manifest of this library).
//                               Falls back to the verified starter titles if there is no manifest.
//   npm run seed:catalogue    → also run every Wikimedia Commons bulk preset (slow; rate-limited).
//   npm run library:export    → write the current library to catalog/library.json (commit it).
// Every import re-fetches the source and re-runs the licence checks (see server/manifest.js).
import fs from 'node:fs'
import { importCandidate } from './library.js'
import { db } from './db.js'
import { importManifest, writeManifest, MANIFEST_PATH } from './manifest.js'

if (process.argv.includes('--export')) {
  const r = writeManifest()
  console.log(`Wrote ${r.count} entries to ${r.file}`)
  process.exit(0)
}

if (fs.existsSync(MANIFEST_PATH)) {
  console.log(`Importing ${MANIFEST_PATH}…`)
  const r = await importManifest(MANIFEST_PATH)
  console.log(`Done: ${r.imported} imported, ${r.skipped} already present, ${r.failed} failed.`)
} else {
  const MOVIES = [
    ['File:Tears of Steel 1080p.webm', 133701],
    ['File:Sintel movie 4K.webm', 45745, [0, 22]], // opening studio title cards
    ['File:Big Buck Bunny 4K.webm', 10378],
    ['File:Elephants Dream (2006) 1080p24.webm', 9761],
  ]
  const SERIES = {
    title: 'Caminandes', year: 2013, genres: ['Animation', 'Comedy', 'Family'],
    description: 'Koro the llama is desperate to reach the greener grass on the other side of the fence in this series of animated shorts by the Blender Foundation.',
    episodes: [
      ['File:Caminandes - Short Movie.ogv', 'Llama Drama', 'Koro spots fresh grass beyond a fence — and will try anything to reach it.'],
      ["File:Caminandes - Gran Dillama - Blender Foundation's new Open Movie.webm", 'Gran Dillama', 'Koro tries a new way past the fence — with help from an unexpected friend.'],
    ],
  }

  const has = (externalId) => db.prepare("SELECT 1 FROM media WHERE provider = 'commons' AND external_id = ?").get(externalId)

  for (const [externalId, tmdbId, intro] of MOVIES) {
    if (has(externalId)) { console.log(`• ${externalId} already in the library`); continue }
    try {
      const r = await importCandidate({ providerId: 'commons', externalId, tmdb: { id: tmdbId } })
      if (intro) db.prepare('UPDATE media SET intro_start = ?, intro_end = ? WHERE id = ?').run(intro[0], intro[1], r.mediaId)
      console.log(`✓ ${externalId} → title ${r.titleId} (${r.status})`)
    } catch (e) { console.log(`✗ ${externalId}: ${e.message}`) }
  }

  let seriesId = db.prepare("SELECT id FROM titles WHERE kind = 'series' AND title = ?").get(SERIES.title)?.id
  for (const [i, [externalId, name, description]] of SERIES.episodes.entries()) {
    if (has(externalId)) { console.log(`• ${externalId} already in the library`); continue }
    try {
      const r = await importCandidate({
        providerId: 'commons', externalId, kind: 'episode', seriesId, season: 1, episode: i + 1,
        overrides: { seriesTitle: SERIES.title, description: seriesId ? description : SERIES.description, year: SERIES.year, genres: SERIES.genres, episodeName: name },
      })
      seriesId = r.titleId
      db.prepare('UPDATE episodes SET description = ? WHERE id = ?').run(description, r.episodeId)
      console.log(`✓ ${SERIES.title} S1E${i + 1} ${name} → title ${r.titleId}`)
    } catch (e) { console.log(`✗ ${externalId}: ${e.message}`) }
  }
}

// `npm run seed:catalogue` — rebuild the full verified catalogue on a fresh deployment by running the same
// bulk scan + import the admin "Bulk import" tab uses, over every Wikimedia Commons preset. Only titles whose
// licence is verified by the source are imported; nothing uploader-declared is published.
if (process.argv.includes('--catalogue')) {
  const { startScan, startImport, getJob } = await import('./bulk.js')
  const { PRESETS } = await import('./providers/commons.js')
  const wait = async (id) => { let s; do { await new Promise((r) => setTimeout(r, 2000)); s = getJob(id) } while (s.status === 'running'); return s }
  for (const preset of Object.keys(PRESETS)) {
    const scan = await wait(startScan({ providerId: 'commons', preset, limit: 500, maxPages: 40 }).id)
    const ready = scan.items.filter((i) => i.status === 'ready')
    console.log(`[${preset}] ${scan.message}`)
    if (!ready.length) continue
    const imp = await wait(startImport({ items: ready }).id)
    console.log(`[${preset}] ${imp.message}`)
  }
}
