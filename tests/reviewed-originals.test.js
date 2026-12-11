// addReviewedOriginals() adds the hand-reviewed Commons original (e.g. The Front Page) to existing records,
// once, and touches nothing else. Runs on a throwaway database.
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'netgo-originals-'))
process.env.DATABASE_PATH = path.join(tmp, 'test.db')
const { db } = await import('../server/db.js')
const { addReviewedOriginals } = await import('../server/library.js')
const { LARGE_ORIGINALS } = await import('../server/providers/commons.js')
after(() => { db.close(); fs.rmSync(tmp, { recursive: true, force: true }) })

const FP = 'File:The Front Page (1931).webm'
const addTitle = (name, externalId, sourceUrl) => {
  const t = db.prepare("INSERT INTO titles (kind, title, status) VALUES ('movie', ?, 'published')").run(name).lastInsertRowid
  const m = db.prepare("INSERT INTO media (title_id, provider, external_id, license_type, verification) VALUES (?, 'commons', ?, 'Public domain', 'license-verified')").run(t, externalId).lastInsertRowid
  db.prepare("INSERT INTO sources (media_id, url, format, height, label) VALUES (?, ?, 'mp4', 360, '360p.mpeg4.mov')").run(m, sourceUrl)
  return m
}
const labels = (m) => db.prepare('SELECT label FROM sources WHERE media_id = ? ORDER BY height DESC').all(m).map((r) => r.label)

test('adds the reviewed original to The Front Page once, and leaves other titles alone', () => {
  assert.ok(LARGE_ORIGINALS[FP], 'The Front Page is listed')
  const fp = addTitle('The Front Page', FP, 'https://upload.wikimedia.org/x/fp.360p.mpeg4.mov')
  const other = addTitle('Unlisted Film', 'File:TheYoungLovers - NeverFear - 1950.ogv', 'https://upload.wikimedia.org/x/yl.360p.mpeg4.mov')

  assert.equal(addReviewedOriginals(), 1)
  assert.deepEqual(labels(fp), ['original', '360p.mpeg4.mov'])
  const row = db.prepare("SELECT * FROM sources WHERE media_id = ? AND label = 'original'").get(fp)
  assert.equal(row.url, LARGE_ORIGINALS[FP].url)
  assert.equal(row.format, 'webm')
  assert.equal(row.height, 1080)

  assert.equal(addReviewedOriginals(), 0, 'second run adds nothing')
  assert.deepEqual(labels(fp), ['original', '360p.mpeg4.mov'])
  assert.deepEqual(labels(other), ['360p.mpeg4.mov'], 'other titles untouched')
})

test('every reviewed original is a Commons WebM upload with a size and height', async () => {
  const { isAllowedMediaUrl } = await import('../server/providers/index.js')
  for (const [file, o] of Object.entries(LARGE_ORIGINALS)) {
    assert.match(file, /^File:.+\.webm$/, file)
    assert.match(o.url, /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/[0-9a-f]\/[0-9a-f]{2}\/[^/]+\.webm$/, file)
    assert.ok(isAllowedMediaUrl(o.url), `${file}: URL allowed by the player`)
    assert.ok(o.height >= 360 && o.bytes > 1e9, file)
  }
})
