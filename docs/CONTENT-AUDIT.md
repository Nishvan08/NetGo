# Content library audit (11 December 2026, after the bulk import)

Every figure below was queried from the live database in read-only mode. The TMDB dry run used a copy of the database and changed nothing.

## Catalogue

| Measure | Count |
|---|---|
| Published titles | **838**: 837 movies and 1 series (*Caminandes*, 3 episodes) |
| Full-length published movies (≥ 40 min) | **833**. The other 4 are the original Blender shorts (11–15 min). |
| Drafts (not visible to viewers) | 5 Internet Archive titles with uploader-declared licences, waiting for your approval |
| Movies with subtitles | **87**. 48 have English; 9 have Arabic; Spanish 50, French 15, Italian 15, and more. |
| Linked to TMDB (poster, cast, ratings) | 694 of 838. 6 have no poster; 24 have a very short or missing description. |
| Eras | Silent era (before 1930): 469. 1930s: 185. 1940s: 87. 1950s: 51. 1960s: 25. 1970s: 5. Modern open films: 16. |

### Video quality: the best rendition each browser can actually decode

| Best rendition (Chrome/Edge/Firefox) | Titles |
|---|---|
| 1080p or higher (HD) | **185** |
| 720p (HD) | **74** |
| 480–576p | 347 |
| 360p | 119 |
| "240p" (some are really 196×144 originals) | 104 |
| None (only MPEG-4 Part 2; Safari only) | 10 |

**259 titles play in HD (720p or above).** 114 titles are poor quality: the 104 at 240p or less, plus the 10 that only play in Safari. Consider hiding them or ranking them lower; see the next-phase plan.

### Failed sources
16 unique Commons files failed across 21 attempts. Commons offers no playable rendition for any of them: *Hook, Line and Sinker*, *Kept Husbands*, *Annie Laurie*, *Kansas City Confidential*, *Jack and the Beanstalk*, *Holiday*, *It's a Great Life*, *Intolerance* (2 uploads), *In Old Arizona*, *Judith of Bethulia*, *Towards the Light*, *Kino Eye*, *La Femme de nulle part*, *Hormigas negras*. None is in the library. The admin Import log lists them under "failed".

### Unverified licences
- **0 published titles have an unverified licence.** All 839 Commons media are `license-verified` with a stated rationale.
- **5 Internet Archive drafts** are uploader-declared and stay hidden until you approve them, adding a rights note in Admin → Approvals.
- **197 discovered items were held back** during the import because their licence was only declared by the uploader. Of these, 123 are silent films and 65 documentaries. None was imported.

### Duplicates
The exact checks are clean: 0 duplicates by TMDB id, title + year, or source file. A dry run that tidies messy upload names found **8 hidden duplicates**: the same film imported from two different uploads.

| Keep | Duplicate (messy upload name) |
|---|---|
| #190 The Lady Refuses | #82 "The Lady Refuses (George Archainbaud, 1931)" |
| #145 The Stranger | #180 "The Stranger (Orson Welles, 1946)" |
| #216 Plan 9 from Outer Space | #218 "Plan 9 from Outer Space 1959 640 x 480" |
| #425 The Mysterious Island | #243 "The Mysterious Island 1929 - Technicolor Verison" |
| #259 The Son of the Sheik | #253 "The Son of the Sheik (George Fitzmaurice, 1926)" |
| #589 3 Bad Men | #371 "3 Bad Men (John Ford, 1926)" |
| #786 Man with a Movie Camera | #747 "Man With A Movie Camera (Dziga Vertov, 1929)" |
| #507 Abraham Lincoln (Commons, published) | duplicates draft #18 (Internet Archive), so the draft can be rejected |

There are also **multiple versions or parts of one work** listed as separate movies:
- *Danger Lights* ×3 (#269, #504, #544)
- *Dynamite* versions A and B (#342, #365)
- *Don Q, Son of Zorro* parts 1 and 2 (#622, #406)
- *BBS: The Documentary* episodes 2–5 (#822, #826, #828, #840), which belong in a series

Before choosing which copy to keep, compare resolution: the Chrome-playable quality figure is in the admin library list.

**I did not unpublish anything.** Deciding which copy to keep is your call. Unpublishing a duplicate in Admin → Library is reversible.

### Metadata clean-up (dry run, nothing written)
144 published titles have no TMDB link. With the improved upload-name tidying (commit in this stage):
- **9 would now match TMDB exactly** (same title, year ±1): *The Italian* (1915), *The Penalty* (1920), *Children of Divorce* (1927), *The Black Pirate* (1926), *Submarine* (1928), *A Modern Monte Cristo* (1917), *Raffles, the Amateur Cracksman* (1917), *Lash of the Whip* (1924), *The Covered Wagon* (1923).
- **8 would be identified as hidden duplicates** (the table above).
- 128 still don't match. These are mostly non-English or obscure titles and newsreel-style documentaries; some names remain run together, for example "Voyagetothe Planetof Prehistoric Women".

Future imports use the improved tidying automatically. Re-linking the 9 existing titles is listed as a next step in the plan.

## Additional legitimate content sources (researched 11 December 2026)

Each candidate is ranked by what matters for NetGo: **per-item, machine-readable licence evidence** and **files that may be streamed**.

| Source | What it offers | Licence evidence | Access | Fit |
|---|---|---|---|---|
| **Europeana** (EU cultural heritage) | Tested: 2,667 video objects with "open" reusability. They come from film archives such as the DFF (German Film Institute) and are mostly short footage and newsreels. | ✅ A rights URI on every item (Public Domain Mark, CC0, CC BY…) | REST API, free key (`wskey`). The demo key worked. | **High** for documentaries and shorts. Needs a new provider module, as for Commons. |
| **Library of Congress, National Screening Room / National Film Registry** | Hundreds of digitised films; public-domain ones can be downloaded (MP4) | Rights advisory text per item | `loc.gov/…?fo=json`, no key. **From this machine it returned a Cloudflare bot check, which I did not try to bypass.** | **High** quality, but test from the deployed server and follow their API guidance (rate limits, a User-Agent with contact). |
| **Internet Archive** (already integrated) | Feature Films, Prelinger, Classic TV | Uploader-declared, so it needs your approval | Existing provider | Medium: the approval workflow already handles it. |
| **NFB, National Film Board of Canada** | Thousands of films streaming free with an official embed code | Not a licence. Embedding is allowed by the NFB, and reuse beyond the terms needs written permission. | Official embed (`nfb.ca/film/…`) | Medium: an **official embed** source type. Check the NFB terms of use and geo-availability before enabling. |
| **Vimeo Creative Commons** | Independent films under CC BY, BY-SA and CC0 | CC licence shown per video | Vimeo has an official CC filter on its website and a CC collection. The official API's licence parameter is unconfirmed. | Medium: play via the official Vimeo embed, never by extracting files. |
| **YouTube (official embeds)** | Studios' and distributors' own free channels, and CC BY uploads | The channel's ownership plus YouTube's embed terms | Data API v3 + IFrame Player | Medium: only from verified rights-holder channels. |
| **NASA Image and Video Library** | US government video, generally public domain | NASA media guidelines | `images-api.nasa.gov`, no key. Tested: works; mostly short clips. | Low for features. |
| **Free ad-supported services** (Tubi, Pluto TV, Plex, The Roku Channel; library services such as Kanopy and Hoopla) | Large licensed catalogues | Licensed to them, not to NetGo | **No re-streaming.** NetGo already shows "Also available on…" from TMDB/JustWatch. | Use for **deep links** (like NetOut's "Stream on …" button), not playback. |
| **Content distributors** (AVOD syndication) | Modern films | A contract | Commercial agreement | Only with a signed licence. |

**Not to be used:** embed aggregators of the kind the NetOut reference relies on (for example `embed.vidrift.net`). They serve content without licences, and they serve pop-up ads.

Sources consulted:
- [loc.gov APIs](https://loc.gov/apis)
- [National Screening Room](https://www.loc.gov/collections/national-screening-room/index/subject/)
- [Watch National Film Registry films online](https://www.loc.gov/programs/national-film-preservation-board/film-registry/watch-films-on-the-national-film-registry/)
- [Europeana: accepted rights statements](https://europeana.atlassian.net/wiki/spaces/EF/pages/1503756289)
- [Europeana terms of use](https://europeana.eu/en/rights/terms-of-use)
- [NFB help: embedding](https://help.nfb.ca/article-tags/embed/)
- [About the NFB](https://nfb.ca/about/)
- [Vimeo: search by Creative Commons licence](https://help.vimeo.com/hc/en-us/articles/12427640357905-Can-I-search-by-Creative-Commons-licenses)
- [Vimeo Creative Commons](https://vimeo.com/creativecommons)
- The Europeana and NASA endpoints were also tested directly.
