# NetGo

A dark, cinematic streaming web app built with React, Vite, Tailwind CSS v4, Lucide icons and hls.js. It has its own branding and copies no logos or assets from existing services.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
```

## Connect TMDB (real movie & TV data)

Without credentials, NetGo runs on its built-in **demo catalog**. Every title in it is original, the artwork comes from picsum.photos (Unsplash license) and NetGo draws its own title lettering on top.

To use real metadata and artwork:

1. Create a free key at <https://www.themoviedb.org/settings/api>.
2. Copy `.env.example` to `.env.local`.
3. Set **`VITE_TMDB_READ_TOKEN`** (v4 read access token, preferred) **or** `VITE_TMDB_API_KEY` (v3 key).
4. Restart `npm run dev`.

The TMDB integration is in `src/lib/tmdb.js`. If TMDB rejects the key, the app shows a notice and falls back to the demo catalog. TMDB's terms require the attribution that the footer shows.

## Video playback

All streams are resolved in **`src/lib/streams.js` → `resolveStream()`**. That function is the only place the player connects to a streaming backend. Out of the box it plays legally hosted HLS streams of the Blender Foundation open films *Big Buck Bunny* and *Tears of Steel* (CC‑BY). Users can also enter their own licensed `.m3u8`/`.mp4` URL under **Account → Playback**.

To connect a licensed backend, make `resolveStream` call your entitlement or manifest API and return `{ url, type, label, drm?, subtitles? }`.

Player features:
- play/pause, ±10 s, volume and mute
- seek bar with buffered range and time on hover
- fullscreen and playback speed
- real HLS quality levels (Auto plus each resolution)
- subtitle tracks, including loading your own `.vtt`, and subtitle appearance settings
- episodes panel, next episode, and an auto-next countdown
- resume from where you stopped
- keyboard shortcuts (Space/K, ←/→, ↑/↓, M, F, C, N, Esc)
- error recovery and a "Report" option

## Features

- **Profiles:** a "Who's watching?" screen with add, edit and delete; avatars; Kids profiles; maturity limits; the last profile used is remembered.
- **Navigation:** Home, Shows, Movies, Anime, Games, New & Popular, My NetGo and a More menu; search; notifications; a profile menu with Account Settings, Favorites, Downloads, Help Center and Report an Issue. Phones get a bottom tab bar and category chips.
- **Home:** an inset hero card with a muted preview, logo or title, genres and runtime, age rating, and Play / Info / My List buttons. Below it are carousels: Continue Watching, Top‑10 rows with numbers, Trending, Coming Soon (with reminders), Everyone's Watching, Games and more.
- **Cards:** a hover preview showing play, My List, like/love, match %, rating, year and genres, plus "Recently added" and "Top 10" badges.
- **Details modal** (`?title=<id>`, so it can be linked): backdrop with preview, HD/AD indicators, Play or Resume, My List, a three-level rating, Download, cast, genres and moods, rating and vote count, episodes with season picker, collections, More Like This, Trailers & More (YouTube embeds for TMDB titles) and an About section.
- **Search:** results update as you type, across titles, people (actors), genres, anime and type filters, with recent searches.
- **My NetGo / My List:** sorting and filters, liked titles, reminders, and continue watching.
- **Downloads:** pause, resume and delete, with a storage meter. Downloads are simulated, because offline playback needs a DRM backend.
- **Account:** email, plan, profiles, playback preferences, subtitle appearance, custom stream URL, TMDB status, clearing history and resetting data.
- **Help Center:** searchable FAQ, contact options, and **Report an Issue** with screenshot attachment (pick a file or drag and drop; the image is validated and compressed), plus a list of your past reports.
- **Games:** three original browser games (Poster Match, Frame Quiz, Reel Runner). Each profile keeps its own best scores.
- Loading skeletons, empty states, error boundaries and a fallback when TMDB fails.

All user data is kept per profile in `localStorage` through `src/lib/storage.js`. Replace that module to move storage to a backend.

## Project layout

```
src/
  lib/         storage, tmdb client, demo catalog, unified catalog service, streams, genres, games
  context/     AppContext (profiles, list, progress, ratings, downloads, reminders, settings, reports)
  components/  Navbar, ProfileGate, Hero, Row, Cards (+hover preview), DetailsModal, PreviewVideo, ReportIssue, Footer, ui
  pages/       Browse (home/shows/movies/anime), Search, NewPopular, MyNetgo, Favorites, Downloads, Account, Help, Games, GamePlay, Watch
```
