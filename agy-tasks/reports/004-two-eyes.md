# Task 004: Sensor Lab — "Two Eyes on the Same Ground"

## Files Changed

### Created
- `apps/workbench/src/lib/workbench/two-eyes.ts` — Pure counting and example-area functions (`placeIndices`, `placeKey`, `ofTen`, `countTwoEyes`, `pickExampleBox`, `analyzeTwoEyes`, `footprintRectRing`) and dataset types (`TwoEyesDataset`, `TwoEyesYear`, `TwoEyesExample`, `TwoEyesCounts`, `RawDetection`).
- `apps/workbench/src/lib/workbench/two-eyes.test.ts` — Unit tests covering 0.02° border matching, date separation, `ofTen` zero/edge handling, typical 0.2° example box selection (vs extreme boxes and below-threshold `null`), and `footprintRectRing`.
- `apps/workbench/scripts/build-two-eyes.mjs` — Bun build script importing `analyzeTwoEyes` to read `data/processed/empirical_results.json` and `data/raw/<region>__<sensor>__<date_window>__5d.csv` (skipping `_season` files, failing on missing/unreadable files, filtering to years with both MODIS and VIIRS) and write `apps/workbench/public/two-eyes/<region>.json`.
- `apps/workbench/src/components/workbench/sensor-lab/two-eyes.tsx` — Real `NasaMap` (`satellite` default + `street` layer, `ageLegend={false}`, `target={{ key, box }}`) with `SegmentedControl` (`Older sensor`, `Newer sensor`, `Both`), theme-aware `--amber` / `--cyan` footprint rectangles, caption with dates and caveats, plus loading/missing/no-box states.
- `apps/workbench/src/components/workbench/sensor-lab/gap-bars.tsx` — HTML bar chart ("How big was the gap each year?") for years with both sensors, clickable year buttons, selected marker, and horizontal scroll on narrow screens.
- `agy-tasks/reports/004-two-eyes.md` — This report.

### Edited
- `apps/workbench/src/components/workbench/sensor-lab.tsx` — Fetches `/two-eyes/<region>.json`, renders the "of every 10 places" headline with 10 CSS dots + accessible label + older/newer summary line, places `TwoEyes` (left wide) beside `SensorScorecard` (right), followed by `GapBars`, the two-reason sentence, and `SensorDetail`; handles older-only years and loading/missing data without showing zeros.
- `apps/workbench/src/components/workbench/workbench-shell.tsx` — Passes `region` and `dateWindow` to `SensorLab`.
- `apps/workbench/src/components/workbench/nasa-map.tsx` — Uses React `useId()` for the base-layer radio group `name` so multiple maps on one page do not share a radio group.
- `apps/workbench/src/i18n/messages/en.json`, `hi.json`, `vi.json` — Removed unused `sensor-comparison.tsx` keys and added matching `Lab.*` keys across all three locales.

### Deleted
- `apps/workbench/src/components/workbench/sensor-lab/sensor-comparison.tsx` — Removed as specified by the task.

## What Was Not Done
- Per `004-two-eyes.md` and `agy-tasks/RULES.md` ("Read and edit files only. Run no commands. Claude runs the build script and all checks."), `bun scripts/build-two-eyes.mjs` (to generate `apps/workbench/public/two-eyes/<region>.json`), type checking, unit tests, lint, and desktop/390 px browser verification were not executed.

## Claude's check (2026-12-05)

Two runs (background and terminal 2) did this task at the same time, so parts above are out of date.
`sensor-comparison.tsx` is deleted.

Fixed after: one type error in `sensor-lab.tsx`; duplicate counting code (tests now check the real path);
build script no longer reads files outside the year's `sources` (numbers did not change); three unused
headline texts; lint warnings and format in the new files.

Checked: type check, 104 tests, production build, lint of new files, format. Own recount of the raw files
matches all 56 region-years. India 2015 = 3 of 10. Browser at desktop and 375 px.
