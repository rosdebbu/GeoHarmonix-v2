# 01 Past: what happened, in order

## Where the project started

GeoHarmonix joins 26 years of NASA satellite fire records (FIRMS) so years can be compared. The old sensor
(MODIS, since 2000) sees only large fires; the newer one (VIIRS, since 2012) sees small ones too, so raw counts
jump for a reason that is not real. The project removes that jump. It was built for the 2026 NASA Space Apps
Challenge ("Harmonization of MODIS and VIIRS Hot Spots"). It has four regions (Mekong and Vietnam, Amazon fire
arc, India with Bangladesh and Myanmar, Maritime Southeast Asia), a website in English, Hindi and Vietnamese, and
a Python side for the calculations. The repository is a monorepo: `apps/workbench` (website),
`apps/benchmark-cli` (model code), `packages/*`, `agy-tasks/` (queue for the second assistant).

## 2026-12-04: audit, live graph, first fire-prediction idea

- The user asked for a full bug check of the project and a written list of what to improve. Result:
  `IMPROVEMENT_PLAN.md`. The code audit was started and stopped early, so it is not complete.
- The walkthrough (first-visit tour) lagged on slow systems and the live data graph was weak. Claude fixed the
  walkthrough and built a proper live graph. The graph was only checked with made-up data at that time.
- The user's idea: use the 26 years of fire history to say where a fire can happen again, with a percentage,
  the years and the place. Claude wrote `FIRE_PREDICTION_PLAN.md` (pick a place, then see exact 1 km spots,
  then a chance) and `UI_ARCHITECTURE.md` (new page order). The user pushed back on a first version and asked
  for the Punjab / Haryana / Maharashtra style of picking a place, with a Google-Maps-like map.
- Way of working agreed: Claude makes the architecture and task files, the Antigravity CLI writes the code, and
  Claude checks. A queue and rules were set up in `agy-tasks/`. Headless Antigravity cannot run terminal
  commands, so tasks are read-and-edit only and Claude runs the checks.
- Tasks done through that loop: 003 (real street and satellite map in Fire spots) and 004 ("two eyes" Sensor
  lab: of every 10 places the new satellite saw, the old one saw about 3). A recount of the raw files matched
  the page for all 56 region-years.
- The local website would not start for the user at one point (the cause is not recorded here). Next.js was
  also upgraded to 16.5.0, a security fix the tool asked for.
- The NASA FIRMS key was set in `.env` (kept out of git). The Live panel's chart then worked with real data.
- Rules the user set on this day: do not commit until told; never push to or use GitHub with this work unless
  asked. Later in the day the user said "upload all" and the project was uploaded to
  `https://github.com/rosdebbu/GeoHarmonix-v2` (public) on 2026-12-05. That is the only repository to use.

## 2026-12-06: honest report, then the real prediction model

- The user asked for a report and for an honest answer on whether a prediction model is possible. The report
  (`PROJECT_REPORT.md`) found a hard truth: the 1 km "fire spots" chance had **negative skill** on held-out
  years (Punjab November -0.10, Haryana November -0.02, where 0 means no better than the average). The
  percentages on the page were only history rates, and different runs disagreed (11 to 45%).
  The raw files also held just one 5-day window per region per year, so most months had one year of data.
- The user then set the direction: a prediction model for any place (not a few known hot spots), built
  step by step, India first, then Vietnam, then Indonesia, then wider. Claude builds it directly, not through
  Antigravity. This replaced the "top districts" idea.
- `PREDICTION_MODEL_PLAN.md` (version 2) was written with six fixes from a review the user pasted: constant
  satellite label (Suomi NPP only, 2012 to 2025), no weather from inside the forecast window, a proper
  split (train 2012 to 2020, calibrate 2021 to 2022, test 2023 to 2025), a score card using Brier skill,
  log-loss, PR-AUC and a calibration table, compact storage, and a plan for scale.
- Phase 0 (no downloads) checked which satellite files exist. Findings: Suomi NPP standard data runs to
  2026-08-31 and its near-real-time feed ended 2026-11-02; Terra ended 2026-12-01.
- With the user's yes: 14 India Suomi NPP files (643 MB). Phase 1 built the history baseline: for each hexagon
  (H3 level 6, about 36 km², about 88,600 over India) and each of 73 five-day windows, the chance comes from
  how often that hexagon burned in the same season in **earlier years only**. Test result for India: skill
  against a season-only guess about +0.13 to +0.15, finding fires about 10 times better than random. This was
  the first honest, positive result.
- Scope change by the user: not the whole world, and not all of South America. Only Southeast Asia plus the
  Amazon fire arc. The user said "SE Asia only" and a 140-file download was approved (Vietnam, Laos, Cambodia,
  Thailand, Indonesia, Philippines, Malaysia, Timor-Leste, Brunei, Singapore). Mekong skill about +0.15 to
  +0.18. Maritime skill was weak and unstable (about 0 in 2025), because Indonesian fire years follow El Niño.
- The website got a new "Fire Return Forecast" section with a big title, a hexagon map over the real
  street/satellite map, a 5-day window picker, "what we said / what burned" replay for 2025, a score card, and
  place pickers that show each region's own countries and states (not India's Punjab for every region).
- The user asked for the commands to upload the other agent's changes and to make several commits, only to
  `GeoHarmonix-v2`. Six commits were made (`d1f7cb2` to `8be808b`).
- The user disliked the other agent's "Country & State Forecast" view ("becoming a shed"), preferring the
  earlier map-based work. That view is no longer used by the page, but its files remain.
- The user also wanted a 3D map like one they had seen on a past project. Decision: build the flat real-map
  forecast first, then a 3D view. Google Maps was not chosen (it needs the user's own key and billing).

## 2026-12-09: 3D view, climate test, handoff

- The 3D forecast map was built: MapLibre GL with free terrain tiles, one extruded hexagon per cell, taller
  and darker means likelier, tilt and rotate, Street/Satellite switch. Checked in the browser for Mekong and
  India. MapLibre's worker file had to be copied to `public/maplibre/` because the bundler could not load it.
- Weather and El Niño work started. The user approved only the small step first: two NOAA index files
  (El Niño ONI and Indian Ocean Dipole, 43 KB in total). Result so far: on Mekong the climate correction
  helped on the tuning years but hurt on test years 2023 and 2024, so it is not robust there. The Maritime
  run crashed early with no test result. Nothing from it is shown on the website.
- Because the user is changing laptops, a `HANDOFF.md` and a `CLAUDE.md` were written so a new session can
  recover the context, and the land-cell scripts were copied into `apps/benchmark-cli/scripts/`.
- The user ran the commits and pushed to `main` (`bba5a8a` to `e2bd1f1`). This `planning` branch was then
  requested.

## Things that went wrong, so they are not repeated

- The first 1 km fire-spot percentages were shown before they were proven. They had negative skill. Lesson:
  prove a number on held-out years before showing it.
- Raw data was one 5-day window per year, which looked like a full archive. Lesson: check what a data file
  really covers before building on it.
- Almost downloaded all of South America. The user stopped that. Lesson: say what will be downloaded, and why,
  before any download, and keep to the scope the user set.
- The shrink setting in the first climate run had no effect, because it was tiny next to the size of the data.
  Lesson: with about 8 usable years and over 100,000 cell-windows per year, a penalty must be very large to matter.
- The first 3D map was blank (MapLibre's CSS collapsed the container) and then failed to load its worker.
  Both fixed and checked in the browser.
