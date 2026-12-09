# 02 Present: where things stand (2026-12-09)

## In one paragraph

The website has a working **Fire Return Forecast**: for India, Mekong and Vietnam, and Maritime Southeast Asia
you see a chance per hexagon (about 36 km²) for any 5-day window, on a real map, flat or in 3D, with a replay of
2025 ("what we said" against "what burned") and a score card. The chances come from **history only** (how often
that hexagon burned in the same season in earlier years). There is no weather in the model yet. The Amazon fire
arc is not built. Everything is committed and pushed to `main` of `GeoHarmonix-v2`.

## What works

| Piece | State |
|---|---|
| History baseline model (`fire_forecast.py`) | Built, leak-free test, exported for 3 regions |
| Flat forecast map | Built, checked in the browser (India, Mekong, Maritime) |
| 3D forecast map | Built, checked in the browser (Mekong, India); Maritime not opened in 3D |
| Pickers (country, state) | Each region lists its own places and zooms to them |
| Score card | Shown per region for the last test year |
| English, Hindi, Vietnamese text | Strings added; Hindi and Vietnamese screens not checked in the browser |
| Amazon | Shows "being built" |
| Handoff for a new laptop | `HANDOFF.md`, `CLAUDE.md` |

Checks last run: type check clean, 96 unit tests pass, lint clean for the new files (one old warning at
`fire-spots-map.tsx:130` and old errors in `nasa-map.tsx`, not from this work).

## The real numbers (held-out test years, history only)

Skill is the Brier skill score against a season-only guess (0 means no better than guessing by season).

| Region | Skill | Plain reading |
|---|---|---|
| India | about +0.13 to +0.15 | Finds fires about 10 times better than random |
| Mekong and Vietnam | about +0.15 to +0.18 | Finds fires about 8 times better than random |
| Maritime Southeast Asia | about 0.01 in 2025, unstable | Finds fires about 14 times better than random, but little better than a season-only guess: Indonesian fire years follow El Niño |

The score card also shows a calibration table. In the highest band (20% and up) India said about 36% and about
37% burned: good. Mekong said about 38% and about 30% burned: the model is too confident there. Calibration is
decent, not perfect, and is still to be improved (see 03-future.md).

## Climate (El Niño and Indian Ocean Dipole) test

- Method: a small correction to each place's history odds, using the two indices a few months earlier. Slopes
  are fitted per coarse block, shrunk toward a region-wide slope, and fitted only on earlier years. Settings
  were tuned on 2021 to 2022 only. 2023 to 2025 stay as the test.
- Mekong: better on the tuning years, **worse on test years 2023 (-0.013) and 2024 (-0.028)**, about even in 2025
  (+0.004). Not robust. Not used.
- Maritime: the run crashed after 3 of 16 settings (cause not checked, probably memory with 66,043 hexagons).
  Before the crash, lag 3 months with 4-degree blocks looked slightly better than history on the tuning years
  (log-loss 0.0899 against 0.0933); lag 6 looked worse. No test-year result yet.
- Nothing from the climate model is exported or shown.

## Data the project has (outside git, on the old laptop)

Folder `~/GeoHarmonixData`:
- `raw/viirs-snpp`: 14 India files and 140 Southeast Asia files (VIIRS Suomi NPP, 2012 to 2025)
- `raw/climate`: NOAA ONI and DMI index files
- `derived`: land hexagon lists and the fire tables per region (about 19 MB)

Inside git: the finished forecasts for 3 regions in `apps/workbench/public/forecast/` (8.3 MB).

## Open problems (from the 2026-12-06 report, not re-checked unless noted)

1. The older 1 km "Fire spots" view (India only) still shows history rates, not proven chances. It is behind the
   toggle "1 km spots". The new hexagon forecast is the one with a score card.
2. Satellites have stopped: Suomi NPP new data ended 2026-11-02 and Terra ended 2026-12-01. The Live panel
   should say "retired" instead of "silent".
3. The Live feed keeps only the newest 3,000 detections per satellite, so counts are "at least".
4. The Places comparison can mislead, because satellites were added in 2012, 2018 and 2024.
5. The Briefing panel says "Unavailable" because the analysis service (port 5901) is not running.
6. Machine words on the page (for example "FIRMS_MAP_KEY not set") and overlapping dots when zoomed out.
7. The header "Methodology" link and README badges still point to the older repository, not `GeoHarmonix-v2`.
8. Old lint errors in `nasa-map.tsx`.
9. The other agent's changes (astryx packages, `globals.css`, `places/*`, `region-forecast-view.tsx`,
   `place-forecast-report-card.tsx`, `fire-return-report.ts`) were committed together in `e2bd1f1` without a
   review. The forecast page does not use `region-forecast-view.tsx` any more.
10. The 3D camera is a little off-centre after picking a country (tilt shifts the view).
11. A small local copy of MapLibre's worker file must be refreshed when `maplibre-gl` is upgraded.

## Rules the user set (keep following them)

- Ask before every download and every package install. Say the file, source and size.
- Never type or print keys or passwords.
- Do not commit or push unless the user asks for it. Only use `GeoHarmonix-v2`.
- Be honest: show weak results, say what was not checked.
- Claude builds the prediction model directly. The Antigravity loop stays for other work.
