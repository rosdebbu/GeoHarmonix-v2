# Fire Spots Plan: Where Fires Happened, and Where They Can Happen Again

> **Status:** Planning & architecture spec (revised 2026-12-04). **None of the India spot pipeline or UI features below are built yet.** Exploratory numbers in Section 5 come from an offline check against existing raw files. Items marked *(my call)* are design proposals open for decision in Section 12.

---

## 1. Product Goal & Hard Guardrails

### User Workflow
1. **Pick a place in India:** state first (e.g. Punjab, Haryana, Maharashtra, Tamil Nadu), then district or city when district boundaries are added (e.g. Pune, Mumbai).
2. **Pick a time window *(my call)*:** a calendar month (`January`–`December`), with optional breakdown into GeoHarmonix 5-day pentads (e.g. `5–9 Nov`).
3. **Inspect historical spots:** every `~1 km` cell in that boundary where satellites observed vegetation fires across past years, with exact cell coordinates, dates seen, missing-data years distinguished from zero-fire years, and a **calibrated recurrence chance (%)**.
4. **Overlay live fires:** recent 3-day NASA FIRMS detections on the same map alongside historical spots.

### Hard Invariants (Failure Conditions)
The feature is considered **broken / unsafe to ship** if it violates any of these rules:
- **Never promises future ignition:** always frame as historical recurrence (*"a fire can happen; ~29% of spots with this record burned again"*), never as *"will burn"* or as an operational fire alert/warning.
- **Never displays an uncalibrated percentage:** probabilities must come exclusively from out-of-sample walk-forward calibration for that `(place, month, record_bin)` with adequate sample size (`n >= 30` spots), never `past_years / total_years`.
- **Never treats missing or failed downloads as "no fire":** incomplete archive windows or failed FIRMS API pulls must surface explicitly as `no data`, not `0 fires`.
- **Never singles out individuals or farms:** a `~1 km` grid cell (~100 hectares) spans multiple fields and settlements and must never be framed as compliance or legal evidence.

---

## 2. Target UI & Copy Spec (`DESIGN.md`-Aligned)

All visual tokens, typography, and bilingual/trilingual copy (`en`, `vi`, `hi`) follow [`DESIGN.md`](./DESIGN.md) and must satisfy `apps/workbench/src/i18n/messages.test.ts` (exact EN/VI key parity; HI preserves `{placeholder}` names).

```text
Place: [ Punjab v ]   District: [ all v ]   When: [ November v ]  (5-day peak: 5–9 Nov)
Coverage: VIIRS S-NPP archive 2012–2025 complete (14/14 yrs)  |  Live FIRMS: updated 6 min ago
+- Map: 1 km cells on focus polygon; sequential --fire/--amber ramp = calibrated %, --cyan ring = selected -+
|  Overlay toggle: [x] Historical spots   [x] Live FIRMS (last 72 h)                                          |
+-------------------------------------------------------------------------------------------------------------+

Spot  29.975 N, 75.595 E                      (0.01 deg cell, ~0.96 x 1.11 km)
Historical record (VIIRS S-NPP vegetation fires, 5–9 Nov): 12 of 14 measured years
  2024: 8 Nov   2023: 7 Nov   2022: 6 Nov   2021: 6 Nov   2020: 5 Nov   ...
  2025: no fire seen (coverage verified)
Calibrated recurrence (Nov):  ~29%  (95% CI: 25–33%, out-of-sample n = 412 spots)
Nearby live fires (within 5 km, last 72 h):  0 detections   [or "Live feed unavailable: FIRMS_MAP_KEY not set"]
Notice: Historical pattern only — not a forecast warning or legal proof.
[ Open coordinates in external map ]
```

| UI Element | `DESIGN.md` Token / Rule | Behavior When Unavailable / Uncalibrated |
|---|---|---|
| Coordinates, counts, %, dates | `--font-mono`, tabular numerals | Missing archive year prints `data missing`, never `0` |
| Spot ramp & selected cell | Sequential warm (`--fire` / `--amber`); selection `--cyan` | Uncalibrated state/month renders neutral `--grey` dots without % |
| Unreliable calibration notice | `--warn` inline status banner | Suppresses `%`; shows record + explanation (*"too few historical events in this month"*) |
| Live FIRMS overlay | Distinct live marker; never alters tested `%` in v1 | Shows `NASA key not set` or stale pull age without blocking historical spots |

---

## 3. Spatial Grid & Sensor Physics

### Why `0.01°` (~1 km) Cells
- **VIIRS (375 m nadir):** pixel footprint stretches up to `~750–800 m` near swath edges, plus multi-pass geolocation variance.
- **MODIS (1 km nadir):** stretches to `~2–4 km` off-nadir; **excluded from spot geometry** and reserved only if coarse pre-2012 regional context is ever needed.
- **Grid definition *(my call)*:** snap each detection `(lat, lon)` to a `0.01° × 0.01°` grid cell (`cell_lat = floor(lat * 100) / 100 + 0.005`, `cell_lon = floor(lon * 100) / 100 + 0.005`).
  - Footprint size in India: `~1.11 km × 0.96 km` (`~1.07 km²`) at `30° N` (Punjab) and `~1.11 km × 1.05 km` (`~1.17 km²`) at `18.5° N` (Pune).
  - Exact match to the `29.975, 75.595` coordinates already observed in Section 5, zero projection overhead, and coarse enough (~100+ ha) to avoid parcel-level over-interpretation.
  - *Alternative (H3 Resolution 8, ~0.74 km²):* GeoHarmonix already uses `h3` in `scripts/map_india_sample.py` for equal-area aggregation; keep H3 as an option if uniform cross-latitude hexagon area outweighs `0.01°` coordinate simplicity (Section 12).

### Critical Rule: Constant-Sensor Baseline (`VIIRS_SNPP_SP`)
In GeoHarmonix (`apps/benchmark-cli/src/benchmark_cli/fetch_real_firms.py`), VIIRS streams start in different years:
- `VIIRS_SNPP_SP`: continuous from **2012-01-20** onward
- `VIIRS_NOAA20_SP`: begins **2018-04-01**
- `VIIRS_NOAA21_NRT`: begins **2024-01-17**

Even for binary per-cell presence (*"burned at least once in window W of year Y"*), adding NOAA-20 and NOAA-21 doubles/triples satellite overpasses in later years, raising detection odds through intermittent cloud compared to 2012–2017. Therefore:
- **Historical spot counts and Model A/B calibration MUST use `VIIRS_SNPP_SP` alone** (with `VIIRS_SNPP_NRT` only for windows past the SP archival cutoff) so observation effort stays consistent across 2012–2025.
- NOAA-20 and NOAA-21 remain active for the **live 3-day FIRMS overlay** and optional post-2018 sensitivity checks.

### Static Thermal Source Exclusion
1. Retain only presumed vegetation fires (`type == 0`) in FIRMS Science Processing (`SP`) archives, dropping `type == 1` (volcano), `2` (static industrial/gas flare), and `3` (offshore).
2. Cross-filter against GeoHarmonix's persistent static-source mask (`REGION_DEFS.india.staticSources`, e.g. Delhi NCR, Ludhiana, Panipat kilns/refineries) **plus** an automated multi-month persistence filter (cells active across `>= 5` distinct calendar months per year) to catch unlabeled industrial heat sources in both SP and NRT feeds.
3. Apply GeoHarmonix Solar Zenith Angle hygiene (`SZA < 85°` handling consistent with `harmonization-core`).

---

## 4. Why "12 of 14 Years" Is Not an 86% Chance

In the exploratory check, spots burning in **7 to 9 of 9 past years** burned again in the same 5-day window in a held-out year only **29%** of the time. Three statistical effects drive that gap:

1. **Frequency vs. single-window probability:** a high historical count still leaves ~2 in 3 later 5-day windows dry (smoke/cloud cover, harvest timing shifts, soil moisture).
2. **Regression to the mean (selection bias):** scanning tens of thousands of `0.01°` cells surfaces the extreme tail whose past count happened to run high; future out-of-sample years regress back toward the group baseline.
3. **Non-stationarity:** farming practices, combine-harvester rules, and subsidy/enforcement shifts change real burning rates over time (Section 5 already shows lower counts at top Punjab spots in 2024–2025).

Therefore, every spot card separates two distinct metrics:
- **Record:** exact measured years & dates where VIIRS saw a fire in that cell (plus any missing-data years).
- **Tested chance:** out-of-sample calibrated probability `P(fire in target window | prior record_bin, place, month)` measured via walk-forward evaluation, paired with the **95% Wilson confidence interval** and **bin sample size (`n`)**.

The percentage displayed on screen **always comes from out-of-sample testing**, never from raw `k / N`. In parallel, evaluation tracks **capture rate** (share of next-year fires falling on previously burned cells) so users see where history misses new burn locations.

---

## 5. Exploratory Baseline on Existing Project Data

**Method of initial probe:** VIIRS `type == 0` vegetation fires snapped to `0.01°` squares for `5–9 November`, trained on `2012–2020` and tested on `2021–2025` inside rough bounding rectangles (not official state polygons):

| Past record (of 9 yrs, 2012–2020) | Burned again, all India box (`BBOX_INDIA`) | Burned again, Punjab–Haryana box |
|---|---:|---:|
| 1–2 years | 7% | 11% |
| 3–4 years | 19% | 20% |
| 5–6 years | 25% | 25% |
| 7–9 years | 30% | 29% |

- **Punjab–Haryana:** monotonic separation across all four bins (`11% -> 29%`), and **only 14%** of `2021–2025` fires fell on cells with zero `2012–2020` history (**86% capture**). Four recurring cells burned in **12 of 14 years** (`29.975, 75.595`; `30.435, 75.405`; `30.525, 75.005`; `30.635, 74.385`), with lower counts in `2024` and `2025` whose agricultural/cloud cause was not yet audited.
- **Pune area (negative control):** fails on today's archive. **95%** of `2021–2025` Nov fires fell on previously unburned spots, and November is outside Pune's main burn season (the `2024` monthly sample shows **363** detections in mid-March vs. **11** in early November). Multi-year data for Pune's March–April season is not downloaded yet.

**Gaps in this exploratory probe to fix in Step 2:**
1. Replace rough bounding rectangles with clipped state/district polygons.
2. Isolate single-sensor `VIIRS_SNPP_SP` across all years (preventing post-2018 NOAA-20 effort inflation).
3. Test all 12 calendar months with rolling walk-forward folds (`Y = 2018..2025`) instead of one Nov 5–9 split.

---

## 6. Repo Inventory: What Exists vs. What Is Missing

| Capability | Current State in Repo | Action Needed |
|---|---|---|
| Historical FIRMS client | `packages/firms-ingestion` (`FIRMSClient`, `BBOX_INDIA`, `BBOX_INDIA_NORTH`, 5,000 req / 10 min limit) | Add explicit coverage manifest & strict error raising on non-CSV/limit replies (`firms_client.py` currently returns empty `DataFrame` silently on API text errors) |
| India archive history | Only `5–9 Nov` across years + 11 monthly 2024 sample weeks in `data/raw/india*` | Download complete `2012–2025` `VIIRS_SNPP_SP` pentads (Sections 3 & 7) |
| Physics & static filtering | `packages/harmonization-core`, `scripts/map_india_sample.py`, `REGION_DEFS.india.staticSources` | Apply `type == 0`, multi-month industrial persistence filter, and SZA hygiene |
| Live 3-day FIRMS feed | `apps/workbench/src/lib/nasa-feed.ts` & `nasa-feed-panel.tsx` (10-min cache, `FIRMS_MAP_KEY`, `3,000` cap) | Reuse server feed / spatial radius query beside selected spot card |
| State shapes & search | `apps/workbench/public/map-search/india.json` (`build_south_asia_map.js`, `map-search.tsx`) | Reuse state polygons for state filtering and border clipping |
| District & city search | **Missing** | Evaluate & bundle simplified ADM2 polygons (e.g. `geoBoundaries` CC-BY 4.0 or DataMeet; verify attribution, topology, and `<500 KB` gzip size) |
| Spot builder & UI | **Missing** | Build CLI exporter in `apps/benchmark-cli` + Spot Explorer view & `en`/`vi`/`hi` copy in `apps/workbench` |

---

## 7. Data Ingestion, Storage & Completeness Plan

- **Request budget (`VIIRS_SNPP_SP`, 2012–2025):** `~73` 5-day windows/year `x 14` years `~ 1,022` API requests (or `~510` if FIRMS 10-day window stays well below API truncation limits; verify peak Oct–Nov & Mar–Apr row counts never truncate). At `~0.4–0.5 s` pacing, runs safely under FIRMS's `5,000 transactions / 10 min` ceiling (`~10–15 min` total runtime).
- **Estimated disk footprint:** `~1.3–1.5 GB` raw CSVs for `BBOX_INDIA`.
- **Storage separation (do not break existing CI):** store spot-pipeline downloads in a **gitignored directory** (e.g. `data/raw_spots/`), **not** inside `data/raw/`, which is integrity-pinned in `data/raw/SHA256SUMS` and verified by `tests/test_raw_data_integrity.py`.
- **NASA key prerequisite:** user supplies `FIRMS_MAP_KEY` (free from `https://firms.modaps.eosdis.nasa.gov/api/map_key/`) in local `.env` (gitignored).
- **Mandatory completeness ledger (`spots_coverage.json`):** every fetch logs `{window_start, day_range, source, http_status, header_valid, row_count, sha256}`. A valid `latitude,...` CSV with 0 rows marks `"checked_zero"`; any network error, HTTP non-200, or malformed payload marks `"missing"` for retry and blocks silent `"no fire"` display.

---

## 8. Modeling Progression & Promotion Gates

| Track | A. Spot History (v1 Baseline) | B. Spot + Neighbours & Recency (v2) | C. Weather + Landcover ML (Future) |
|---|---|---|---|
| Signal sources | Spot's own `VIIRS_SNPP_SP` prior-year burn record in that month | Adds `3x3` (`~3 km`) neighbour history, trailing-year decay, 7–30 d pre-window buildup | Adds ESA/MODIS cropland/forest mask + ERA5 dryness/wind/soil moisture |
| Explainable proof dates | Exact years & dates on the card | Exact spot + neighbour dates | Dates yes; feature attribution less transparent |
| Handles unburned cells | No (`0` prior -> base rate only) | Partially (neighbour spillover) | Partially |
| Engineering effort | Small–medium | Medium | Large (external climate raster pipeline) |

**Calibration & Promotion Protocol *(my call)*:**
1. **Walk-forward CV:** for every target year `Y in {2018..2025}`, compute features strictly from `t < Y` (test both full history and trailing 5-year / 8-year lookbacks to see how fast agricultural transitions age out).
2. **Minimum bin reliability gate:** suppress calibrated percentage whenever out-of-sample `n_spots < 30`, capture rate falls below reliability floor, or predicted probabilities fail monotonicity across record bins (`reliable: false`).
3. **Promotion rule:** Model B replaces Model A in production **only** if walk-forward out-of-sample **Brier Skill Score** improves across active states without worsening calibration error, while keeping Model A's exact proof dates on screen.

---

## 9. Version 1 Architecture, Artifact Contracts & Ship Criteria

- **Pilot rollout *(my call)*:** **Punjab & Haryana first** (calibration already validated in Nov), expanding to **Maharashtra (including Pune)** once Step 2 validates March–April seasonal recurrence on full `2012–2025` downloads.
- **Default time grain *(my call)*:** calendar **month** view primary (less noisy than narrow 5-day cuts), with optional 5-day pentad drill-down aligned to GeoHarmonix's 73-pentad archive.
- **Precomputed static artifacts (generated once offline by `apps/benchmark-cli`):**
  - `apps/workbench/public/spots/calibration.json`: keyed by `(state_id, month, bin)` -> `{p_hat, ci_low, ci_high, n_spots, capture_pct, reliable, suppress_reason?}`.
  - `apps/workbench/public/spots/<state_slug>.json`: lazy-loaded per state on demand (matching `loadPlaces()` / `loadEpochs()`), storing `{coverage_by_year, grid_deg: 0.01, sensor: "VIIRS_SNPP_SP", spots: [{lat, lon, district_id, years_seen, month_hits}]}`.
  - Target compressed asset budget: `< 1.5 MB` per high-density agricultural state so browser load stays responsive.
- **Scope exclusions for v1:** single-field/sub-parcel precision (`< 1 km`), automated alerts/warnings/SMS push, weather/wind forecasting, live-fire Bayesian probability feedback (live fires sit alongside calibrated history only).

### Acceptance & Verification Gates
1. Unit & contract tests in `pytest` (`apps/benchmark-cli` grid snapping, static exclusion, leakage-free CV, ledger integrity) and `bun test` (`apps/workbench` JSON parser, suppressed-calibration fallback, `messages.test.ts` EN/VI/HI parity).
2. Full-coverage ledger check confirming zero `"missing"` windows silently rendered as `0`.
3. `DESIGN.md` compliance + `oxlint --max-warnings=0` + `typecheck` + `scripts/check-docs.py --scan`.

---

## 10. Phased Execution Roadmap

| Step | Scope | Primary Locations | Definition of Done |
|---|---|---|---|
| **1** | **Full India VIIRS archive** | `packages/firms-ingestion`, `data/raw_spots/` | `2012–2025` `VIIRS_SNPP_SP` windows downloaded; `spots_coverage.json` shows zero unresolved errors and clear `checked_zero` vs `missing` flags |
| **2** | **Grid builder & walk-forward calibration** | `apps/benchmark-cli`, `tests/` | Clipped state tables (like Section 5) across all 12 months for Punjab, Haryana & Maharashtra, with Wilson CIs, Brier scores & reliability suppression flags |
| **3** | **State spot map & proof card** | `apps/workbench` (`SpotExplorer`), `i18n/` | Selecting Punjab & a month shows `0.01°` spots, coordinates, dates, calibrated `%` (or explicit suppression banner for Pune/off-season) |
| **4** | **District & city polygons** | `scripts/`, `public/map-search/` | Licence-cleared ADM2 boundary build (`< 500 KB` gzipped) lets users filter directly to Pune, Ludhiana, Mumbai, etc. |
| **5** | **Live FIRMS proximity badge** | `apps/workbench/src/lib/nasa-feed.ts` | Shows real last-72 h detections near selected spot, or honest `FIRMS_MAP_KEY not set` / stale-age status |
| **6** | **Method B spatial + recency upgrade** | `apps/benchmark-cli` | Walk-forward out-of-sample Brier Skill Score strictly beats Method A on Punjab, Haryana & Maharashtra before switching defaults |

---

## 11. Risks & Mitigations

| Risk | Consequence | Mitigation in Spec |
|---|---|---|
| **Practice & policy shifts** | Historically high cells drop sharply (observed in `2024–2025`) | Compare trailing 5–8 yr windows in Step 2 CV; display year-by-year hit history visibly on card |
| **Cloud & overpass gaps** | Short fires burned between S-NPP passes are missed | Keep `VIIRS_SNPP_SP` effort uniform; frame rate as *"chance fire is satellite-detected"* |
| **Static industrial heat** | Brick kilns/refineries look like `14/14` fire hotspots | Enforce `type == 0`, `staticSources` exclusion & multi-month persistence mask |
| **Boundary attribution & privacy** | Users mistake `~1 km` cell for farm/village guilt | Coarse `~1 km` grid (~100+ ha), plain copy forbidding legal/enforcement use |
| **Warning misuse** | Interpreted as live emergency forecast | Explicit non-warning notice on UI + never push alerts/thresholds |

---

## 12. Open Decisions Needed Before Building

1. **Grid cell geometry:** keep `0.01°` lat/lon cells (`~1 km`, matches Section 5 coords directly) or switch to equal-area **H3 Resolution 8** (`~0.74 km²`, already used in `scripts/map_india_sample.py`)?
2. **Time picker default:** calendar **month** (`November`, broader calibration sample) or **5-day pentads** (`5–9 Nov`, sharper crop-burning peak) as default?
3. **Launch sequence:** ship **Punjab & Haryana** right after Step 2 calibration, or wait until **Maharashtra / Pune** full-year March–April data & ADM2 district polygons are ready?
4. **District boundaries:** confirm acceptable open boundary source and license attribution (e.g. geoBoundaries ADM2 CC-BY 4.0 vs DataMeet India districts).
