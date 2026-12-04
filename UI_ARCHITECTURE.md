# New page design and architecture

Written 2026-12-04. **Draft for your approval. Nothing here is built yet.** Items marked *(my call)* are my suggestions.

## 1. What we want

A visitor understands each section in a few seconds, without reading everything.

**Rule for every section:** one question, one plain answer in large text, one main picture, details closed until asked.

**Not part of this work:** the top overview (map, numbers, comparison, calendar) and the live satellite feed stay as they are.

**It has failed if** a visitor must read a chart legend to learn the main point, or a screen says more than the data can prove.

## 2. Page order

| # | Section | Question it answers | Change |
|---|---|---|---|
| 1 | Overview | What is happening in this region? | None |
| 2 | Places | Where are the fires, state by state? | Redesigned "Regional Fire Intelligence" |
| 3 | Sensor lab | Can we trust the two satellites? | Simplified |
| 4 | Fire spots | Where can a fire happen again? | New |
| 5 | Live | What is burning now? | None |

A small **section menu** stays at the top while you scroll *(my call)*. On a phone it scrolls sideways. The bottom tabs stay as they are.

## 3. Places

### Problem today
- Three dropdowns, three number cards, three charts. You must read all of them.
- **The numbers are not real totals.** They come from the small set of points drawn on the map. Example: India, 5–9 November 2021 has 78,547 satellite rows, and the map keeps 2,291. The share kept changes from year to year, so rankings and yearly trends can mislead. The screen says "sample" in small text only.
- "Years with detections: 23 of 23" is wrong in meaning. Years with no detections are left out of the count.
- The Amazon region crashes this section (two states have no name).
- The monthly chart is for the whole region, not the chosen state, and only one month of it is measured.

### New design

```text
[ Search a country or state ]
India › Punjab
Punjab had the most counted fires of any Indian state in 5–9 November 2023.

┌ state map, darker = more fires ──┐ ┌ ranked list ─────┐
│            tap a state           │ │ 1 Punjab         │
│                                  │ │ 2 Madhya Pradesh │
└──────────────────────────────────┘ └──────────────────┘
Year:  ▢▢▢▣▣▢▣▣▣■▣■   (each square shaded by how busy that year was)
```

(The sentence above is an example of the wording, not a checked result.)

- **Search** replaces the country and state dropdowns.
- **Map** replaces the "Top 10 states" chart. The state shapes are already in the project.
- **Year squares** replace the year dropdown and the yearly line chart.
- **The headline** is built from the data. It always names the five days.
- **Monthly chart:** removed. The calendar above already shows the seasons.
- **No choice yet:** show the whole region and its top states.
- **Phone:** map first, then list. Year squares wrap onto several rows so each is easy to tap.
- **Keyboard and screen readers:** the list does everything the map does. A closed table holds the yearly numbers.

### Data needed first
Count **every** detection per state, not only the drawn points, and write 0 for a measured year with no fire. This needs:
- the project tools (`bun`, `uv sync`), and
- a state boundary file from Natural Earth (public domain), which is not in this copy of the project. I will ask before downloading it.

## 4. Sensor lab

### Problem today
Six number tiles, three charts and a paragraph. Terms like SZA, SAA, KS and RMSE mean nothing to most visitors.

### New design

```text
Year [2018]
The newer sensor saw about 6 times more fire detections than the older one.

┌ older  ██ 2,115 ──────────┐ ┌ both sensors, every year ┐
│ newer  ████████████ 12,627│ │      two lines           │
└───────────────────────────┘ └──────────────────────────┘

Does our correction work?
  ✓ Sensors agree a little more          R² 0.784 → 0.805
  ✓ Their readings are spread alike      KS 0.115 → 0.035
  – Fire power in later years: no reliable gain
  (the first two are measured on the same data used to fit the correction)

▸ Technical detail (closed)
```

(Numbers are from your Mekong 2018 screenshot.)

- The sentence and the ✓ / – marks are decided by the data. A result that gets worse must show as worse.
- The other tiles, the held-out chart and the scientific note move into **Technical detail**.
- Wording: "detections", not "fires". Two satellites can see one fire many times.
- No new data is needed.

## 5. Fire spots (new)

Full idea, test results and limits: `FIRE_PREDICTION_PLAN.md`.

```text
[ Punjab ▾ ]  [ November ▾ ]
┌ map of spots that burned before ┐ ┌ 29.975 N, 75.595 E          ┐
│  •  ●   •     (each ~1 km)      │ │ about 30%                   │
│     ◉  •                        │ │ chance a fire is seen here  │
└─────────────────────────────────┘ │ Burned in 12 of 14 years    │
                                    │ Dates: 2024 8 Nov, …        │
                                    │ A fire can happen, or not.  │
                                    └─────────────────────────────┘
```

- The test behind "about 30%" used 5–9 November. A month view needs its own test and more data.
- First version: Punjab and Haryana.
- Other region or state: say "not available here yet", with a button to switch.
- Where the chance cannot be trusted: show past spots **without** a percentage.
- Until this is built, the section is **not** shown. No empty "coming soon" box *(my call)*.

## 6. How the sections work together

- **Region** (header): already shared by the whole page. No change.
- **Place:** chosen in Places, and used by Fire spots. Kept once, in the page shell.
- **Year:** already shared by the top of the page and Sensor lab. Places will keep using it.
- **Live:** keeps its own controls for now.

## 7. Code layout

```text
apps/workbench/src/
  components/workbench/
    workbench-shell.tsx     page order, shared place
    section-nav.tsx         new
    places/                 search, headline, state map, ranking, year squares
    sensor-lab/             headline, comparison, scorecard, technical detail
    fire-spots/             spot map, spot card
  lib/workbench/            counting and sentence rules, each with a small test
```

- Each file stays under 300 lines (`DESIGN.md`).
- Use the existing colours, icons and controls. Add the new section menu to `DESIGN.md`.
- All text in English, Hindi and Vietnamese.
- Keep the walkthrough working (its `data-tour` marks).

**Where data comes from**

```text
NASA files ─► build scripts (run once) ─► small files per region ─► web page
NASA live  ─► web server (holds the key) ─► Live section
```

## 8. Ways to do it

| | A. One page, better sections | B. A separate page for each section | C. One map that drives everything |
|---|---|---|---|
| Visitor | Scrolls, or jumps with the menu | Short pages, links to share | Pick a place once, all panels follow |
| Your page order | Kept | Becomes a menu order | Lost |
| Work | Small to medium | Medium | Large rewrite |

**My pick: A.** It gives your order and a clearer page with the least risk. B stays possible later.

## 9. Build order

Each step can be used on its own.

| Step | What | Done when |
|---|---|---|
| 1 | Sensor lab, simplified | The main point is readable without opening anything |
| 2 | Page order and section menu | The menu jumps to each section on phone and desktop |
| 3 | Real state counts and crash fix | Every region opens, and totals match the NASA files |
| 4 | Places, redesigned | Search, map, list and year squares work with keyboard and phone |
| 5 | Fire spots | The download and test (steps 1–2 of the prediction plan) pass, then the screen is built |

Sensor lab is first because it needs no new data or tools.

**Also open, outside this design:** the trust and safety bugs and the build and deploy items in `IMPROVEMENT_PLAN.md` (sections 1 and 2). Fix them before other people use the app.

**How each step is checked:** tests, type check, no new lint warnings, and a look at phone (390 px), tablet and desktop widths in all three languages.

## 10. Questions for you

1. Is this page design right? Say what to change.
2. Fire spots: is a square about 1 km wide exact enough, and is "pick a month" right?
