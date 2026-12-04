/**
 * Build simplified, projected ADM2 India district boundaries (< 500 KB gzipped)
 * from geoBoundaries ADM2 (CC-BY 4.0) for GeoHarmonix Fire Spots.
 *
 * Usage (from repo root):
 *   bun scripts/build_india_districts.mjs [--input path/to/ind_adm2.geojson]
 *
 * If --input is omitted, reads `apps/workbench/.cache/geoboundaries-ind-adm2.geojson`
 * or fetches the latest geoBoundaries IND ADM2 GeoJSON URL via the public API.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import nodePath from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { geoArea, geoAzimuthalEqualArea, geoPath } from '../apps/workbench/node_modules/d3-geo/src/index.js';
import { REGION_DEFS } from '../apps/workbench/src/lib/workbench/regions.ts';

const ROOT = nodePath.resolve(nodePath.dirname(fileURLToPath(import.meta.url)), '..');
const APP = nodePath.resolve(ROOT, 'apps/workbench');
const CACHE_GEOJSON = nodePath.resolve(APP, '.cache/geoboundaries-ind-adm2.geojson');
const STATES_PATH = nodePath.resolve(APP, 'public/map-search/india.json');
const OUT_PATH = nodePath.resolve(APP, 'public/map-search/india-districts.json');

const WIDTH = 1000;
const HEIGHT = 730;
const MAX_GZIP_BYTES = 500 * 1024;
const GEOBOUNDARIES_META_URL = 'https://www.geoboundaries.org/api/current/gbOpen/IND/ADM2/';

function buildProjection() {
  const [west, south, east, north] = REGION_DEFS.india.bbox;
  return geoAzimuthalEqualArea()
    .rotate([-(west + east) / 2, -(south + north) / 2])
    .fitExtent(
      [
        [26, 26],
        [WIDTH - 26, HEIGHT - 26],
      ],
      {
        type: 'MultiPoint',
        coordinates: [
          [west, south],
          [east, south],
          [east, north],
          [west, north],
        ],
      },
    );
}

function parseSvgRings(d) {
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
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function pointInRings(x, y, rings) {
  let inside = false;
  for (const ring of rings) {
    if (ring.length >= 3 && pointInRing(x, y, ring)) inside = !inside;
  }
  return inside;
}

/** Douglas-Peucker simplification in projected SVG viewBox space. */
function simplifyPoints(pts, tol) {
  if (pts.length <= 4) return pts;
  const sqTol = tol * tol;
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop();
    let maxDist = 0;
    let maxIdx = 0;
    const [ax, ay] = pts[first];
    const [bx, by] = pts[last];
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    for (let i = first + 1; i < last; i += 1) {
      const [px, py] = pts[i];
      let distSq;
      if (lenSq === 0) {
        distSq = (px - ax) ** 2 + (py - ay) ** 2;
      } else {
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
        distSq = (px - (ax + t * dx)) ** 2 + (py - (ay + t * dy)) ** 2;
      }
      if (distSq > maxDist) {
        maxDist = distSq;
        maxIdx = i;
      }
    }
    if (maxDist > sqTol) {
      keep[maxIdx] = 1;
      stack.push([first, maxIdx], [maxIdx, last]);
    }
  }
  return pts.filter((_, i) => keep[i] === 1);
}

function simplifySvgPath(d, tol) {
  const rings = parseSvgRings(d);
  return rings
    .map((ring) => {
      const simplified = simplifyPoints(ring, tol);
      if (simplified.length < 3) return '';
      const cmds = simplified.map(
        ([x, y], idx) => `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`,
      );
      return `${cmds.join('')}Z`;
    })
    .filter(Boolean)
    .join('');
}

async function resolveGeoJson(inputPath) {
  if (inputPath && existsSync(inputPath)) {
    return JSON.parse(readFileSync(inputPath, 'utf8'));
  }
  if (existsSync(CACHE_GEOJSON)) {
    return JSON.parse(readFileSync(CACHE_GEOJSON, 'utf8'));
  }
  const metaRes = await fetch(GEOBOUNDARIES_META_URL);
  if (!metaRes.ok) {
    throw new Error(`geoBoundaries metadata request failed: ${metaRes.status}`);
  }
  const meta = await metaRes.json();
  const downloadUrl = meta.simplifiedGeometryGeoJSON || meta.gjDownloadURL;
  if (!downloadUrl) {
    throw new Error('geoBoundaries metadata missing GeoJSON download URL');
  }
  const gjRes = await fetch(downloadUrl);
  if (!gjRes.ok) {
    throw new Error(`geoBoundaries GeoJSON download failed: ${gjRes.status}`);
  }
  const text = await gjRes.text();
  mkdirSync(nodePath.dirname(CACHE_GEOJSON), { recursive: true });
  writeFileSync(CACHE_GEOJSON, text, 'utf8');
  return JSON.parse(text);
}

function rewindRing(ring, inner) {
  if (!Array.isArray(ring) || ring.length < 3) return ring;
  const area = geoArea({ type: 'Polygon', coordinates: [ring] });
  const isClockwiseInD3 = area > 2 * Math.PI;
  if ((!inner && isClockwiseInD3) || (inner && !isClockwiseInD3)) {
    return [...ring].reverse();
  }
  return ring;
}

function rewindFeature(feat) {
  const geom = feat.geometry;
  if (!geom) return feat;
  if (geom.type === 'Polygon') {
    return {
      ...feat,
      geometry: {
        ...geom,
        coordinates: geom.coordinates.map((ring, idx) => rewindRing(ring, idx > 0)),
      },
    };
  }
  if (geom.type === 'MultiPolygon') {
    return {
      ...feat,
      geometry: {
        ...geom,
        coordinates: geom.coordinates.map((poly) =>
          poly.map((ring, idx) => rewindRing(ring, idx > 0)),
        ),
      },
    };
  }
  return feat;
}

export function buildDistrictsPayload(geojson, statesJson, tolerance = 0.35) {
  const projection = buildProjection();
  const projectPath = geoPath(projection).digits(1);
  const states = statesJson
    .filter((p) => p.kind === 'state' && p.parent === 'India' && p.d)
    .map((p) => ({
      id: p.id,
      name: p.name,
      box: p.b,
      rings: parseSvgRings(p.d),
    }));

  const districts = [];
  for (const rawFeat of geojson.features ?? []) {
    const feat = rewindFeature(rawFeat);
    const props = feat.properties ?? {};
    const name = String(props.shapeName || props.NAME_2 || props.name || '').trim();
    if (!name) continue;
    const rawId = String(props.shapeID || props.GID_2 || props.id || `${name}-${districts.length}`);
    const rawD = projectPath(feat);
    if (!rawD) continue;
    const d = simplifySvgPath(rawD, tolerance);
    if (!d) continue;
    const [[x0, y0], [x1, y1]] = projectPath.bounds(feat);
    if (![x0, y0, x1, y1].every(Number.isFinite)) continue;
    const [cx, cy] = projectPath.centroid(feat);
    const box = [x0, y0, x1, y1].map((v) => Math.round(v * 10) / 10);
    const centroid = [Math.round(cx * 10) / 10, Math.round(cy * 10) / 10];

    let parentState = null;
    for (const st of states) {
      if (
        centroid[0] >= st.box[0] &&
        centroid[0] <= st.box[2] &&
        centroid[1] >= st.box[1] &&
        centroid[1] <= st.box[3] &&
        pointInRings(centroid[0], centroid[1], st.rings)
      ) {
        parentState = st;
        break;
      }
    }

    districts.push({
      id: `dist-${rawId}`,
      name,
      parent: parentState?.name ?? '',
      stateId: parentState?.id ?? '',
      d,
      b: box,
      c: centroid,
    });
  }

  districts.sort((a, b) => a.parent.localeCompare(b.parent) || a.name.localeCompare(b.name));
  return {
    source: 'geoBoundaries ADM2',
    license: 'CC-BY 4.0',
    attribution: 'District boundaries: geoBoundaries (Runfola et al., 2020, CC-BY 4.0)',
    districts,
  };
}

if (import.meta.main) {
  const argIdx = process.argv.indexOf('--input');
  const inputPath = argIdx >= 0 ? process.argv[argIdx + 1] : null;
  const geojson = await resolveGeoJson(inputPath);
  const statesJson = JSON.parse(readFileSync(STATES_PATH, 'utf8'));

  let tolerance = 0.35;
  let payload = buildDistrictsPayload(geojson, statesJson, tolerance);
  let serialized = JSON.stringify(payload);
  let gzBytes = gzipSync(serialized).byteLength;

  while (gzBytes > MAX_GZIP_BYTES && tolerance < 1.6) {
    tolerance += 0.2;
    payload = buildDistrictsPayload(geojson, statesJson, tolerance);
    serialized = JSON.stringify(payload);
    gzBytes = gzipSync(serialized).byteLength;
  }

  if (gzBytes > MAX_GZIP_BYTES) {
    throw new Error(`india-districts.json exceeds 500 KB gzip budget (${gzBytes} bytes)`);
  }

  mkdirSync(nodePath.dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, serialized, 'utf8');
  console.log(
    `wrote ${OUT_PATH} (${payload.districts.length} districts, ${(gzBytes / 1024).toFixed(1)} KB gzip, tol=${tolerance.toFixed(2)})`,
  );
}
