/**
 * Update `public/map-search/{region}.json` with full per-state detection counts
 * across all measured epochs (writing [0, 0] for measured years with no detections)
 * and remove nameless Natural Earth fragments (such as the two null-named Amazon rows).
 *
 * Input:
 *   - apps/workbench/.cache/all-detections.json (from count-all-detections.py)
 *   - apps/workbench/public/map-search/{region}.json (existing projected state polygons)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import nodePath from 'node:path';
import { fileURLToPath } from 'node:url';
import { geoAzimuthalEqualArea } from 'd3-geo';
import { REGION_DEFS } from '../src/lib/workbench/regions';

const ROOT = nodePath.resolve(nodePath.dirname(fileURLToPath(import.meta.url)), '../../..');
const APP = nodePath.resolve(ROOT, 'apps/workbench');
const ALL_DETECTIONS = nodePath.resolve(APP, '.cache/all-detections.json');
const SEARCH_DIR = nodePath.resolve(APP, 'public/map-search');
const WIDTH = 1000;
const HEIGHT = 730;

function buildProjection(region) {
  const [west, south, east, north] = region.bbox;
  const fit = {
    type: 'MultiPoint',
    coordinates: [
      [west, south],
      [east, south],
      [east, north],
      [west, north],
      ...(region.fit ?? []),
    ],
  };
  return geoAzimuthalEqualArea()
    .rotate([-(west + east) / 2, -(south + north) / 2])
    .fitExtent(
      [
        [26, 26],
        [WIDTH - 26, HEIGHT - 26],
      ],
      fit,
    );
}

/** Parse an SVG path `d` consisting of M, L, Z commands into polygon rings. */
function parseRings(d) {
  const rings = [];
  let current = null;
  const tokens = d.match(/[MLZ]|-?\d+(?:\.\d+)?/g) ?? [];
  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i];
    if (tok === 'M') {
      current = [[Number(tokens[i + 1]), Number(tokens[i + 2])]];
      rings.push(current);
      i += 3;
    } else if (tok === 'L' && current) {
      current.push([Number(tokens[i + 1]), Number(tokens[i + 2])]);
      i += 3;
    } else if (tok === 'Z') {
      current = null;
      i += 1;
    } else if (current && !Number.isNaN(Number(tok))) {
      current.push([Number(tok), Number(tokens[i + 1])]);
      i += 2;
    } else {
      i += 1;
    }
  }
  return rings;
}

function pointInRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersects = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

/** Even-odd rule across all subpaths (handles islands + enclaves/holes cleanly). */
function pointInRings(x, y, rings) {
  let inside = false;
  for (const ring of rings) {
    if (ring.length >= 3 && pointInRing(x, y, ring)) {
      inside = !inside;
    }
  }
  return inside;
}

const allDetections = JSON.parse(readFileSync(ALL_DETECTIONS, 'utf8'));

for (const [region, config] of Object.entries(REGION_DEFS)) {
  const filePath = nodePath.resolve(SEARCH_DIR, `${region}.json`);
  const rawPlaces = JSON.parse(readFileSync(filePath, 'utf8'));
  const places = rawPlaces.filter((p) => typeof p.name === 'string' && p.name.trim().length > 0);
  const dropped = rawPlaces.length - places.length;

  const projection = buildProjection(config);
  const regionEpochs = allDetections[region] ?? {};
  const years = Object.keys(regionEpochs).sort();

  const states = places
    .filter((p) => p.kind === 'state' && p.d)
    .map((p) => ({
      place: p,
      rings: parseRings(p.d),
    }));

  const countries = places.filter((p) => p.kind === 'country');

  // Initialize every measured year with [0, 0] for every place so 0-fire years are explicit.
  for (const p of places) {
    p.s = {};
    for (const year of years) {
      p.s[year] = [0, 0];
    }
  }

  for (const year of years) {
    const rows = regionEpochs[year] ?? [];
    for (const [lon, lat, flags] of rows) {
      const projected = projection([lon, lat]);
      if (!projected) continue;
      const [px, py] = projected;
      for (const state of states) {
        const [x0, y0, x1, y1] = state.place.b;
        if (px < x0 || px > x1 || py < y0 || py > y1) continue;
        if (!pointInRings(px, py, state.rings)) continue;
        const tally = state.place.s[year];
        tally[0] += 1;
        if (flags === 0) tally[1] += 1;
        break;
      }
    }
  }

  // Sum states into their parent country.
  for (const country of countries) {
    for (const state of states) {
      if (state.place.parent !== country.name) continue;
      for (const year of years) {
        country.s[year][0] += state.place.s[year][0];
        country.s[year][1] += state.place.s[year][1];
      }
    }
  }

  writeFileSync(filePath, JSON.stringify(places));
  const india2021 = region === 'india' ? places.find((p) => p.name === 'India')?.s['2021'] : null;
  const punjab2023 = region === 'india' ? places.find((p) => p.name === 'Punjab')?.s['2023'] : null;
  console.warn(
    `${region}: ${places.length} places (dropped ${dropped} unnamed), ${years.length} years` +
      (india2021
        ? ` · India 2021=${india2021.join('/')}, Punjab 2023=${punjab2023?.join('/')}`
        : ''),
  );
}
