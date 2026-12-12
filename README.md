# NetGo

A personal streaming platform: a cinematic React interface (Vite, Tailwind CSS v4, Lucide, hls.js) on top of a small Node server that keeps a library of **legally streamable** films and episodes, with real playback, subtitles and per-title licence records.

- **Metadata** (titles, artwork, cast, ratings, trailers, where-to-watch) comes from **TMDB**, through the server.
- **Video** comes only from the NetGo library: public-domain and openly licensed works from the **Internet Archive**, **Wikimedia Commons** and the **Blender Foundation**, each with its licence, attribution and verification status stored.
- Titles that aren't in the library still show details and trailers, but **never play a substitute video**.

## Run it

Requirements: Node.js **22.15+** (uses the built-in `node:sqlite`; Node 24 recommended).

```bash
npm install
cp .env.example .env      # then fill it in (see below)
npm run dev               # web on http://localhost:5173, API on http://localhost:8787
```

`npm run dev` starts both processes; Vite proxies `/api` to the server.

To fill an empty library with the verified starter titles (*Tears of Steel*, *Sintel*, *Big Buck Bunny*, *Elephants Dream* and the *Caminandes* series, with their Commons subtitles), run `npm run seed`. It skips anything already imported.

Production (one process, one port):

```bash
npm run build
npm start                 # serves dist/ and /api on $PORT (default 8787)
```

`npm test` runs the automated tests (Node's built-in test runner). They use throwaway databases in a temporary folder and never open the library database.

## Configuration (`.env`, server-side only)

| Variable | Required | Purpose |
|---|---|---|
| `TMDB_READ_TOKEN` or `TMDB_API_KEY` | for real metadata | TMDB credential. Never sent to the browser. Without it, the demo catalogue is shown. |
| `TMDB_REGION` | no (`US`) | Region for certifications and watch providers. |
| `STREAM_TERRITORY` | no (= region) | Country you stream in, used for licence screening (e.g. `AE`). |
| `ADMIN_PASSWORD` | to use `/admin` | 8+ characters. Admin is disabled when unset. |
| `SESSION_SECRET` | recommended | Signs admin sessions. If unset, a random one is used and sessions end on restart. |
| `CONTACT_URL` | recommended | A web page or email of yours, sent in the User-Agent. Wikimedia throttles anonymous clients much harder. |
| `PORT` / `DATABASE_PATH` / `ALLOWED_ORIGINS` / `AUTO_SEED` | no | Port, SQLite file (default `data/netgo.db`), extra CORS origins, `false` to skip importing the manifest into an empty database. |
| `SYNC_MANIFEST` | no (off) | `true` to add, at each start, manifest entries the database doesn't have yet (see below). |
| `BACKUP_HOURS` / `BACKUP_DIR` / `BACKUP_KEEP` | no | Database snapshot interval (default 24 in production, `0` off), folder (default `backups/` beside the database), how many to keep (7). |

Only variables starting with `VITE_PUBLIC_` can reach the browser bundle (`vite.config.js`), so secrets can't leak into it by accident.

## Adding content (`/admin`)

Open **Account → Content source → Open content manager** (or go to `/admin`) and sign in with `ADMIN_PASSWORD`.

**Bulk import** (the fastest way to grow the catalogue):

1. Pick a source and a collection, e.g. *Wikimedia Commons → Public domain — US copyright not renewed*. Set a minimum length (40 min = feature length) and a limit, then **Scan**.
2. Each result is screened and labelled: **Verified** (will publish), **Needs approval**, **Duplicate** (already in the library, or a weaker upload of the same film in this scan), **Too short** (shorts, serial chapters), **Trailer / clip**, **Not a film**, or **Rights unclear**.
3. **Import** the selection. For each title the server re-reads the source, rechecks the exact duration and licence, checks the video is reachable, matches TMDB only when title and year agree, attaches all subtitles the source has, and imports it. Progress, and why anything was skipped or failed, is shown live and kept in **Import log**.

| Source | Licence status on import |
|---|---|
| Wikimedia Commons, CC BY / BY-SA / CC0 | verified → published |
| Wikimedia Commons, public domain with a recorded rationale (`{{PD-US-expired}}`, `{{PD-US-not renewed}}`, `{{PD-US-no notice}}`, `{{PD-USGov}}`…) **and** released long enough ago that the `STREAM_TERRITORY` term has also ended (UAE: 50 years) | verified → published |
| Wikimedia Commons, any other public-domain claim | needs approval → draft |
| Internet Archive (any licence) | needs approval → draft (only if you tick “also import drafts”) |
| No licence, unrecognised licence, trailers and clips | not importable |

**Approvals**: lists every draft with its source page and territory note. Select several and approve them together with one written rights note. Nothing is approved automatically.

**Discover / Library**: single-title review and import, editing metadata, linking TMDB, intro/credits markers, subtitles, availability rechecks, unpublish, remove.

Licence screening is a tool, not legal advice. Public-domain status differs by country: for the UAE (Federal Decree-Law 38/2021) audiovisual works are generally protected for 50 years from publication, so a US public-domain film can still be protected there; NetGo only auto-verifies public-domain films released before that window.

**Moving the library to another server.** The live library is the SQLite file (not in git). `catalog/library.json` is a manifest of it: source IDs, TMDB links, your approvals with their rights notes, intro/credits markers and extra subtitles. Update it with `npm run library:export` (or download it from `/api/admin/manifest`) and commit it. A server that starts with an empty database imports the manifest automatically in the background (set `AUTO_SEED=false` to stop that); `npm run seed` does the same by hand. Every entry is re-fetched from its source and re-checked, so approvals only carry over for items you approved. `npm run seed:catalogue` additionally runs every Commons bulk preset.

**Adding new catalogue titles to a running server.** A server whose database already has titles does not re-read the manifest. To bring over titles you imported locally and committed, set `SYNC_MANIFEST=true` (on Render: Environment), redeploy, and watch the log for `Catalogue sync finished: N added`. Only entries missing from that database are imported, each with fresh licence checks; existing titles, edits and approvals are left alone. Turn it off again afterwards: while it is on, a title you delete in the admin comes back on the next restart if it is still in the manifest.

## Backups

`npm run db:backup` writes a consistent snapshot of the SQLite database (safe while the server runs) to `data/backups/` and keeps the newest 7. In production (`NODE_ENV=production`) the server also takes one a minute after starting and then every 24 hours. Set `BACKUP_HOURS`, `BACKUP_DIR` and `BACKUP_KEEP` to change this; on Render, snapshots go to the persistent disk (`/var/data/backups`), and in Docker to the `/app/data` volume. Each snapshot is integrity-checked before it replaces anything, older snapshots are pruned only after a good one is written, and a failed backup is logged without stopping the server. Admins can see the schedule, the last result and the snapshots on disk at `GET /api/admin/backups`, and take one now with `POST /api/admin/backups`. To restore, stop the server and copy a snapshot over the database file. Snapshots on the same disk protect against mistakes and corruption, not against losing the disk, so download one now and then (or use your host's disk snapshots).

## Watch progress and sync

Profiles, Continue Watching, Recently Watched, My List and ratings are kept in the browser **and** on the NetGo server. Each browser gets a random sync code (Account → Sync & backup); only its SHA-256 hash is stored server-side. Enter the code on another device, or after moving NetGo to a new domain, to continue where you left off. Device-specific settings (subtitle style, autoplay) stay on each device. When the same profile changes on two devices, the most recent change wins.

## Architecture

```
server/
  index.js        Express app: public API, admin API, static hosting, security headers, CORS
  config.js       env loading (.env), server-only secrets
  db.js           SQLite schema: titles, episodes, media (rights record), sources, subtitles
  library.js      serialisation, playback resolver, availability checks, importer, subtitle conversion
  licensing.js    licence classification + territory screening + trailer/clip detection
  tmdb.js         TMDB proxy (allowlisted read-only endpoints) and metadata mapping
  http.js         outbound fetch: timeouts, TTL cache, per-host throttling, encoding detection
  auth.js         admin password → signed session token, login rate limit
  bulk.js         bulk scan/import jobs, duplicate detection, bulk approval, import log
  manifest.js     portable library manifest (catalog/library.json) export/import
  sync.js         viewing-state sync (profiles, progress, history) keyed by a sync code
  cache.js        cached, gzipped library listing
  backup.js       SQLite snapshots (npm run db:backup, daily in production)
  providers/      archive.js, commons.js, index.js (registry + media host allowlist)
src/
  lib/api.js      client for /api (status, library, playback)
  lib/tmdb.js     TMDB client (via /api/tmdb), watch providers
  lib/catalog.js  merges library titles into rows, details, seasons and search
  pages/Watch.jsx player   pages/Admin.jsx content manager
```

**IDs.** `titles.id` and `media.id` are NetGo's playback IDs. `tmdb_id` is metadata only and is never used to find a video. App routes use `movie-<tmdbId>` / `tv-<tmdbId>` when a title is linked to TMDB, and `lib-<id>` when it isn't.

**Playback resolver** (`GET /api/play/:id?s=&e=`): finds the title and episode in the library → checks it is published and its rights are cleared → probes source availability (cached for 30 min) → returns progressive renditions (MP4/WebM by height), HLS, or an authorised embed, plus subtitles (served same-origin as WebVTT), skip-intro and credits markers, licence and attribution, and the next playable episode. Errors are specific: not in library, rights pending, episode missing, source down.

**Adding a provider.** Implement `{ id, name, hosts, search(query, opts), get(externalId) }` returning the same candidate shape as `providers/commons.js`, register it in `providers/index.js`, and add its media host to `ALLOWED_MEDIA_HOSTS`.

**Security.** Video and subtitle URLs are only accepted from allowlisted HTTPS hosts and are re-fetched from the provider server-side at import, so the client can't inject a URL. The admin API needs a signed bearer token, and login is rate-limited. The TMDB proxy only forwards allowlisted GET endpoints. CORS is limited to `ALLOWED_ORIGINS`. Responses send `nosniff`, `SAMEORIGIN` and a strict referrer policy. SQL uses parameters.

## Player

Play/pause, ±10 s, seek with buffered range and hover time, volume and mute, fullscreen, speed (0.5–2×), quality (per-rendition for files, HLS levels for streams), subtitles (all tracks attached to the title, plus loading a local `.vtt`), audio-track selection when the source has more than one track, resume, Continue Watching, Recently Watched, skip intro, next episode during credits and an auto-next countdown, keyboard shortcuts (Space/K, ←/→, J/L, ↑/↓, M, F, C, N, Esc), and touch-friendly controls. Controls only appear when the source supports them.

## Deploy

NetGo needs a **Node server** (it plays nothing without `/api`) and **persistent disk** for `data/netgo.db`. Static hosting (GitHub Pages, Netlify/Vercel static) can only serve the UI, which then falls back to the demo catalogue.

**Render** (blueprint included): push the repo, create a Blueprint from `render.yaml`, then set `TMDB_READ_TOKEN` and `ADMIN_PASSWORD` in the dashboard. It provisions a 1 GB disk at `/var/data` (requires a paid instance; free instances have no disk). On first start the empty disk is filled from `catalog/library.json` automatically.

**Docker** (any container host, e.g. Fly.io, Railway, a VPS):

```bash
docker build -t netgo .
docker run -p 8080:8080 --env-file .env -v netgo-data:/app/data netgo
```

**Plain Node host**: `npm ci && npm run build`, then `npm start`. Set the env vars above and point `DATABASE_PATH` at persistent storage. Serve over HTTPS. Host environment variables override values in `.env`.

Set `CONTACT_URL` (a URL or email where source operators can reach you) — Wikimedia asks automated clients to identify themselves and throttles anonymous ones harder, which slows bulk imports.

`npm start` passes `--use-system-ca` so Node trusts the OS certificate store. This is needed on machines where antivirus or a corporate proxy inspects HTTPS.

## Attribution

This product uses the TMDB API but is not endorsed or certified by TMDB. Videos are credited on each title page and in the player according to their licence (for example *“Sintel” by the Durian Open Movie project, CC BY 3.0, via Wikimedia Commons*).
