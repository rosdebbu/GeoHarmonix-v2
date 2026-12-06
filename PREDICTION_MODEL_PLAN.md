# Fire prediction model: plan, step by step (version 2)

Version 2, 2026-12-06. Claude builds this directly (not through Antigravity).
Version 2 adds six fixes from a review you pasted, and the real numbers from Phase 0.
This plan replaces the "top districts" idea. It covers any place, not only known hot spots.
`FIRE_PREDICTION_PLAN.md` (1 km spots) stays as background; its spot idea is dropped until a test proves it.

---

## 1. What we promise users

> "For this place, the chance that a satellite will detect a fire in the next 5 days."

- One map for any region. Each small area (a hexagon about 6 km across) has a chance from 0% to 100%.
- Pick a date. For a past date you see what we would have said, and what really happened.
- The map also shows what is burning now (live NASA data).
- Every chance comes with a range and a score card. The score card uses the measures in section 3, not "right X% of the time" (that wording misleads for rare events: saying "0% everywhere" is "right" most of the time).
- Not a warning system. Not for emergencies.

Why "chance that a satellite detects a fire": satellites pass a few times a day and clouds block them. A fire between passes is not seen. This holds for the model and for the data it learns from.

## 2. Honest limits

- Fires are rare. In most places on most days the true chance is very small. Small, correct chances are good.
- Most skill comes from season and place. Weather and dryness add skill for the next days. Sudden human ignition cannot be predicted exactly.
- Exact 1 km prediction is not realistic. About 6 km areas are.
- We only claim skill where tests prove it. If a region fails, we show the history map and say "history only".

## 3. The design

| Choice | Decision |
|---|---|
| Area unit | H3 hexagon, level 6 (about 36 km²). About 88,600 of them cover India's land. |
| Time unit | 5-day window (73 per year), the same as the project's calendar |
| What we predict | At least one VIIRS fire detection in the hexagon in the next 5 days (static heat sources and non-vegetation fires removed) |
| **Label basis (fix 1)** | **Phase 1 uses Suomi NPP only, 2012 to 2025: one constant satellite, so the number of satellites does not change the label.** Later, for live use with NOAA-20 and NOAA-21, we add an "observation effort" feature (the project already has one) and check calibration separately for each satellite era. |
| **History features (fix 4)** | For a row in year Y, "fire in earlier years" uses years strictly before Y (expanding window). "Last 7 and 30 days" end before the forecast start, with a 6-hour gap for NASA's delay. |
| **Weather (fix 2)** | Only observed weather **before** the forecast start: rain total, days since rain, rolling dryness. Nothing from inside the 5 days being predicted. Forecast weather is added only if tested against archived forecasts. |
| Model | History baseline first. Then LightGBM, then calibration. |
| **Split (fix 3)** | Train 2012 to 2020. Calibrate 2021 to 2022. Test 2023 to 2025. Calibration never touches the test years. |
| **Score card (fix 3)** | Brier Skill Score against the history baseline (above 0 = beats history). Log-loss. PR-AUC. A calibration table by low-chance band: 0 to 1%, 1 to 5%, 5 to 20%, 20% and up. Also compared with the Fire Weather Index. |
| Pass mark | Beats the history baseline on the test years, and "30%" really means about 30% |
| **Stored size (fix 5)** | Chances stored as whole numbers 0 to 100, in compressed sparse files. Raw and middle tables stay outside the project folder and out of git. The "pick a past date" replay uses the 2023 to 2025 test years only. |
| Scale (fix 6) | Phases 0 to 5 are regional. For the world model (Phase 6) the table is too big, so we keep all fire rows and a sample of no-fire rows, and correct the chances afterwards. |

## 4. What data the model uses

| Group | Examples | Source (checked at each step) |
|---|---|---|
| Past fire | Same season in earlier years. Last 7, 30 days. Neighbours. | NASA FIRMS |
| Weather | Temperature, humidity, wind, rain | NASA POWER (daily values for temperature, humidity, rain and wind are listed in its documents). Its grid size and whether it needs a key are **not confirmed yet**. ERA5 is the other choice and needs a free account. |
| Dryness and plants | Greenness, vegetation dryness | NASA MODIS vegetation products |
| Land | Land cover, elevation, slope | ESA WorldCover, SRTM |
| People | Population, roads, towns | WorldPop and similar |
| Climate swings | El Niño index (large for Indonesia, Amazon) | NOAA |

## 5. Phase 0 results (done, nothing downloaded)

**Satellites in FIRMS** (from NASA's own availability list, read with your key):

| Product | From | To |
|---|---|---|
| VIIRS Suomi NPP, standard | 2012-01-20 | 2026-08-31 |
| VIIRS Suomi NPP, near real time | 2026-09-01 | **2026-11-02 (ended)** |
| VIIRS NOAA-20, standard | 2018-04-01 | 2026-08-31 |
| VIIRS NOAA-21, standard | 2023-03-01 | 2026-08-31 |
| VIIRS NOAA-21, near real time | 2024-01-17 | now |
| MODIS, standard | 2000-11-01 | 2026-10-31 |

Standard data runs about 3 months behind. Near-real-time data covers the recent months.
FIRMS also lists a GOES source (since 2022-08-09). I have not checked its area; GOES covers the Americas, so it will not help India.

**How big is India?**

| Item | Number |
|---|---|
| Suomi NPP yearly India file (public, direct link, no login) | 38 to 60 MB each |
| 2012 to 2025, 14 files | **643 MB in total** |
| Detections per year (estimated from file size) | about 0.6 to 0.8 million |
| All 14 years | about 8.4 million rows |
| H3 level 6 cells over India's land | about 88,600 (counted from our district outlines, so approximate) |
| Full table, every cell × 73 windows × 14 years | about 91 million rows. We store only a sparse part. |
| Free disk on your computer | 541 GB |
| MODIS India, one year | about 6 MB |

NOAA-20 and NOAA-21 yearly country files were **not found** under the file names I tried. For them we would use the 5-day data feed or the website's archive request (needs a login). Phase 1 does not need them.

## 6. Phases (each ends at a gate; I stop and show you)

### Phase 0: done (above)

### Phase 1: India, history only
- Download the 14 Suomi NPP India files (your yes first). Keep them **outside** the project folder.
- Build the compact table and the history baseline. Test on 2023 to 2025.
- First map in the workbench, labelled "history only".
- **Gate:** the baseline and its score card are right and clear.

### Phase 2: India, add weather and land
- Add section 4 data (your yes for each download, and for installing LightGBM).
- Train, calibrate, compare with the baseline and the Fire Weather Index.
- **Gate:** it beats the baseline on the test years.

### Phase 3: India in the app
- New "Forecast" section: map, date picker, replay of the test years ("we said / it happened"), zoom, score card, live layer. English, Hindi, Vietnamese. Phone and desktop. Tests.
- **Gate:** you use it and approve.

### Phase 4: Vietnam and the Mekong
- Same pipeline. First test: train on India, test on the Mekong.

### Phase 5: Indonesia and Maritime Southeast Asia
- Peat fires and El Niño. Expect extra features, maybe a separate model.

### Phase 6: More regions and one world model
- Amazon, Africa, Australia, North America, Siberia. Then one world model, tested by leaving one region out each time. Daily live update.

### Phase 7: Honesty tools
- A public live scoreboard: after each 5-day window ends, compare what we said with what happened.
- A short model card: data, tests, limits.

## 7. Code layout

- Pure calculation code (grid, features, scoring) in a new Python package, with tests.
- A command-line app to download, build tables, train and test.
- Results as small files under `apps/workbench/public/forecast/<region>/`. The website reads them, like the Sensor lab.

## 8. What I need from you

| When | What |
|---|---|
| Before each download | A yes. I say the files and size first. |
| Before installing a package | A yes |
| Free accounts (for example weather data) | You create it and keep the password. I never type passwords or keys. |
| Each gate | Look at the result and say go |

## 9. Risks

| Risk | What we do |
|---|---|
| Looks good but is not | Test only on years and places the model never saw |
| Chances too high or low | Calibrate on separate years, show the table |
| Satellites change (Suomi NPP ended 2026-11-02, Terra ended 2026-12-01) | Constant-satellite label now. Effort feature and era check for live use. |
| Weather leak | Only weather before the forecast start |
| Data too big | Sparse tables, outside git, region by region |
| Read as a warning | Clear wording on every screen |
