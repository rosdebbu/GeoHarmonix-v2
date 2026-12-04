# Task 004: Sensor lab, "two eyes on the same ground"

Approved by the user on 2026-12-05. Read `agy-tasks/RULES.md`, `DESIGN.md` and `apps/workbench/AGENTS.md` first.
Read and edit files only. Run no commands. Claude runs the build script and all checks.

## Goal

Today the section says the newer satellite sees about 6 times more, but not why.
Show it: on the same real ground, in the same five days, what each satellite saw.

## 1. Counting rules: `apps/workbench/src/lib/workbench/two-eyes.ts`, with a test

Pure functions, no file or network access.

- A **place** is one 0.02 degree square on one date: `date | floor(lat/0.02) | floor(lon/0.02)`.
- A place of one sensor is **also seen** by the other when the other has a place on the same date in the same square or one of the 8 squares around it.
- Return per year: `viirsPlaces`, `viirsAlsoModis`, `modisPlaces`, `modisAlsoViirs`.
- `ofTen(also, all)`: whole number 0 to 10; `null` when `all` is 0.
- **Example area:** a 0.2 degree box. Among boxes with at least 30 VIIRS places and at least 3 MODIS places, take the one whose own "also seen" share is **closest to the share of the whole region** that year. Do not pick the most dramatic box. Ties: the box with more VIIRS places, then the smaller key. No box: `null`.

The test covers: a match across a square border, no match on another date, `ofTen` with zero, and that the example box is the typical one, not the most extreme one.

## 2. Data script: `apps/workbench/scripts/build-two-eyes.mjs`

Run with bun (Claude runs it). It imports the functions above.

- Years and dates: `data/processed/empirical_results.json`, `<region>_empirical_epochs[].date_window`, for the four regions.
- Files: `data/raw/<region>__<sensor>__<date_window>__5d.csv`. Skip `_season` files. Sensor names starting `MODIS` are the old sensor, `VIIRS` the new one.
- Use every raw row (same basis as the headline, which uses raw detections). Columns: `latitude, longitude, scan, track, acq_date`.
- Only years that have both sensors.
- Write `apps/workbench/public/two-eyes/<region>.json`: per year the four counts, and the example area `{ box: [west, south, east, north], modis: [[lon, lat, scan, track]], viirs: [[...]] }`.
- A missing or unreadable file is an error that stops the script. Never treat it as zero.

## 3. Screen

Keep: section title, year selector, scorecard, technical detail, `data-testid="sensor-lab"` and `data-testid="sensor-lab-headline"`.
Delete `components/workbench/sensor-lab/sensor-comparison.tsx` (this task allows it) and its unused text keys.

Order, top to bottom:

1. **Headline**, from the data: "Of every 10 places where the newer satellite saw fire in 2015, the older one saw 3." Ten small dots, `ofTen` of them filled (draw with CSS, no text symbols; give them a text label for screen readers). Under it one small line: the older sensor count, the newer sensor count and "N times more".
2. **Left, wide: `two-eyes.tsx`.** A real map (reuse `NasaMap`) of the example area.
   - `SegmentedControl`: Older sensor / Newer sensor / Both. Start on Both.
   - Each detection is drawn **as its real footprint**: a rectangle centred on `lon, lat`, `scan` km wide (east-west) and `track` km tall (north-south), using the `outlines` prop. Older: amber. Newer: cyan. (`scan` is not exactly east-west; say "approximate size" in the caption.)
   - Layers `['satellite', 'street']`, `defaultBase="satellite"`, `ageLegend={false}`. Fit the box with the `target={{ key, box }}` prop; the `bbox` prop stops at zoom 9.
   - `points` may be empty; the footprints are the picture.
   - Caption: the dates, "A typical area for this year, chosen by rule", and "The background picture is recent, not from <year>".
3. **Right: the scorecard** (existing). On phones everything stacks.
4. **`gap-bars.tsx`: "How big was the gap each year?"** One bar per year that has both sensors, height = newer divided by older (from `lab.epochs`), value written above each bar. Each bar is a button that selects the year; the selected one is marked. Build with HTML elements, not a stretched SVG, so text keeps its normal size. On phones the row scrolls sideways.
5. One sentence under the headline picture: "Smaller view size is one reason. The satellites also pass at different times of day."

States:
- Year with no newer sensor: keep the existing "older only" headline, no map, a short line saying why. Never show 0 of 10.
- Data file loading or missing: say so. Never show zeros.

## 4. Fix a map bug

`nasa-map.tsx`: the layer radio buttons all use `name="nasa-base"`, so several maps on one page share one radio group. Give each map its own name with `useId`.

## Text

English, Hindi and Vietnamese, same keys. Plain words. Say "detections" or "places", never "fires counted".

## Do not

- No new packages. No changes to data under `data/`, to calibration numbers or to other sections.
- Keep each new file under 300 lines.

## Done when (Claude checks)

- Type check, web tests and lint on the new files pass.
- The script runs; India 2015 gives about 3 of 10.
- Browser: desktop and 390 px; the three buttons change the picture; no console errors.

## Report

Write `agy-tasks/reports/004-two-eyes.md`.
