# HANDOFF: where the project stands

Written 2026-12-09 so a new Claude session (on another laptop) can pick up without the old chat.
Read this first. Then read `PREDICTION_MODEL_PLAN.md` (the plan) and `PROJECT_REPORT.md`.

## What we are building

GeoHarmonix is a monorepo. The new product on top of it is a **fire forecast**: pick any place, a
date window, and see the chance that a satellite detects a fire there, on a real zoomable map
(flat, and 3D with terrain). Regions, in this order: India, Mekong and Vietnam, Maritime Southeast
Asia, and only the Amazon fire arc (not all of Brazil or Colombia).

- `apps/workbench`: Next.js 16 / React 19 / next-intl (en, hi, vi) / Tailwind v4 website. Dev server on **port 5900**: `bun run dev`.
- `apps/benchmark-cli`: Python (model + data tables). Run with the repo `.venv` (h3, numpy, pandas; no scikit-learn or LightGBM yet).
- `agy-tasks/`: old queue for the Antigravity CLI (`agy`). Not used for the prediction model.

## How the user works (important)

- The user wants **Claude to design and build the prediction model directly**, step by step, with their OK at each gate.
- **Ask before every download and every package install**, naming the file, source and size. Never type or print keys or passwords.
- **Do not commit or push unless the user asks for that action.** Work only with the repo `origin` = `https://github.com/rosdebbu/GeoHarmonix-v2` (never the older `GeoHarmonix` repo). This repo is **public**: never put keys, emails or personal paths in files.
- Plain language, honest numbers. Say what is not verified. Do not hide weak results.

## Data decisions (fixed)

- Label: NASA VIIRS **Suomi NPP** only, 2012-2025, from the public country archives
  `https://firms.modaps.eosdis.nasa.gov/data/country/viirs-snpp/<year>/viirs-snpp_<year>_<Country>.csv`
  (no key). Country names: India, Vietnam, Lao_PDR, Cambodia, Thailand, Indonesia, Philippines, Malaysia, Timor-Leste, Brunei_Darussalam, Singapore.
- Hexagons: H3 resolution 6 (about 36 km², edge 3.23 km). 73 five-day windows per year.
- Target: at least one vegetation fire (type 0, confidence not 'l') in the hexagon during the window.
- Split: train 2012-2020, calibrate 2021-2022, **test 2023-2025 (never tune on it)**.
- Weather rule: only values from before the forecast window. Nothing from inside it.

## Where the data lives (NOT in git)

Default folder `~/GeoHarmonixData` (override with env var `GEOHARMONIX_DATA`):

| Path | What | How to rebuild |
|---|---|---|
| `raw/viirs-snpp/*.csv` | 14 India files + 140 Southeast Asia files | download the URL pattern above |
| `raw/climate/oni.ascii.txt` | NOAA El Niño index (23 KB) | `https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt` |
| `raw/climate/dmi.had.long.data` | NOAA Indian Ocean Dipole (20 KB) | `https://psl.noaa.gov/gcos_wgsp/Timeseries/Data/dmi.had.long.data` |
| `derived/<region>_land_cells.json` | land hexagon centres | see below |
| `derived/<region>_fire_h3r6.npz` | years x windows x hexagons fire table | `fire_forecast build <region>` |

The website does **not** need this folder: the finished forecasts are committed under
`apps/workbench/public/forecast/<region>/` (india, mekong, maritime; 8.3 MB).

Land hexagon lists (`apps/benchmark-cli/scripts/`):
```
python cells_region.py <west> <south> <east> <north> cells.json     # all H3 res-6 centres in a box
bun land_cells_from_states.ts <region> cells.json out.json           # keep those inside the region's state outlines
bun land_cells_india_districts.ts cells.json out.json                # India: keep those inside a district
```
Region boxes are in `apps/workbench/src/lib/workbench/regions.ts`. Put results in `derived/<region>_land_cells.json`.

## Setting up on a new laptop

```
git clone https://github.com/rosdebbu/GeoHarmonix-v2.git
cd GeoHarmonix-v2
uv sync                       # Python workspace -> .venv (h3, numpy, pandas...)
cd apps/workbench && bun install && bun run dev    # http://localhost:5900/workbench/india
```
Then start `claude` in the repo folder: `CLAUDE.md` loads this file. The website works at once (the forecasts are in git).
To run the model you also need the data folder above: copy `~/GeoHarmonixData` from the old laptop, or rebuild it.
Claude's own memory notes do not travel between laptops, which is why the user rules are written out here.

## Commands

```
# model (from apps/benchmark-cli/src, repo venv)
../../../.venv/Scripts/python.exe -m benchmark_cli.fire_forecast build|eval|export <india|mekong|maritime>
../../../.venv/Scripts/python.exe -m benchmark_cli.fire_climate eval <region>     # El Niño / IOD test
PYTHONPATH=src pytest apps/benchmark-cli/tests                                    # history-baseline leak test

# website (from apps/workbench)
bun run dev        # http://localhost:5900/workbench/<india|mekong|maritime|amazon>
bun check          # type check
bun test src/lib   # unit tests (96 pass)
bun fmt            # format
npx oxlint --max-warnings=0 <paths>   # lint. Files must stay under 450 lines.
```

## What is built

1. **History baseline model** (`fire_forecast.py`): chance for a hexagon and window = how often that hexagon burned in the same season in earlier years only, shrunk toward the region-wide seasonal rate. Writes the score card and the exported forecast files.
   Stored format: each window file is gzip of `[outlook N | said(replay year) N | actual N]` bytes, chance = byte / 200 (steps of 0.5%). `cells.bin.gz` = Int32 lat*1e4 (N) then lon*1e4 (N).
2. **Forecast map** (flat): `apps/workbench/src/components/workbench/fire-spots/forecast-map-view.tsx` and `forecast-card.tsx`. Coloured hexagons over a real Street/Satellite map (`nasa-map.tsx` + `tile-sources.ts` `drawCells`), window picker, modes (outlook / what we said for 2025 / what burned in 2025), country and state pickers that zoom, hover tooltip, score card. Data loader: `src/lib/workbench/forecast-grid.ts`.
3. **3D forecast map**: `forecast-3d-map.tsx` (MapLibre GL 6.21, terrain from free key-less AWS terrarium tiles, one extruded hexagon per cell, taller = likelier) and `src/lib/workbench/forecast-hex.ts`. The bundler cannot load MapLibre's worker, so a copy sits at `apps/workbench/public/maplibre/maplibre-gl-worker.mjs`; **refresh it from `node_modules/maplibre-gl/dist/` when upgrading maplibre-gl**.
4. **Section wiring**: `fire-spots-section.tsx` (exactly 450 lines: the lint limit). India has a toggle "Forecast map / 1 km spots". Mekong and Maritime show the forecast map. Amazon shows "being built".
5. Titles and text in en/hi/vi: namespaces `Spots` and `Forecast` in `src/i18n/messages/*.json`.

## Results so far (held-out test years)

History only, Brier skill against a season-only guess:
- India about +0.13 to +0.15 (finds fires about 10 times better than random).
- Mekong about +0.15 to +0.18.
- Maritime weak and unstable (about 0.01 in 2025): Indonesian fire years follow El Niño, which history alone cannot see.

Climate correction (`fire_climate.py`, El Niño + Dipole, per-block slopes, fitted only on earlier years):
- **Mekong: not robust.** Better on the 2021-2022 tuning years, worse on test 2023 (skill -0.013) and 2024 (-0.028), about even in 2025 (+0.004).
- **Maritime: unfinished.** The run crashed (exit code 4, cause not checked, probably memory with 66,043 hexagons) after 3 of 16 settings. Before the crash: lag 3 months, 4-degree blocks looked better than history on 2021-2022 (log-loss 0.0899 vs 0.0933); lag 6 looked worse. No test-year result yet. Nothing from the climate model is exported or shown on the website.
- Finding while tuning: only about 8 years vary, but each year has 100k+ hexagon-windows, so the shrink strength must be huge (1e4 to 1e7) to matter.

## Next steps (in order, each needs the user's OK)

1. **Maritime climate result.** Re-run with a smaller grid (for example lag 3 only, blocks 4 and 8, shrink 1e5 to 1e7) and less memory (process fewer settings per run, or use float16/subsample cells). Report test-year skill honestly. Only export it if it beats history on 2023-2025.
2. **Weather** (needs a yes first). NASA POWER daily regional API: 1 parameter per request, at most 10 x 10 degrees, about 2 MB and 7 s per tile-year. Rain, temperature, humidity for 2011-2025 over about 40 tiles = about 1,700 requests, about 3.4 GB, about 3 hours. Shrink to float16 per tile-year as it downloads. Then features: rain total, days since rain, dryness. Needs `pip install lightgbm scikit-learn` into `.venv` (needs a yes). Then calibrate and compare with the Fire Weather Index (see the plan, section 4).
3. **Amazon fire arc.** Not downloaded. Plan: FIRMS area API for 14 S to 4 S, 62 W to 50 W (about 1,000 requests of 5 days, about 0.5-1 GB). Uses the user's FIRMS key (never print it). Needs a yes. Then land cells, `build amazon`, `export amazon`; add `amazon` to `FORECAST_REGIONS` in `forecast-grid.ts` and `REGIONS` in `fire_forecast.py`.
4. Browser-check Hindi and Vietnamese on the forecast and 3D views; fix the 3D camera so picking a country centres it better.
5. Clean up the other agent's earlier changes (they are uncommitted or unreviewed): `region-forecast-view.tsx`, `place-forecast-report-card.tsx`, `fire-return-report.ts` (not used by the new view), astryx packages in `package.json`/`bun.lock`/`globals.css`, `places/*`, some hard-coded English. Fix the header "Methodology" link, which still points at the older `rosdebbu/GeoHarmonix` repo.
6. Update `PREDICTION_MODEL_PLAN.md` with the results above.

## Known gotchas

- `nasa-map.tsx` has old lint errors (purity, refs). `fire-spots-map.tsx:130` has one old warning. Not from this work.
- Windows paths: the data folder is outside the repo; the dev server and model both run on Windows with Git Bash and PowerShell.
- The analysis service (port 5901) is not running and not needed for the forecast.
- Do not train on 2023-2025. Weather and climate values must come from before the window.
