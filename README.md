# NetGo

A personal streaming platform: a cinematic React interface (Vite, Tailwind CSS v4, Lucide, hls.js) on top of a small Node server that keeps a library of **legally streamable** films and episodes, with real playback, subtitles and per-title licence records.

- **Metadata** (titles, artwork, cast, ratings, trailers, where-to-watch) comes from **TMDB**, through the server.
- **Video** comes only from the NetGo library: public-domain and openly licensed works from the **Internet Archive**, **Wikimedia Commons** and the **Blender Foundation**, each with its licence, attribution and verification status stored.
- Titles that aren't in the library still show details and trailers, but **never play a substitute video**.

## Run it

Requirements: Node.js **22.13+** (uses the built-in `node:sqlite`; Node 24 recommended).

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

## Configuration (`.env`, server-side only)

| Variable | Required | Purpose |
|---|---|---|
| `TMDB_READ_TOKEN` or `TMDB_API_KEY` | for real metadata | TMDB credential. Never sent to the browser. Without it, the demo catalogue is shown. |
| `TMDB_REGION` | no (`US`) | Region for certifications and watch providers. |
| `STREAM_TERRITORY` | no (= region) | Country you stream in, used for licence screening (e.g. `AE`). |
| `ADMIN_PASSWORD` | to use `/admin` | 8+ characters. Admin is disabled when unset. |
| `SESSION_SECRET` | recommended | Signs admin sessions. If unset, a random one is used and sessions end on restart. |
| `PORT` / `DATABASE_PATH` / `ALLOWED_ORIGINS` / `CONTACT_URL` | no | Port, SQLite file (default `data/netgo.db`), extra CORS origins, contact for API User-Agent. |

Only variables starting with `VITE_PUBLIC_` can reach the browser bundle (`vite.config.js`), so secrets can't leak into it by accident.

## Adding content (`/admin`)

1. Open **Account → Content source → Open content manager** (or go to `/admin`) and sign in with `ADMIN_PASSWORD`.
2. **Discover**: search Wikimedia Commons or the Internet Archive. Each result shows its licence, a territory note, duration, and whether it looks like a trailer or clip.
3. **Review**: preview the file, check that the source is reachable, read the licence and rights statement, choose the video file and subtitles, and match it to TMDB (or import it as a TV episode).
4. **Import**:
   - **CC BY / BY-SA / CC0 on Wikimedia Commons** are machine-verified and published immediately.
   - **Internet Archive uploads and any "public domain" claim** are uploader-declared. They are imported as **drafts** and only stream once you approve them with a written rights note.
   - Items with no licence, an unrecognised licence, or that are trailers or clips **cannot be imported** as movies.
5. **Library**: edit metadata, link or unlink TMDB, approve or reject rights, set skip-intro and credits markers, add subtitles (by URL on an allowed host, or upload `.srt`/`.vtt`), recheck availability, unpublish, or remove.

Licence screening is a tool, not legal advice. Public-domain status differs by country: for the UAE (Federal Decree-Law 38/2021) audiovisual works are generally protected for 50 years from publication, so a US public-domain film can still be protected there.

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

**Docker** (any container host):

```bash
docker build -t netgo .
docker run -p 8080:8080 --env-file .env -v netgo-data:/app/data netgo
```

**Node host** (Render, Railway, Fly.io, a VPS): build with `npm ci && npm run build`, start with `npm start`. Set the env vars above. Mount persistent storage at `data/` (or point `DATABASE_PATH` at one), otherwise the library resets on redeploy. Run `npm run seed` once on a new deployment. Serve over HTTPS. If the frontend is hosted on a different origin, add it to `ALLOWED_ORIGINS`.

`npm start` passes `--use-system-ca` so Node trusts the OS certificate store. This is needed on machines where antivirus or a corporate proxy inspects HTTPS.

## Attribution

This product uses the TMDB API but is not endorsed or certified by TMDB. Videos are credited on each title page and in the player according to their licence (for example *“Sintel” by the Durian Open Movie project, CC BY 3.0, via Wikimedia Commons*).
