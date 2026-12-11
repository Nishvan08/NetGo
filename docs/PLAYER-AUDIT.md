# Player audit: NetGo compared with the NetOut reference (11 December 2026)

Nothing in the player was changed for this audit.

## What the NetOut reference actually is

`https://netout.pages.dev/watch/movie/1508168` redirects to a profile picker and then to its home page. Its "watch" route is a page that holds **one full-screen `<iframe>` from a third-party embed service** (`embed.vidrift.net`, 1440×900). The page has no `<video>` element of its own.

- On load, the page tried to open an advertising pop-up (`hai8g.com`), which the browser blocked.
- The embed stayed black, and its controls never appeared before a click inside it.
- I did not click inside it. It is an ad-serving embed of content that is not licensed (*Stranger Things*), and NetGo must not use or copy such sources.

**So NetOut's playback controls are not NetOut's own.** They belong to whichever embed host is serving the title. They cannot be inspected without interacting with an unlicensed, ad-serving stream, and they would change from title to title.

What NetOut's own interface shows around the player (observed directly):
- A details modal with **Play S1E1 "(Free with Ads)"** and **"Stream on … (Subscription)"** buttons, which link out to legitimate services through watch-provider data.
- **Next Episode**, **Episodes** (season picker with runtimes and synopses), **Remind Me**, **Download**, **My List**, **Like**, a muted **trailer with an audio toggle**, and **Report a problem with a screenshot attachment**.
- A "Get the app" interstitial, and a profile gate shown on every full page load.

The useful reference is therefore the **Netflix-style player conventions** that NetOut imitates. The table below compares NetGo with those conventions and records what I tested in NetGo.

## NetGo's player today (`src/pages/Watch.jsx`, 719 lines)

Tested in the browser on a production build, at 1440×900 desktop and 375×812 mobile. Real titles played: *Beggars of Life* at 1080p and *Our Town* at 480p.

| Area | NetGo has (tested ✓ / read in code ⓒ) | Missing or weaker |
|---|---|---|
| **Layout** | Full-screen black stage, `object-contain` ✓. Top bar: Back, licence info, Report ✓. Bottom gradient with seek bar and controls ✓. Title and episode centred on desktop and in the top bar on mobile ✓. Controls auto-hide and the cursor hides ⓒ. Buffering spinner ⓒ. | No large centre play/pause overlay on pause. No "paused" info screen (title and synopsis after a few seconds paused). |
| **Playback controls** | Play/pause, Back 10 s, Forward 10 s, Mute, Volume, Next episode, Episodes panel, Audio & Subtitles, Quality & speed, Fullscreen ✓. Skip Intro (from markers) and a next-episode countdown at the credits ⓒ. | No "Skip recap" / "Skip credits" for movies. No "Are you still watching?" after several episodes. No Picture-in-Picture button. No Chromecast / AirPlay (Remote Playback API). |
| **Timeline** | Pointer and touch scrubbing, buffered range, hover position, time tooltip, `role=slider` ⓒ / ✓. Remaining time shown ✓. | **No thumbnail preview** while scrubbing (trick-play sprites; the source files have none, so the server would need to generate them). No chapter or intro markers drawn on the bar. Cannot switch between remaining and elapsed/total time. The slider takes focus but has no keyboard step handling of its own (global arrow keys work). |
| **Rewind / forward** | ±10 s buttons and ←/→, J/L keys ✓. | No **double-tap left/right to seek** on touch devices (the most important mobile gap). No hold-to-scrub. No 0–9 keys to jump to a percentage. |
| **Volume** | Hover-reveal slider, mute toggle, ↑/↓ keys, icon changes by level. Volume is remembered across sessions (`netgo:volume`) ⓒ. | The slider is hidden below the `sm` breakpoint (mobile relies on hardware volume, which is fine). No volume level shown on key presses. |
| **Subtitles** | Panel with Off, the tracks from the source, and **Load .vtt file**. Default language from Account settings, styling from Account settings, and the C key toggles ⓒ. | No subtitle **sync offset** (± delay). No subtitle style controls inside the player (only in Account). No translated subtitles; Arabic is absent from the source data. |
| **Playback speed** | 0.5× to 2× in the Quality & speed panel ⓒ. | No keyboard shortcut (Shift + > / <). The current speed is not shown in the bar. |
| **Quality** | A manual list of renditions with an HD badge. Auto-pick by screen height. HLS levels when available ⓒ. MPEG-4 Part 2 renditions are now filtered out per browser (commit 9d1113b) ✓. | No automatic quality switching for progressive files (only manual). |
| **Fullscreen** | Button, F key and double-click ✓. | No orientation lock to landscape on phones when entering fullscreen. No Screen Wake Lock (the screen can dim during long films on some devices). |
| **Responsive** | Mobile ✓: a tap shows the controls, the icons shrink (`size-7`), and the title moves to the top bar. Tablet and desktop ✓. | No touch gestures (double-tap seek, swipe for brightness or volume). Touch targets at `size-7` (28 px) are below the 44 px guideline. |
| **System integration** | — | No **Media Session API** (lock-screen and headset controls, artwork). No keyboard-shortcut help overlay (?). |
| **Licensing** | Licence and attribution button in the player ✓. Report a problem ✓. | NetOut-style screenshot attachment on reports (NetGo's report dialog accepts a screenshot already, but not from inside the player). |

## Summary of what is missing, in priority order

1. Double-tap seek and tap-to-pause gestures on touch devices, with larger touch targets.
2. Media Session API (lock-screen controls) and Screen Wake Lock.
3. Seek-bar thumbnail previews. This needs server-side sprite generation from licensed files, which is a separate infrastructure task.
4. Centre play/pause feedback and a paused info overlay.
5. Picture-in-Picture and Remote Playback (Cast/AirPlay).
6. A subtitle sync offset and in-player subtitle styling.
7. Keyboard extras (0–9, speed keys, ? help) and elapsed/total time.
8. Skip-credits for films and "Still watching?" for series.

The full implementation plan is in `docs/NEXT-PHASE-PLAN.md`.
