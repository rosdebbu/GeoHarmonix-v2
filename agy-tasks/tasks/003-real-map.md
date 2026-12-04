# Task 003: a real street and satellite map in Fire spots

Status: **waiting for the user's OK.** Do not run before that.

Read `agy-tasks/RULES.md` first. Read and edit files only. No new packages, no downloads.

## Goal

Today the Fire spots map is a flat district shape with dots. A visitor cannot tell where a spot is.
Make it a real map, like Google Maps: pan, zoom down to fields and villages, street view and satellite view, town and road names.

## Reuse what exists

`apps/workbench/src/components/workbench/nasa-map.tsx` (`NasaMap`) already does pan, zoom, dots, click, hover, a ring on the selected dot and fly-to (`target`). Use it. Do not write a second map and do not add a map library.

## Changes

### 1. Two new map layers

New file `apps/workbench/src/lib/workbench/tile-sources.ts`, with a small test:

| Id | Tile address | Order | Max zoom | Credit shown on the map |
|---|---|---|---|---|
| `street` | `https://tile.openstreetmap.org/{z}/{x}/{y}.png` | z, x, y | 18 | © OpenStreetMap contributors |
| `satellite` | `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}` | z, **y, x** | 17 | Imagery © Esri and its data providers |

- A pure function `tileUrl(id, z, x, y)`. The test checks the order for both.

In `NasaMap`:
- A new optional prop chooses which layers are offered. **Default: exactly the layers offered today.** The Live section and the map pane must look and behave as before.
- Maximum zoom depends on the chosen layer (the current limit of 10 stays for NASA layers). There are three places that clamp zoom, and the fly-to code clamps too.
- For `street` and `satellite`: no coastline overlay, no Worldview link, no cloud-gap hint, no image date. The bottom line shows the credit above.

`NasaMap` is already too long (see `DESIGN.md`), so put new logic in the new file, not in it.

### 2. Draw outlines

- New optional prop on `NasaMap`: `outlines`, a list of rings of `[lon, lat]` with a colour, drawn on the canvas under the dots.
- District outline: the district `d` path is in the app's own map units. Turn it back into longitude and latitude with `mapProjection('india').inverse` from `lib/workbench/map-geo.ts`. Write this as a pure function with a test.
- For the selected spot, also draw its real square: 0.01 degrees, centred on `spot.lat`, `spot.lon`. This shows that a spot is an area of about 1 km, not an exact point.

### 3. Fire spots map

In `components/workbench/fire-spots/fire-spots-map.tsx`, replace the SVG with `NasaMap`:
- Layers: `street` (first choice) and `satellite`.
- Spots are dots with the same colour rule as today. The canvas needs real colour values, so read the design tokens with `getComputedStyle`, and redraw when the theme changes.
- Pass `from={-Infinity}`, `to={Infinity}`, `ageLegend={false}`.
- `GlobePoint` needs `lat`, `lon`, `ms`, `sensor`, `color`. Keep `ms` sorted.
- Live fires (when switched on) are empty rings, using their own `lat` and `lon`. Pass those instead of map units.
- Hover shows: coordinates, years seen, and the percentage only when it is reliable. Click selects the spot.
- Fly to the district (or state) when it changes. Fly to a spot (zoom 14) when it is picked from the card list or the map.
- Keep the title, the two on/off boxes, the colour legend and the district boundary credit.
- Do not trap page scrolling on phones: check that the map height leaves room to scroll past it.

### 4. Open in Google Maps

In `fire-spots-card.tsx`, change the outside map link to
`https://www.google.com/maps/search/?api=1&query=<lat>,<lon>`
and its text to "Open in Google Maps" (English, Hindi, Vietnamese).

## Do not

- Do not use the Google Maps API or any API key.
- Do not change the fire percentages, the data files or other sections.
- Do not load tiles ahead of time or in bulk (OpenStreetMap forbids it).

## Done when (Claude checks)

- Type check, web tests and lint on the changed files pass.
- In the browser: a spot can be zoomed to where roads and fields are visible, in both layers.
- The dot, the 1 km square and the Google Maps link point to the same place.
- Live section and top map look the same as before.
- Works at 390 px and desktop width, in light and dark theme.

## Report

Write `agy-tasks/reports/003-real-map.md`.
