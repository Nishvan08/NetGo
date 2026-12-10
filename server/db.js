// SQLite catalogue (Node's built-in node:sqlite — no extra database server needed).
//
// Identity rules:
//  • titles.id / media.id are NetGo's own playback IDs.
//  • tmdb_id is metadata only. It is never used to locate a video file.
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { config } from './config.js'

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true })
export const db = new DatabaseSync(config.dbPath)
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;')

db.exec(`
CREATE TABLE IF NOT EXISTS titles (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  kind          TEXT NOT NULL CHECK (kind IN ('movie','series')),
  tmdb_id       INTEGER,
  tmdb_type     TEXT CHECK (tmdb_type IN ('movie','tv') OR tmdb_type IS NULL),
  title         TEXT NOT NULL,
  description   TEXT DEFAULT '',
  poster        TEXT,
  backdrop      TEXT,
  logo          TEXT,
  year          INTEGER,
  genres        TEXT DEFAULT '[]',
  runtime_min   INTEGER,
  rating        REAL,
  vote_count    INTEGER,
  certification TEXT,
  cast_json     TEXT DEFAULT '[]',
  director      TEXT,
  status        TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','unavailable')),
  created_at    TEXT DEFAULT (datetime('now')),
  updated_at    TEXT DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS titles_tmdb ON titles(tmdb_type, tmdb_id) WHERE tmdb_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS episodes (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  title_id        INTEGER NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
  season          INTEGER NOT NULL,
  episode         INTEGER NOT NULL,
  name            TEXT,
  description     TEXT DEFAULT '',
  runtime_min     INTEGER,
  still           TEXT,
  tmdb_episode_id INTEGER,
  UNIQUE (title_id, season, episode)
);

-- One playable unit: a movie, or one episode of a series. Holds the rights record.
CREATE TABLE IF NOT EXISTS media (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  title_id            INTEGER NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
  episode_id          INTEGER REFERENCES episodes(id) ON DELETE CASCADE,
  provider            TEXT NOT NULL,
  external_id         TEXT NOT NULL,
  page_url            TEXT,
  license_type        TEXT NOT NULL,
  license_url         TEXT,
  license_ref         TEXT,
  attribution         TEXT,
  territories         TEXT DEFAULT 'WORLDWIDE',
  territory_note      TEXT,
  verification        TEXT NOT NULL CHECK (verification IN ('license-verified','declared','admin-approved','rejected')),
  rights_notes        TEXT,
  approved_at         TEXT,
  duration_sec        REAL,
  intro_start         REAL,
  intro_end           REAL,
  credits_start       REAL,
  audio_json          TEXT DEFAULT '[]',
  embed_url           TEXT,
  availability        TEXT DEFAULT 'unknown' CHECK (availability IN ('unknown','available','unavailable')),
  last_checked        TEXT,
  check_error         TEXT,
  UNIQUE (provider, external_id, episode_id)
);

CREATE TABLE IF NOT EXISTS sources (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  media_id  INTEGER NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  url       TEXT NOT NULL,
  format    TEXT NOT NULL CHECK (format IN ('mp4','webm','ogg','hls','dash')),
  height    INTEGER,
  label     TEXT,
  bytes     INTEGER
);

CREATE TABLE IF NOT EXISTS subtitles (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  media_id  INTEGER NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  lang      TEXT NOT NULL,
  label     TEXT NOT NULL,
  url       TEXT,
  content   TEXT,
  format    TEXT DEFAULT 'vtt' CHECK (format IN ('vtt','srt')),
  origin    TEXT
);
`)

// Lookups by parent row (title → media, media → sources/subtitles, title → status) on every request.
db.exec(`
CREATE INDEX IF NOT EXISTS media_title ON media(title_id, episode_id);
CREATE INDEX IF NOT EXISTS sources_media ON sources(media_id, height);
CREATE INDEX IF NOT EXISTS subtitles_media ON subtitles(media_id);
CREATE INDEX IF NOT EXISTS titles_status ON titles(status, updated_at);
`)

export const tx = (fn) => {
  db.exec('BEGIN')
  try { const r = fn(); db.exec('COMMIT'); return r } catch (e) { db.exec('ROLLBACK'); throw e }
}

const J = (s, d) => { try { return JSON.parse(s) } catch { return d } }

export function titleRow(t) {
  if (!t) return null
  return { ...t, genres: J(t.genres, []), cast: J(t.cast_json, []), cast_json: undefined }
}

export const q = {
  title: (id) => titleRow(db.prepare('SELECT * FROM titles WHERE id = ?').get(id)),
  titleByTmdb: (type, tmdbId) => titleRow(db.prepare('SELECT * FROM titles WHERE tmdb_type = ? AND tmdb_id = ?').get(type, tmdbId)),
  titles: (where = '1=1', ...args) => db.prepare(`SELECT * FROM titles WHERE ${where} ORDER BY updated_at DESC`).all(...args).map(titleRow),
  episodes: (titleId) => db.prepare('SELECT * FROM episodes WHERE title_id = ? ORDER BY season, episode').all(titleId),
  mediaFor: (titleId, episodeId = null) => episodeId == null
    ? db.prepare('SELECT * FROM media WHERE title_id = ? AND episode_id IS NULL').get(titleId)
    : db.prepare('SELECT * FROM media WHERE title_id = ? AND episode_id = ?').get(titleId, episodeId),
  mediaByTitle: (titleId) => db.prepare('SELECT * FROM media WHERE title_id = ?').all(titleId),
  media: (id) => db.prepare('SELECT * FROM media WHERE id = ?').get(id),
  sources: (mediaId) => db.prepare('SELECT * FROM sources WHERE media_id = ? ORDER BY height DESC').all(mediaId),
  subtitles: (mediaId) => db.prepare('SELECT id, media_id, lang, label, url, format, origin FROM subtitles WHERE media_id = ? ORDER BY lang').all(mediaId),
  subtitle: (id) => db.prepare('SELECT * FROM subtitles WHERE id = ?').get(id),
}

/** A rights record is streamable only when its license was machine-verified or approved by the admin. */
export const isCleared = (m) => m && (m.verification === 'license-verified' || m.verification === 'admin-approved')
