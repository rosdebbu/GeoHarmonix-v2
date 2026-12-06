# GeoHarmonix: project report

Written 2026-12-06. Plain words on purpose. Where a fact came from the web, the link is at the end.

---

## 1. What this project is

GeoHarmonix takes 26 years of satellite fire records from NASA FIRMS and makes them comparable.

The problem: two kinds of satellite sensors saw fire over the years. The old one (MODIS, flying since 2000) sees large fires. The new one (VIIRS, since 2012) sees small fires too. So "fires went up 1,300%" is partly just "we got better eyes". The project removes that jump, so a year in 2005 can be compared with a year in 2024.

It was built for the 2026 NASA Space Apps Challenge, "Harmonization of MODIS and VIIRS Hot Spots" (the README says so). The 2026 hackathon was on 14 and 15 November 2026, so that deadline has passed.

Size: about 3.3 million real NASA detections, 4 regions (Mekong, Amazon, India with Bangladesh and Myanmar, Maritime Southeast Asia), English, Hindi and Vietnamese. Important: each region has **one 5-day window per year** (India: 5 to 9 November), not whole years. See section 4b.

## 2. What the page has today

| Section | What it shows |
|---|---|
| Overview | Map of fire by year, calendar of 26 years, headline numbers |
| Places | Which states burn most, year by year |
| Sensor lab | **New.** "Of every 10 places the new satellite saw, the old one saw 3", with real footprints on a satellite map |
| Fire spots | **New.** Exact 1 km spots in Punjab, Haryana and Maharashtra, how many years they burned, on a street or satellite map |
| Live | 3D globe with the real satellite orbits, plus live NASA fire dots (works now, key is set) |
| Briefing | AI analysis panel. Needs a second program, which is not running |

## 3. What we did (2026-12-04 to 12-06)

- Checked the whole project for bugs and wrote `IMPROVEMENT_PLAN.md`.
- Built the live graph and fixed the walkthrough.
- Wrote `FIRE_PREDICTION_PLAN.md` (place, then exact 1 km spots, then chance) and `UI_ARCHITECTURE.md` (new page order).
- Set up the way of working: Claude plans and checks, Antigravity writes code. Rules and queue are in `agy-tasks/`.
- Task 003: real street and satellite map in Fire spots.
- Task 004: the "two eyes" Sensor lab. A recount of the raw files matches the page for all 56 region-years.
- Upgraded Next.js to 16.5.0 (security fix).
- Put the NASA key in `.env` (kept out of GitHub). Live fire data now works.
- Uploaded the project to GitHub: `rosdebbu/GeoHarmonix-v2` (public).

## 4. Health check

Passing: type check (197 files), 104 tests, production build.

Not done or not checked:
- The AI service tests, Docker and the full old audit. The code audit was started and stopped early.
- Light theme, Hindi and Vietnamese screens, and phone width for the new sections.

Known problems, most important first:

1. **Fire spot percentages do not agree.** An early backtest gave 11, 20, 25 and 29% for Punjab and Haryana. A later run gave 16, 31, 39 and 45%, and then 15, 26, 33 and 35%. The page shows about 35% for Punjab in November. Until one method is proven, these numbers should not be trusted. This is the main risk.
2. **Two satellites have stopped.** FIRMS says new Suomi NPP data ends on 2 November 2026 (a link on the same page says 1 November), and new Terra data ended on 1 December 2026. The Live panel still lists them and calls Suomi NPP "silent". It should say "retired". NOAA-20, NOAA-21 and Aqua still deliver, and live data works.
3. **Live feed cap.** The page keeps only the newest 3,000 detections per satellite. Two satellites hit it, so counts are "at least".
4. **Places comparison is misleading.** Satellites were added in 2012, 2018 and 2024, so later years look worse than they are.
5. **The Briefing panel says Unavailable.** The AI service is not running.
6. **Machine words on the page**, for example "FIRMS_MAP_KEY not set".
7. **Fire spot dots overlap** when you zoom out.
8. **Lint:** 6 errors and 17 warnings in `nasa-map.tsx` (it was like this before). That file is 441 lines, close to the 450 limit.
9. **README** badges and the Methodology button still point to the old repository.

## 4b. Prediction: what the data supports today (checked 2026-12-06)

- The raw files are one 5-day window per region per year: India 5 to 9 November, Mekong 15 to 19 March, Amazon 20 to 24 August, Maritime 15 to 19 September. They are not full years.
- The fire spot data (Punjab, Haryana, Maharashtra) covers VIIRS 2012 to 2025, 14 years. Only **November** has all 14 years. Every other month has 1 year (2024), so it is marked "insufficient". Maharashtra's fire season is not November, so it has no usable month.
- Each state file keeps 3,500 spots, not every spot.
- On the held-out test years, the score against a plain average guess is **negative**: Punjab November -0.10, Haryana November -0.02 (0 is "no better than the average"). So the model has **not shown that it predicts anything yet**. The 35% shown on the page is only a history rate.
- The folder with the downloaded archive (`data/raw_spots`) is empty on this computer, so I cannot trace where the spot file came from. The download script exists (`fetch_india_spots.py`).
- No weather is used. Only past fire.

## 5. What we can carry on

Small (a few hours each):
- Fix 2, 3, 6, 7 and 9 above.
- Hide the Briefing panel when the service is off, or start the service in local demo mode.
- Globe: a clock, a "next look at my area" button, and a follow-a-satellite view (plan already given).

Medium (a day or two):
- **"Is this normal here?"** in Places: compare a state with its own history using the old sensor only, so the satellite change does not mislead. Rank this year among 25.
- Task 002: check every number on the page and write one fix list. This settles problem 1.
- Finish the code audit and fix the lint errors.

Large (needs your OK first):
- Download all India data (2012 to 2025) so the fire-spot chance can be proven. This is a big download.
- Put the site on a public address (the deploy files exist; they need a server and secrets).
- A short written paper on the MODIS-to-VIIRS bridge.

## 6. NASA things that fit this project

| NASA thing | Why it matters here |
|---|---|
| **Space Apps Challenge** | Yearly 48-hour event. Registration for 2026 opened on 26 August and the event was on 14 and 15 November. Global winners are announced in January 2027. The 2027 date is not announced yet. |
| **FIRMS (what we use)** | Free fire data. Our key allows 5,000 requests per 10 minutes. |
| **Suomi NPP retirement** | New data ends 1 or 2 November 2026 (NASA's pages give both). NASA names NOAA-21 and NOAA-20 as the replacements. |
| **MODIS Terra has ended** | FIRMS says new Terra data ended on 1 December 2026. Aqua still delivers (its end date is not confirmed). The long MODIS record is closing, so continuing it through VIIRS is exactly what this project's calibration is for. Strong story. |
| **Geostationary fire data** | These satellites sit still and look every few minutes, with coarser pixels. FIRMS shows Meteosat (new) in an experimental mode on its website. The data feed our key uses (the area API) lists only MODIS, VIIRS and Landsat (US and Canada) sources, so **we cannot pull geostationary data with it**. Himawari and GOES were not on the pages I read. |
| **Swath outlines product** | NASA now publishes the ground strip each satellite saw. Good for a "what was actually seen" map, and a check on our own orbit drawing. |
| **VIIRS version 2 products** | Released in March 2026. Worth checking against our calibration. |

## 7. Three things you could make

1. **Make it solid and shareable.** Fix the list above, put it online, record a 2-minute demo. Best for a portfolio, a college or the next Space Apps.
2. **"Is this normal here?"** A new, honest answer a normal person can understand. Uses data we already have.
3. **"Three eyes" live watch.** Join the sharp satellites (VIIRS, every 12 hours) with the fast ones (geostationary, every 10 minutes) to answer "is something burning near me right now, and how sure are we?". New and visual. Bigger. Our current NASA feed has no geostationary data, so it needs another source.

My suggestion: do 1, then 2. Try 3 once 1 and 2 are solid.

---

## Sources

- [Suomi NPP VIIRS transition: what FIRMS users need to know (NASA Earthdata)](https://www.earthdata.nasa.gov/news/blog/transitioning-from-s-npp-viirs-omps-what-nasa-firms-users-need-know)
- [New FIRMS data product: satellite swath outlines (NASA Earthdata)](https://www.earthdata.nasa.gov/news/blog/new-firms-data-product-satellite-swath-outlines)
- [FIRMS news page (NASA)](https://firms.modaps.eosdis.nasa.gov/content/notifications/firms/news.html)
- [Space Apps participant FAQ (dates)](https://www.spaceappschallenge.org/resources/participant-faqs/)

Checked on the FIRMS news page and the FIRMS area API page: the Suomi NPP and Terra dates, the Meteosat item and the request limits (5 days per request, 5,000 per 10 minutes). NASA's Earthdata pages refused access, so the exact hour of the Suomi NPP stop, Aqua's end date and how far back the standard archive goes are **not confirmed**.
