# GeoHarmonix: what to fix and improve

Written 2026-12-04. Done so far: section 3 (walkthrough) and item 4.6 (live chart). The chart was checked with made-up data, not real NASA data.

**How each item was checked**
- **Seen:** reproduced in the running web app (dev server, port 5900).
- **Ran:** reproduced with a small command.
- **Read:** found by reading the code. Confirm it with a test while fixing.

**Size** is a rough guess: **S** = under 1 hour, **M** = about half a day, **L** = several days.

## Order of work

| Step | What | Why first |
|---|---|---|
| 0 | Set up the machine | Without it, live data and tests cannot run |
| 1 | Trust and safety bugs | Wrong or unapproved briefings can get out |
| 2 | Build, tests, deploy | Nothing can be released until these pass |
| 3 | Walkthrough | It is the first thing a visitor sees |
| 4 | Live data and graph | Makes the "live" part real and readable |
| 5 | Later | Bigger features |

---

## 0. Set up the machine

- [ ] Get a free NASA FIRMS map key: https://firms.modaps.eosdis.nasa.gov/api/map_key/
- [ ] Copy `.env.example` to `.env` and put the key in `FIRMS_MAP_KEY=`. Never commit `.env`.
- [ ] Install bun (`npm install -g bun`).
- [ ] Install Python packages: `uv sync --all-packages --group dev`
- [ ] Start the AI service for local use:

```powershell
$env:AI_SERVICE_AUTH='disabled'; uv run python -m ai_service.serve
```

Today there is no `.env` and the AI service is not running, so the live feed is empty and the briefing panel cannot connect.

---

## 1. Trust and safety

- [ ] **1.1 Approval can release a different briefing** (S, Read). `apps/ai-service/src/ai_service/api.py`, `review.py`.
  Fix: `/stream` refuses a run ID that already exists.
  Done when: a second question on the same ID returns an error, and a test proves it.
- [ ] **1.2 India and Maritime get Mekong answers** (S to block, L to support; Read). `harness.py`, `_extract_entity`.
  Fix: reject unsupported regions and hide the run buttons for them. Tactical dispatch also uses fixed Vietnam coordinates for every region.
  Done when: an India request never returns Mekong numbers.
- [ ] **1.3 Missing years get made-up values** (M, Read). `tools.py`.
  Fix: return "no data for this year" and delete the fallback numbers.
  Done when: 2026 attribution and 2030 lookup return an error.
- [ ] **1.4 Number checker lets wrong numbers through** (M, Ran the pattern). `schemas.py`, `verify_draft_text`.
  Fix: check numbers with units attached (`98765MW`) and compare the sign (`9.5` is not `-9.5`).
  Done when: both examples fail the check in a test.
- [ ] **1.5 Decisions can be doubled or shown as done after a failure** (M, Read). `api.py` resume, `review.py`, `service-provider.tsx`.
  Fix: check and record under one lock, show "failed" before "published", and show `run_failed` in the web app.
- [ ] **1.6 Saved answers are reused for different questions** (S, Read). `harness.py`, `VerifiedPatternCache`.
  Fix: delete this cache.
- [ ] **1.7 Dispatch reports a 95 minute window, the code uses 60** (S, Read). `tools.py`.
  Fix: use `FIRE_EPISODE_WINDOW_MINUTES`.

---

## 2. Build, tests, deploy

- [ ] **2.1 API Docker image cannot build** (S, Ran the package lookup). `apps/ai-service/Dockerfile` line 17 must say `geoharmonix-ai-service`.
- [ ] **2.2 API image has no data** (S, Read). Copy `data/processed` and `data/raw` into the image. Make a missing file an error.
- [ ] **2.3 Web lock file is out of date** (S, Read). Remove the Windows-only build packages from `apps/workbench/package.json` if nothing needs them, run `bun install`, delete `package-lock.json`.
- [ ] **2.4 Empty values in `.env` reject every login** (S, Ran). `api.py`: read an empty issuer or audience as "not set".
- [ ] **2.5 130 data checksums fail** (S, Ran). Run `apps/benchmark-cli/src/benchmark_cli/pin_raw_data.py` again and commit `data/raw/SHA256SUMS`.
- [ ] **2.6 Web lint fails** (M, Ran): 12 errors and 82 warnings. The lint command allows zero warnings, so both must be cleared.
- [ ] **2.7 Deploy copies the config to the wrong folder** (S, Read; not run). `.github/workflows/cd.yml`: add `strip_components: 1`.
- [ ] **2.8 Web container gets no NASA key** (S, Read). `deploy/docker-compose.yml`: pass `FIRMS_MAP_KEY` to `workbench`.
- [ ] **2.9 A slow model reply crashes the run** (S, Ran). `models.py`, `_post_json`: also catch `OSError` and `http.client.HTTPException`.
- [ ] **2.10 A question from the AI can never be answered** (S, Read). Remove the question tool from the web service until there is a screen for it.
- [ ] **2.11 A question containing `UC-9.9` crashes the run** (S, Read).

---

## 3. Walkthrough

File: `apps/workbench/src/components/workbench/tour.tsx`.

- [x] **3.1 Highlight is a tiny dot on first load** (S, Seen). Opening `/workbench/mekong?tour=1` at 1024×768, the highlight at step 1 is 12×12 pixels in the corner while the map is 990×520. It stays that way after a resize. Going to step 2 and back fixes it.
  Cause (confirmed): the page held a hidden, zero-size copy of the panel ahead of the real one, and the tour took the first match.
  Fix: look the panel up again on every update, and wait until it has a real size. Show "Loading…" on the card while waiting.
  Done when: a hard reload with `?tour=1` highlights the map, also with the browser's network set to "Slow 4G".
- [x] **3.2 Broken on phones** (M, Seen at 375×812). Steps 2 to 5 point at panels inside hidden tabs (size 0). The page is pushed sideways and the card is wider than the screen.
  Fix: each step switches to its tab first, and the card fits inside the screen.
- [x] **3.3 Step 6 highlights a closed side panel** (S, Seen). Only a 36 pixel strip is outlined.
  Fix: open the briefing panel on step 6.
- [x] **3.4 "8 / 8 numbers verified" is fixed text** (S, Read). It shows even with no AI service. File: `i18n/messages/en.json` (and `hi.json`).
  Fix: show a real result, or remove the figure.
- [x] **3.5 Escape does not close it** (S, Seen). Add Escape, and move keyboard focus to the card when it opens.
- [x] **3.6 Card covers what it explains** (S, Seen on steps 1 and 5). Put the card on the side away from the highlighted panel.

---

## 4. Live data and graph

### What is there now
- Only the "Live NASA satellite feed" panel at the bottom of the page uses live data. It draws dots and totals.
- The "Annual detections" chart and the calendar come from saved result files. They are history, not live.
- The live panel now has a "Detections over time" chart (item 4.6).

### Fix what is wrong
- [ ] **4.1 No key looks like a NASA outage** (S, Seen). Cards say "Could not reach NASA" and "silent", totals say "0 · 0 MW", and a countdown to the next check keeps running.
  Fix: show one "NASA key not set" state. Show `—` instead of `0` when there is no data. Hide the countdown.
- [ ] **4.2 Text says 7 days, the app fetches 3** (S, Read). `en.json` "No detections in the 7-day feed"; `lib/nasa-feed.ts` has `DAYS = 3`.
- [ ] **4.3 Totals are silently cut off** (S, Read). Only the newest 3000 detections per satellite are kept. In a busy season the totals can be too low.
  Fix: show "3000+" when the limit is hit.
- [ ] **4.4 Empty orbit reply is accepted** (S, Ran the check). `app/api/tle/route.ts`: require the lines to start with `1 ` and `2 `.
- [ ] **4.5 Panel stayed on "Contacting NASA…" for several seconds** (Seen once, cause unknown). The server answered in under 10 ms, and the panel asked twice, 14 seconds apart. Check again on a production build before changing code.

### Add the graph
- [x] **4.6 "Detections over time" chart** (M). Put it under the map in the same panel.
  - Bars, one per hour, stacked by satellite, using the same colours as the dots.
  - A switch between "number of detections" and "fire power (MW)".
  - It follows the 6 / 24 / 72 hour buttons, the region, the satellite on/off cards and the time slider.
  - Use `recharts` (already installed) and the list the panel already builds (`globeList`). No new server work.
  - Mark satellite passes where known. An empty hour usually means no satellite passed, not "no fire". Say this under the chart.
  - Bars, not a smooth line: a line would invent values between passes.
- [ ] **4.7 Show how old the data is** (S). "Newest detection 2 h ago · pulled from NASA 4 min ago".
- [ ] **4.8 Split `nasa-feed-panel.tsx`** (M). It is 612 lines and the limit is 450. Move the chart, the controls and the side cards into their own files.

**About delay:** this feed cannot be instant. NASA publishes near-real-time fire data some hours after the satellite passes (usually within about 3 hours). The app checks NASA every 10 minutes. Show this on screen so users do not think the app is stuck.

---

## 5. Later

- [ ] **Fire chance from past years** (L). See [FIRE_PREDICTION_PLAN.md](FIRE_PREDICTION_PLAN.md).
- [ ] **Speed of AI runs.** The service runs one request at a time. In live mode one model call may take up to 300 s, but the whole run is cut off at 120 s. Align the two limits, then allow runs in parallel if more than one person uses it.
- [ ] **India and Maritime support in the AI tools** (L). The web app already shows these regions.
- [ ] **Walkthrough check in CI** (M): open `?tour=1` and assert each highlight has the same size as its panel, on desktop and phone.
- [ ] **Run history after a dropped connection** (M). Today a reconnect does not replay missed events.

---

## Not checked
- The AI service, API tests, web tests and Docker were not run.
- The live feed was not seen with real data, because there is no NASA key.
- The walkthrough was tested on the dev server only, not on a production build or a throttled network.
- Most UI components, the 3D globe, chart scripts, PDF export and documents were not read closely.
