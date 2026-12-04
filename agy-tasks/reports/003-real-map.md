# Task 003: Real Street and Satellite Map in Fire Spots Report

## Files Changed

### Created
- `apps/workbench/src/lib/workbench/tile-sources.ts` — Added `street` (OpenStreetMap `z/x/y`, max zoom 18, `© OpenStreetMap contributors`) and `satellite` (Esri World Imagery `z/y/x`, max zoom 17, `Imagery © Esri and its data providers`) layer specs, pure `tileUrl(id, z, x, y)`, zoom helpers (`maxZoomForBase`, `clampZoom`, `creditForBase`), `buildMapTiles`, `drawMapOverlay`, pure `svgPathToLonLatRings(d, region)` using `mapProjection('india').inverse`, and `spotSquareRing(lat, lon, 0.01)`.
- `apps/workbench/src/lib/workbench/tile-sources.test.ts` — Unit tests for `tileUrl` coordinate order (`z/x/y` vs `z/y/x`), zoom clamps (`18`, `17`, `10`), credits, `svgPathToLonLatRings`, and `spotSquareRing`.
- `agy-tasks/reports/003-real-map.md` — This report.

### Edited
- `apps/workbench/src/components/workbench/nasa-map.tsx` — Added optional `bases` (defaults to the 5 NASA GIBS layers) and `outlines` props; wired layer-dependent zoom clamping across framing, fly-to (`target`), button zoom (`zoomTo`), wheel zoom, and layer switching; hid coastline/Worldview/gap-hint/date UI and rendered layer credits for `street` and `satellite`; added `MutationObserver` on `data-theme` for theme redraws; extracted tile & canvas overlay rendering into `tile-sources.ts` to keep `nasa-map.tsx` below the 450-line limit.
- `apps/workbench/src/components/workbench/fire-spots/fire-spots-map.tsx` — Replaced the static SVG with `NasaMap` (`bases={['street', 'satellite']}`, `defaultBase="street"`, `from={-Infinity}`, `to={Infinity}`, `ageLegend={false}`, mobile-safe `h-80 tablet:h-96` container), theme-aware `getComputedStyle` token colors, sorted `ms` `GlobePoint` arrays for historical dots and live 72 h rings, state/district outlines + selected `0.01°` square outline, hover readout, click selection, and district/spot (`z: 14`) fly-to targets.
- `apps/workbench/src/components/workbench/fire-spots/fire-spots-section.tsx` — Passed raw live `{ lat, lon, sensorId, at, frp }` points instead of projected SVG coordinates and tracked `spotFlySeq` for zoom-14 fly-to when a spot is picked.
- `apps/workbench/src/components/workbench/fire-spots/fire-spots-card.tsx` — Updated external map link to `https://www.google.com/maps/search/?api=1&query=<lat>,<lon>`.
- `apps/workbench/src/i18n/messages/en.json`, `vi.json`, `hi.json` — Added `Map.streetBase` and `Map.satelliteBase`, and updated `Spots.openMap` to "Open in Google Maps" (EN / VI / HI).

## What Was Not Done
- No terminal commands, type checks, tests, linters, package installs, or browser checks were executed (per `agy-tasks/RULES.md`, Claude runs all verification checks).
- No data files, fire probabilities, or other map sections (`MapPane`, `NasaFeedPanel`) were altered beyond preserving `NasaMap` defaults.
