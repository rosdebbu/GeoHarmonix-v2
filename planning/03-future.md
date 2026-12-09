# 03 Future: what to do next

Order matters. Each step ends at a gate: Claude shows the result and the user says go. Anything that downloads
files or installs packages needs the user's yes first, with the file, source and size named.

## The goal

For any place in the project's regions, on a real zoomable map (flat and 3D): the chance that a satellite
detects a fire there in a 5-day window, with a score card that proves the chance is honest.
Regions: India, Mekong and Vietnam, Maritime Southeast Asia, and the Amazon fire arc only. This is not an alarm
system and must never be worded as one.

## Next steps, in order

### 1. Finish the climate test on Maritime (no download needed)
- Re-run with a smaller grid (lag 3 months only, blocks of 4 and 8 degrees, shrink strength 1e5 to 1e7) and less
  memory (fewer settings per run, or smaller number types).
- Report the 2023 to 2025 result honestly. Only export and show it if it beats history on those years.
- Gate: the user sees the numbers.

### 2. Weather (needs the user's yes: about 3.4 GB, about 3 hours, plus a package install)
- Source: NASA POWER daily regional data, no key. One variable per request, at most 10 by 10 degrees, about 2 MB
  and 7 seconds per tile-year. Rain, temperature and humidity for 2011 to 2025 over about 40 tiles is about
  1,700 requests. Shrink each tile-year to small numbers while downloading, about 0.4 GB kept.
- Features: rain total, days since rain, dryness, all from before the forecast window.
- Model: LightGBM (and scikit-learn) installed into the project's `.venv` (needs a yes), then calibration on
  2021 to 2022, then compare with the history baseline and with the Fire Weather Index.
- Pass mark: beats history on 2023 to 2025, and "30%" really means about 30%.
- Gate: it beats the baseline on the test years. If it does not, keep the history map and say "history only".

### 3. Amazon fire arc (needs the user's yes: about 1,000 requests, about 0.5 to 1 GB)
- Box 14 S to 4 S, 62 W to 50 W, from the FIRMS area API, 5 days per request, using the user's key (never print it).
- Then land cells (scripts are in `apps/benchmark-cli/scripts/`), `build amazon`, `export amazon`.
- Add `amazon` to `FORECAST_REGIONS` (`forecast-grid.ts`) and `REGIONS` (`fire_forecast.py`).

### 4. Calibration and the score card
- Mekong is over-confident in the top band (said about 38%, burned about 30%). Calibrate on 2021 to 2022 and
  show the table before and after.
- Add the Brier skill against history alone once there is a second model to compare.

### 5. Polish the app
- Check Hindi and Vietnamese on the forecast and the 3D view; fix the 3D camera after picking a country.
- Make the forecast the default view for India (it opens on "1 km spots" today), or retire the 1 km view until
  it has a proven score.
- Replace machine words with plain words; fix overlapping dots; fix the Live panel wording for retired satellites.
- Phone width and light theme for the new sections.

### 6. Clean up
- Review the other agent's changes that went in together in commit `e2bd1f1`: astryx packages, `globals.css`,
  `places/*`, `region-forecast-view.tsx`, `place-forecast-report-card.tsx`, `fire-return-report.ts`. Keep or remove
  each, and remove hard-coded English.
- Point the header "Methodology" link and the README badges at `GeoHarmonix-v2`.
- Fix the old lint errors in `nasa-map.tsx`.
- Update `PREDICTION_MODEL_PLAN.md` with the real results.

### 7. Honesty tools (from the plan, phase 7)
- A public scoreboard: after each 5-day window ends, compare what was said with what happened.
- A short model card: data, tests, limits.

## Bigger ideas, not started (from the 2026-12-06 report)

| Idea | What it would give | Needs |
|---|---|---|
| "Is this normal here?" in Places | Compare a state with its own history using the old sensor only, so the satellite change does not mislead; rank this year among 25 | Data already in the project |
| "Three eyes" live watch | Join the sharp satellites (VIIRS, every 12 hours) with fast geostationary ones (every 10 minutes) to answer "is something burning near me now, and how sure are we" | Another data source: the current feed has no geostationary data |
| More regions and one world model | Amazon beyond the fire arc, Africa, Australia, North America, Siberia; tested by leaving one region out each time | The user's scope decision. For now the scope is Southeast Asia plus the Amazon fire arc only |
| Put the site online | A public address, a demo video | A server and secrets; the deploy files exist |
| A short paper on the MODIS to VIIRS bridge | A write-up of the original calibration work | None |
| NASA swath outlines, VIIRS version 2 products | Show "what was actually seen" and check the calibration | Download approval |
| Next Space Apps entry | A reason to polish and present | The 2027 date is not announced yet |

## For live use later

- Suomi NPP ended on 2026-11-02 and Terra on 2026-12-01. For live forecasts the label must use NOAA-20 and
  NOAA-21, so add an "observation effort" feature and check calibration for each satellite era separately.
- Yearly country files for NOAA-20 and NOAA-21 were not found under the file names tried. Use the 5-day feed or
  the FIRMS archive request (needs a login) when that step comes.

## What each step needs from the user

| When | What |
|---|---|
| Before any download | A yes, after Claude names the files, source and size |
| Before any package install | A yes |
| Free accounts | The user creates the account and keeps the password; Claude never types passwords or keys |
| Each gate | The user looks at the result and says go |
| Commits and pushes | Only when the user asks, and only to `GeoHarmonix-v2` |
