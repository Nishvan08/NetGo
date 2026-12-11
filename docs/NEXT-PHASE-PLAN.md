# NetGo: next development phase, implementation plan

Written 11 December 2026 from the overnight audits: `docs/AUDIT-2026-12-11.md`, `docs/PLAYER-AUDIT.md` and `docs/CONTENT-AUDIT.md`. The shared ChatGPT planning conversation could not be read: the share page returned no messages. Paste its text into a file if it should shape this plan.

The ground rules carry over:
- Keep the existing architecture: React + Vite front end, Express + SQLite server, providers in `server/providers/`.
- Do not rebuild the front end.
- Never play unlicensed sources or invent playback URLs.
- Every stage gets its own commit and its own tests.

---

## 1. NetOut-style video player (`src/pages/Watch.jsx`)

NetOut's own "player" is a third-party embed, so the target is the **Netflix-style behaviour** it imitates, built on NetGo's existing native player. Work in small additive commits; nothing is removed.

| Step | Change | Files | Test |
|---|---|---|---|
| 1.1 | Touch: double-tap the left or right third to seek ∓10 s (with ripple feedback), a single tap toggles the controls, and touch targets grow to 44 px | `Watch.jsx` (overlay `div` over the `<video>`), `index.css` | Mobile emulation: tap and double-tap; time changes by ±10 |
| 1.2 | Centre play/pause flash, and a "paused" overlay after 5 s showing title, year and synopsis | `Watch.jsx` | Pause → the overlay appears; resume → it hides |
| 1.3 | Media Session API (title, artwork, play/pause/seek handlers) and Screen Wake Lock while playing | `Watch.jsx` (one `useEffect` each) | Lock-screen controls (Chrome desktop media hub) |
| 1.4 | Keyboard: 0–9 jump to a percentage, Shift+>/< change speed, `?` shows a shortcut sheet; the seek slider gets arrow-key steps when focused; toggle between elapsed/total and remaining time | `Watch.jsx` | Keyboard-only run-through |
| 1.5 | Picture-in-Picture button (`requestPictureInPicture`) and Remote Playback button (`video.remote.prompt()`, covering Cast and AirPlay) when supported | `Watch.jsx` | Buttons hidden when unsupported |
| 1.6 | Subtitle sync offset (±0.5 s steps; shifts cue times) and in-player subtitle size and background controls (reusing Account settings) | `Watch.jsx`, `AppContext` settings | A VTT with a known offset |
| 1.7 | Orientation lock to landscape on phones in fullscreen | `Watch.jsx` | Mobile emulation |
| 1.8 | Seek-bar thumbnails: a server job generates WebVTT sprite storyboards **from licensed files only**, stored per media item. This is a heavier infrastructure task (it needs ffmpeg on the host), so schedule it last. | `server/thumbs.js` (new), `media` table column, `Watch.jsx` tooltip | Hover shows the frame; skipped gracefully when absent |
| 1.9 | Skip-credits for films (uses `credits_start`, falling back to the last 3 % for films longer than 60 min) and "Still watching?" after 3 episodes in a row | `Watch.jsx`, `library.js` | Marker-driven |

## 2. Multi-source authorised streaming architecture

The current state:
- Providers (`commons`, `archive`) each have `search`, `get` and per-item licence classification.
- `media` holds the rights evidence, and `sources` holds the files.
- Playback checks clearance and territory.

Extend it without breaking that:

1. **Source types.** Add a `source_kind` to `media`: `file` (as now), `hls`, `official-embed` and `deep-link`.
   - `official-embed` is only for allow-listed hosts whose terms permit embedding: Vimeo, YouTube from rights-holder channels, and the NFB. The player renders the host's official iframe player with that host's own controls.
   - `deep-link` covers TMDB/JustWatch watch providers ("Stream on Tubi") and never plays inside NetGo.
2. **Provider registry.** `server/providers/index.js` keeps one module per source. Planned new modules:
   - `europeana.js`: API key, rights URI per item; accept only the Public Domain Mark, CC0, CC BY and CC BY-SA.
   - `loc.js`: Library of Congress. Test from the deployed server, set a User-Agent with `CONTACT_URL`, and never bypass bot checks.
   - `vimeo.js`: CC-licensed videos; official embed only.
   - `nfb.js`: official embed; check the NFB's terms and geo-availability first.
   - Each module declares `verifiesLicense`, `hosts` (for the URL allow-list), its `PRESETS` and its source kind.
3. **Rights model.** Keep per-media `license_type`, `territories` and `verification`, and add `valid_from` and `valid_until` for time-limited licences. Playback refuses a source outside its window or territory, and the admin UI shows upcoming expiries.
4. **Source ranking and fallback.** When a title has several cleared media (for example a Commons copy and an Archive copy), playback picks the best one by browser-decodable resolution (codec-aware, as in commit 9d1113b), then availability, then provider priority. If a file fails, it falls back to the next.
5. **Health checks.** A background job re-probes `availability` slowly (per-host throttles from `server/http.js`, at most about 1 request per second to Wikimedia), oldest-checked first. It covers the 168 never-probed media first.
6. **Admin.** Add a provider filter, a source-kind badge, and licence-expiry and broken-source queues.

## 3. Expanded movie catalogue

In priority order:
1. **Clean-up before growth.** This needs your decisions, and each step is reversible.
   - Unpublish the 8 hidden duplicates and the duplicate versions (see `CONTENT-AUDIT.md`).
   - Group *Don Q* parts 1 and 2, and make *BBS: The Documentary* a series.
   - Re-link the 9 titles that now match TMDB.
   - Add an admin "merge duplicate titles" action that moves media from one title to another.
2. **Quality floor.** Add a `quality` field computed from the best browser-decodable rendition. Hide titles below 240p from rows (still searchable), and show an "SD" badge. This affects 114 titles.
3. **Approvals backlog.** Review the 197 uploader-declared items in Admin → Approvals in batches with rights notes. Start with Internet Archive *Feature Films* that have Commons or PD evidence.
4. **New providers** (section 2): Europeana (documentaries and shorts), the Library of Congress National Screening Room, Vimeo CC films, and NFB embeds.
5. **Shorts.** The Blender open movies and other CC shorts are excluded by the 40-minute feature rule. Add a "Shorts" kind with its own row instead of mixing them into movies.
6. **Subtitles.**
   - Import every Commons TimedText language; 87 titles have some today.
   - Add an admin subtitle upload per title (the database already supports it).
   - Prioritise English and Arabic for the AE audience.
7. **Re-run Commons presets monthly.** New uploads arrive all the time. Duplicates are skipped and the run only adds; set `CONTACT_URL` first.

## 4. Homepage improvements (`src/pages/Browse.jsx`, `src/components/Hero.jsx`, `src/lib/catalog.js`)

- **Hero.** Rotate among HD (720p+) titles that have a backdrop. Today it can pick any title.
- **Rows** (built from the library, no new data needed):
  - "In HD"
  - "Silent Classics" (469 titles)
  - Decades (1920s, 1930s, 1940s, 1950s)
  - "Directors": Chaplin, Keaton, Griffith, Ford, Hitchcock, Capra (from `director`)
  - "Documentaries"
  - "With English subtitles"
  - "Recently added" (from `created_at`)
  - "Because you watched…" (genre similarity to synced history)
- **Ranking.** Use the existing `byQuality`, plus a resolution bonus, plus TMDB vote count. Push SD titles down.
- **Continue Watching.** It now syncs across devices (sync code); show a resume progress bar on cards.
- **Payload.** `/api/library` is 1 MB raw (238 KB gzipped) at 838 titles. Before the catalogue passes about 2,000 titles, switch to row endpoints (`/api/library/rows`) plus paginated search, so the home page loads in under 100 KB.

## 5. Desktop experience

- Wider rows and larger cards at 1440 px and above, and a 4K layout (cards scale with viewport width).
- Hover preview: on desktop, expand the card after 600 ms and play a muted 10-second clip from mid-film, using the lowest rendition and only when the window is focused. Respect a bandwidth setting.
- Full keyboard navigation of rows (arrow keys, Enter opens details, Esc closes) and visible focus rings.
- Prefetch title details on hover; virtualise long rows.
- A desktop player shortcut sheet (see 1.4).

## Deployment checklist (before any of the above ships)

1. Render: create the Blueprint from `render.yaml`. Set `TMDB_READ_TOKEN`, `ADMIN_PASSWORD` and `CONTACT_URL`. The persistent disk is at `/var/data`.
2. First start: the library rebuilds from `catalog/library.json` (844 entries) in the background. Allow up to about 2 hours; it is faster with `CONTACT_URL` set.
3. Verify `/api/health` reports `libraryTitles: 838`, then play 3 titles (one 1080p, one 480p, one with subtitles).
4. Backups are automatic (daily, newest 7, under `/var/data/backups`). Download one weekly, since they sit on the same disk.
5. Docker: run `docker build .` and `docker run -v netgo-data:/app/data -p 8080:8080 --env-file .env netgo` once Docker Desktop is available. This was not tested tonight.

## Suggested order and size

| Phase | Contents | Size |
|---|---|---|
| A | Catalogue clean-up (3.1, 3.2) and the hero/rows change (4) | 1–2 days |
| B | Player 1.1–1.5 | 2–3 days |
| C | Health checks and source ranking (2.4, 2.5) | 1–2 days |
| D | Europeana provider (2.2) and the Shorts row | 2 days |
| E | Player 1.6–1.9 (thumbnails last) | 3–4 days |
| F | Desktop polish (5) and row endpoints (4) | 2–3 days |
