# Catalogue expansion, phase 1 (2026-12-12)

20 feature films added to the library through the normal importer (`startImport`: it re-reads each file
from the source, re-screens it, probes the video, checks duplicates, and links TMDB only on an exact title
match with a year within 1). All 20 are **licence-verified** by Wikimedia Commons and **published**; none
needed admin approval. Nothing existing was changed or removed.

## How candidates were found and checked

- **Discovery** (the existing scanner, run against a copy of the library): new Commons searches for
  `PD-old-70-expired`, `PD-old-70`, `PD-1996`, `PD-US-unpublished`, and genre categories (science fiction,
  film noir, mystery, thriller, adventure, comedy, horror). The western and animated-feature searches
  returned errors from Commons' category service and were not retried. **1,008 unique files** were screened.
- **Scanner result:** 132 licence-verified and feature-length, 55 uploader-declared only (not imported:
  they need approval), 513 under 40 minutes, 283 already in the library, 19 not films, 3 trailers or
  extracts, 1 with no browser-playable file.
- **Hand review** of the 132, then **32 shortlisted** for full checks: the Commons file page and licence
  evidence (public-domain rationale category), year, runtime of the file itself, the renditions on offer,
  and a decode and seek test of the chosen file in Chrome. The 20 below passed; reserves that also passed:
  *Faces of Children* (1925), *Girl Shy* (1924), *The Loves of Pharaoh* (1922), *The Haunted Castle* (1921).

### Rejected

| Candidate | Why |
|---|---|
| *Nosferatu* (1922), *The Phantom Creeps* (1939), *Assignment Outer Space* (1960), *The Phantom Planet* (1961), *Voyage to the Prehistoric Planet* (1965), *Cosmos: War of the Planets* (1977) | Tagged CC0 by the uploader, an invalid licence basis for a film they don't own |
| *Bloody Pit of Horror* (1965) | Tagged PD-1996, implausible for a 1965 Italian film |
| *What Science Fiction Got Wrong* (2018) | A recorded talk, not a film |
| *Kansas City Confidential* (1952) | No browser-playable file on Commons |
| *The General* (1926) | Licence evidence is a US-Government category, wrong for a studio film; left for review |
| *Das Wachsfigurenkabinett* (1924) | Second upload of *Waxworks* |
| *The Student of Prague* (1913) | 41 min, borderline; *Le Comte de Monte-Cristo* (1918): 173-min serial compilation |
| *Sherlock Jr.* (second upload) | 240p only; the better upload was imported |
| *The Black Pirate*, *Animal Crackers*, *Teenagers from Outer Space*, *Caligari* ×2 | Already in the library under another title |
| *Les Vampires* episodes | Serial episodes, not features |
| Blender Foundation films | All shorter than 40 minutes |

## Imported (all published, territory US + AE)

Played in the NetGo player in Chrome: the picture starts, and seeking to 2 minutes before the end resumes
in 0.8–3.9 s. Size is the rendition Chrome chose.

| Film | Year | Genre | Runtime | Licence | TMDB | Played at | Subtitles | Source |
|---|---|---|---|---|---|---|---|---|
| Douglas Fairbanks in Robin Hood | 1922 | Adventure | 133 min | PD (PD US expired) | — (no confident match) | 1440×1080 | — | [Commons](https://commons.wikimedia.org/wiki/File%3ADouglas_Fairbanks_in_Robin_Hood_(1922).webm) |
| The Thief of Bagdad | 1924 | Adventure / fantasy | 146 min | PD (PD US expired) | 28963 | 1440×1080 | — | [Commons](https://commons.wikimedia.org/wiki/File%3AThe_Thief_of_Bagdad_(1924).webm) |
| The Iron Mask | 1929 | Adventure | 103 min | PD (PD US expired) | 79761 | 1440×1080 | es | [Commons](https://commons.wikimedia.org/wiki/File%3AThe_Iron_Mask_(1929).webm) |
| Our Hospitality | 1923 | Comedy | 74 min | PD (PD US expired) | 701 | 960×720 | — | [Commons](https://commons.wikimedia.org/wiki/File%3AOur_Hospitality_(1923).webm) |
| Go West | 1925 | Comedy | 68 min | PD (PD US expired) | 33015 | 1440×1080 | es | [Commons](https://commons.wikimedia.org/wiki/File%3AGo_West_(1925).webm) |
| Steamboat Bill, Jr. | 1928 | Comedy | 70 min | PD (PD US expired) | 25768 | 1426×1080 | — | [Commons](https://commons.wikimedia.org/wiki/File%3ASteamboat_Bill_Jr._(1928)_by_Charles_Riesner.webm) |
| The Cameraman | 1928 | Comedy | 70 min | PD (PD US expired) | 31411 | 1440×1080 | — | [Commons](https://commons.wikimedia.org/wiki/File%3AThe_Cameraman_(1928).webm) |
| Sherlock Jr. | 1924 | Comedy / mystery | 45 min | PD (PD US expired) | 992 | 960×720 | — | [Commons](https://commons.wikimedia.org/wiki/File%3ASherlock_Jr.(1924).webm) |
| The Circus | 1928 | Comedy | 72 min | PD (PD US expired) | 28978 | 1440×1080 | — | [Commons](https://commons.wikimedia.org/wiki/File%3AThe_Circus_(1928)_by_Charlie_Chaplin_(restored_version).webm) |
| The Hunchback of Notre Dame | 1923 | Horror / drama | 100 min | PD (PD US expired) | 18987 | 1456×1080 | en, es | [Commons](https://commons.wikimedia.org/wiki/File%3AThe_Hunchback_of_Notre_Dame_(Wallace_Worsley%2C_1923).webm) |
| The Unknown | 1927 | Horror / thriller | 67 min | PD (PD US expired) | 27503 | 1420×1080 | — | [Commons](https://commons.wikimedia.org/wiki/File%3AThe_Unknown_(1927)_by_Tod_Browning.webm) |
| Orlacs Hände | 1924 | Horror (Austria) | 98 min | PD (PD-old-80-expired) | — (no confident match) | 1420×1080 | — | [Commons](https://commons.wikimedia.org/wiki/File%3AOrlacs_H%C3%A4nde_(1924).webm) |
| Waxworks | 1924 | Horror / fantasy (Germany) | 83 min | PD (PD-old-70-expired) | 27522 | 1920×1080 | — | [Commons](https://commons.wikimedia.org/wiki/File%3AWaxworks_(1924)_by_Paul_Leni.webm) |
| Sherlock Holmes | 1916 | Mystery | 114 min | PD (PD-old-70-expired) | 342831 | 1440×1080 | — | [Commons](https://commons.wikimedia.org/wiki/File%3ASherlock_Holmes_(1916).webm) |
| Sherlock Holmes and the Secret Weapon | 1942 | Mystery | 69 min | PD (PD US not renewed) | 18706 | 480×360 | en | [Commons](https://commons.wikimedia.org/wiki/File%3ASherlock_Holmes_and_the_Secret_Weapon_(1943).webm) |
| The Great Flamarion | 1945 | Film noir / thriller | 78 min | PD (PD US not renewed) | 35543 | 1920×1080 | — | [Commons](https://commons.wikimedia.org/wiki/File%3AThe_Great_Flamarion_(1945)_by_Anthony_Mann.webm) |
| 20,000 Leagues Under the Sea | 1916 | Science fiction / adventure | 86 min | PD (PD US expired) | 30266 | 1456×1080 | — | [Commons](https://commons.wikimedia.org/wiki/File%3A20%2C000_Leagues_Under_the_Sea_(1916).webm) |
| Himmelskibet | 1918 | Science fiction (Denmark) | 81 min | PD (PD-old-70-expired) | — (no confident match) | 640×480 | — | [Commons](https://commons.wikimedia.org/wiki/File%3AHimmelskibet_(1918).webm) |
| The Wizard of Oz | 1925 | Fantasy | 85 min | PD (PD US expired) | 47508 | 480×360 | — | [Commons](https://commons.wikimedia.org/wiki/File%3AThe_Wizard_Of_Oz_(1925).webm) |
| Humanity and Paper Balloons | 1937 | Drama (Japan) | 86 min | PD (PD-1996) | 84237 | 1480×1080 | — | [Commons](https://commons.wikimedia.org/wiki/File%3AHumanity_and_Paper_Balloons_(1937)_by_Sadao_Yamanaka.webm) |
Subtitles tested: *Sherlock Holmes and the Secret Weapon* (English, 1,163 cues, shown on screen) and
*The Hunchback of Notre Dame* (English and Spanish, 184 cues each).

Runtime differences with TMDB (up to 15 min for *Go West*, *The Hunchback of Notre Dame* and
*20,000 Leagues Under the Sea*) are the usual silent-film projection-speed variation; each file is the
complete film.

## Reaching production

The production database is not empty, so the manifest (`catalog/library.json`, now 864 entries) is not
re-imported there automatically. Import these 20 on production through Admin → Bulk import, or add an
opt-in "import new manifest entries at start-up" switch.
