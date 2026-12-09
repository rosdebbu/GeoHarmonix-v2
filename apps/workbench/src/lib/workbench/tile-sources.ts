import { mapProjection } from './map-geo';
import type { GlobePoint } from '@/components/workbench/live-globe';
import type { RegionId } from '@/lib/calendar/types';

export const TILE = 256;
export const GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best';
export const MAX_NASA_ZOOM = 10;

export const BASES = {
  noaa20: { layer: 'VIIRS_NOAA20_CorrectedReflectance_TrueColor', max: 9, ext: 'jpg', dated: true },
  noaa21: { layer: 'VIIRS_NOAA21_CorrectedReflectance_TrueColor', max: 9, ext: 'jpg', dated: true },
  terra: { layer: 'MODIS_Terra_CorrectedReflectance_TrueColor', max: 9, ext: 'jpg', dated: true },
  aqua: { layer: 'MODIS_Aqua_CorrectedReflectance_TrueColor', max: 9, ext: 'jpg', dated: true },
  blue: { layer: 'BlueMarble_ShadedRelief_Bathymetry', max: 8, ext: 'jpeg', dated: false },
} as const;

export const WEB_BASES = {
  street: {
    max: 18,
    credit: '© OpenStreetMap contributors',
  },
  satellite: {
    max: 17,
    credit: 'Imagery © Esri and its data providers',
  },
} as const;

export const COAST = { layer: 'Coastlines_15m', max: 13 } as const;

export type NasaBaseId = keyof typeof BASES;
export type WebBaseId = keyof typeof WEB_BASES;
export type MapBaseId = NasaBaseId | WebBaseId;

export const DEFAULT_NASA_BASES: readonly MapBaseId[] = [
  'noaa20',
  'noaa21',
  'terra',
  'aqua',
  'blue',
];

export const SATELLITE_NAME: Record<string, string> = {
  noaa20: 'NOAA-20',
  noaa21: 'NOAA-21',
  terra: 'Terra',
  aqua: 'Aqua',
};

/** FIRMS reading: newest fires red, then orange, then yellow. Colours are the design tokens. */
export const AGE_TOKENS = [
  { label: '0–24 h', token: '--raw', upTo: 24 },
  { label: '24–48 h', token: '--fire', upTo: 48 },
  { label: '48–72 h', token: '--amber', upTo: Infinity },
] as const;

/** Uber H3 cell edge length in km (resolution 4-8), as lib/workbench/h3.ts. */
export const HEX_EDGE_KM: Record<number, number> = { 4: 22.61, 5: 8.54, 6: 3.23, 7: 1.22, 8: 0.46 };

export type MapOutline = {
  rings: readonly (readonly [number, number])[][];
  color: string;
  lineWidth?: number;
};

export type PlacedTile = {
  key: string;
  src: string;
  x: number;
  y: number;
  s: number;
};

export const rad = (deg: number) => (deg * Math.PI) / 180;

export const worldX = (lon: number, z: number) => ((lon + 180) / 360) * TILE * 2 ** z;

export const worldY = (lat: number, z: number) => {
  const p = rad(Math.max(-85, Math.min(85, lat)));
  return ((1 - Math.log(Math.tan(p) + 1 / Math.cos(p)) / Math.PI) / 2) * TILE * 2 ** z;
};

export const lonAt = (x: number, z: number) => (x / (TILE * 2 ** z)) * 360 - 180;

export const latAt = (y: number, z: number) =>
  (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / (TILE * 2 ** z)))) * 180) / Math.PI;

export function cubeRound(q: number, r: number): [number, number] {
  const x = q;
  const z = r;
  const y = -x - z;
  let rx = Math.round(x);
  let ry = Math.round(y);
  let rz = Math.round(z);
  const [dx, dy, dz] = [Math.abs(rx - x), Math.abs(ry - y), Math.abs(rz - z)];
  if (dx > dy && dx > dz) rx = -ry - rz;
  else if (dy > dz) ry = -rx - rz;
  else rz = -rx - ry;
  return [rx, rz];
}

export function isWebBase(id: MapBaseId): id is WebBaseId {
  return id === 'street' || id === 'satellite';
}

export function maxZoomForBase(id: MapBaseId): number {
  return isWebBase(id) ? WEB_BASES[id].max : MAX_NASA_ZOOM;
}

export function clampZoom(z: number, id: MapBaseId): number {
  return Math.max(2, Math.min(maxZoomForBase(id), z));
}

export function creditForBase(id: MapBaseId): string | null {
  return isWebBase(id) ? WEB_BASES[id].credit : null;
}

/** Pure tile URL builder; OpenStreetMap uses z/x/y while Esri World Imagery uses z/y/x. */
export function tileUrl(id: WebBaseId, z: number, x: number, y: number): string {
  if (id === 'street') {
    return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
  }
  return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
}

export function buildMapTiles({
  base,
  date,
  coast,
  view,
  size,
}: {
  base: MapBaseId;
  date: string;
  coast: boolean;
  view: { lon: number; lat: number; z: number };
  size: { w: number; h: number };
}): PlacedTile[] {
  const layers: PlacedTile[] = [];
  const addGrid = (
    max: number,
    keyPrefix: string,
    srcFor: (zt: number, wx: number, ty: number) => string,
  ) => {
    const zt = Math.max(1, Math.min(max, Math.floor(view.z)));
    const s = 2 ** (view.z - zt);
    const cx = worldX(view.lon, zt);
    const cy = worldY(view.lat, zt);
    const n = 2 ** zt;
    const x0 = Math.floor((cx - size.w / 2 / s) / TILE);
    const x1 = Math.floor((cx + size.w / 2 / s) / TILE);
    const y0 = Math.floor((cy - size.h / 2 / s) / TILE);
    const y1 = Math.floor((cy + size.h / 2 / s) / TILE);
    for (let ty = Math.max(0, y0); ty <= Math.min(n - 1, y1); ty += 1) {
      for (let tx = x0; tx <= x1; tx += 1) {
        const wx = ((tx % n) + n) % n;
        layers.push({
          key: `${keyPrefix}/${zt}/${tx}/${ty}`,
          src: srcFor(zt, wx, ty),
          x: size.w / 2 + (tx * TILE - cx) * s,
          y: size.h / 2 + (ty * TILE - cy) * s,
          s,
        });
      }
    }
  };

  if (isWebBase(base)) {
    addGrid(WEB_BASES[base].max, `w-${base}`, (zt, wx, ty) => tileUrl(base, zt, wx, ty));
    return layers;
  }

  const b = BASES[base];
  const path = `${b.layer}/default/${b.dated ? `${date}/` : ''}GoogleMapsCompatible_Level${b.max}`;
  addGrid(b.max, `b-${base}-${date}`, (zt, wx, ty) => `${GIBS}/${path}/${zt}/${ty}/${wx}.${b.ext}`);

  if (coast) {
    const coastPath = `${COAST.layer}/default/GoogleMapsCompatible_Level${COAST.max}`;
    addGrid(COAST.max, 'coast', (zt, wx, ty) => `${GIBS}/${coastPath}/${zt}/${ty}/${wx}.png`);
  }
  return layers;
}

/** Convert an SVG path in app map units (`M`/`L`/`Z`) into geographic `[lon, lat]` polygon rings. */
export function svgPathToLonLatRings(d: string, region: RegionId = 'india'): [number, number][][] {
  if (!d) return [];
  const { inverse } = mapProjection(region);
  const rings: [number, number][][] = [];
  let current: [number, number][] | null = null;
  const tokens = d.match(/[MLZ]|-?\d+(?:\.\d+)?/g) ?? [];
  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i];
    if (tok === 'M' && i + 2 < tokens.length) {
      current = [inverse(Number(tokens[i + 1]), Number(tokens[i + 2]))];
      rings.push(current);
      i += 3;
    } else if (tok === 'L' && current && i + 2 < tokens.length) {
      current.push(inverse(Number(tokens[i + 1]), Number(tokens[i + 2])));
      i += 3;
    } else if (tok === 'Z') {
      if (current && current.length >= 2) {
        current.push([...current[0]!]);
      }
      current = null;
      i += 1;
    } else if (current && !Number.isNaN(Number(tok)) && i + 1 < tokens.length) {
      current.push(inverse(Number(tok), Number(tokens[i + 1])));
      i += 2;
    } else {
      i += 1;
    }
  }
  return rings.filter((ring) => ring.length >= 3);
}

/** Return the closed `[lon, lat]` square ring for a `gridDeg` cell centred on `(lat, lon)`. */
export function spotSquareRing(lat: number, lon: number, gridDeg = 0.01): [number, number][] {
  const half = gridDeg / 2;
  const west = lon - half;
  const east = lon + half;
  const south = lat - half;
  const north = lat + half;
  return [
    [west, south],
    [east, south],
    [east, north],
    [west, north],
    [west, south],
  ];
}

export type CanvasHit = { x: number; y: number; index: number };

/** A layer of equal hexagons, one per forecast cell, coloured by `palette[level]`. */
export type MapCells = {
  lat: ArrayLike<number>;
  lon: ArrayLike<number>;
  /** Index into `palette` for each cell; CELL_HIDDEN leaves the cell undrawn. */
  level: ArrayLike<number>;
  palette: readonly string[];
  /** Hexagon edge length in km at the equator (H3 level 6 = 3.23). */
  edgeKm: number;
};

export const CELL_HIDDEN = 255;

/** The nearest drawn cell to a point, within `maxDeg` degrees, or -1. */
export function nearestCell(cells: MapCells, lon: number, lat: number, maxDeg: number): number {
  const k = Math.cos(rad(lat));
  let best = -1;
  let bestD = maxDeg * maxDeg;
  for (let i = 0; i < cells.level.length; i += 1) {
    if (cells.level[i] === CELL_HIDDEN) continue;
    const dy = cells.lat[i]! - lat;
    const dx = (cells.lon[i]! - lon) * k;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

function drawCells(
  context: CanvasRenderingContext2D,
  cells: MapCells,
  size: { w: number; h: number },
  view: { lon: number; lat: number; z: number },
) {
  const cx = worldX(view.lon, view.z);
  const cy = worldY(view.lat, view.z);
  const mEquator = 40_075_016.686 / (TILE * 2 ** view.z); // metres per pixel at the equator
  const edgeEquator = (cells.edgeKm * 1000) / mEquator;
  context.globalAlpha = 0.6;
  cells.palette.forEach((color, level) => {
    context.beginPath();
    for (let i = 0; i < cells.level.length; i += 1) {
      if (cells.level[i] !== level) continue;
      const x = size.w / 2 + worldX(cells.lon[i]!, view.z) - cx;
      const y = size.h / 2 + worldY(cells.lat[i]!, view.z) - cy;
      const edge = Math.max(1.1, (edgeEquator / Math.cos(rad(cells.lat[i]!))) * 0.98);
      if (x < -edge || y < -edge || x > size.w + edge || y > size.h + edge) continue;
      for (let k = 0; k < 6; k += 1) {
        const angle = rad(30 + 60 * k);
        context[k === 0 ? 'moveTo' : 'lineTo'](
          x + edge * Math.cos(angle),
          y + edge * Math.sin(angle),
        );
      }
      context.closePath();
    }
    context.fillStyle = color;
    context.fill();
  });
  context.globalAlpha = 1;
}

const readCssToken = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** Draw geographic outlines, optional H3-style hex bins, and detection dots onto a map canvas. */
export function drawMapOverlay({
  context,
  size,
  view,
  points,
  from,
  to,
  hex,
  selected,
  outlines,
  cells,
}: {
  context: CanvasRenderingContext2D;
  size: { w: number; h: number };
  view: { lon: number; lat: number; z: number };
  points: readonly GlobePoint[];
  from: number;
  to: number;
  hex?: { on: boolean; maxRes: number };
  selected: number | null;
  outlines?: readonly MapOutline[];
  cells?: MapCells;
}): CanvasHit[] {
  const colors = AGE_TOKENS.map((age) => readCssToken(age.token));
  const outlineColor = readCssToken('--bg');
  const cx = worldX(view.lon, view.z);
  const cy = worldY(view.lat, view.z);

  if (cells) drawCells(context, cells, size, view);

  if (outlines && outlines.length > 0) {
    for (const item of outlines) {
      context.beginPath();
      for (const ring of item.rings) {
        ring.forEach(([lon, lat], idx) => {
          const x = size.w / 2 + worldX(lon, view.z) - cx;
          const y = size.h / 2 + worldY(lat, view.z) - cy;
          if (idx === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        });
      }
      context.strokeStyle = item.color;
      context.lineWidth = item.lineWidth ?? 1.5;
      context.stroke();
    }
  }

  const radius = Math.max(1.6, Math.min(8, 1.2 + (view.z - 2) * 0.8));
  const hits: CanvasHit[] = [];

  if (hex?.on) {
    const mpp = (40_075_016.686 * Math.cos(rad(view.lat))) / (TILE * 2 ** view.z);
    const res = view.z < 6 ? 4 : view.z < 8 ? 5 : view.z < 10 ? 6 : view.z < 12 ? 7 : 8;
    const edge = ((HEX_EDGE_KM[Math.min(res, hex.maxRes)] ?? 1.22) * 1000) / mpp;
    const root3 = Math.sqrt(3);
    const bins = new Map<string, number>();
    points.forEach((p) => {
      if (p.ring || p.ms < from || p.ms > to) return;
      const wx = worldX(p.lon, view.z);
      const wy = worldY(p.lat, view.z);
      const q = ((root3 / 3) * wx - wy / 3) / edge;
      const r = ((2 / 3) * wy) / edge;
      const [a, b] = cubeRound(q, r);
      bins.set(`${a},${b}`, (bins.get(`${a},${b}`) ?? 0) + 1);
    });
    const most = Math.max(1, ...bins.values());
    const fillHex = readCssToken('--amber');
    for (const [key, count] of bins) {
      const [a, b] = key.split(',').map(Number) as [number, number];
      const x = size.w / 2 + edge * root3 * (a + b / 2) - cx;
      const y = size.h / 2 + edge * 1.5 * b - cy;
      if (x < -edge * 2 || y < -edge * 2 || x > size.w + edge * 2 || y > size.h + edge * 2)
        continue;
      context.beginPath();
      for (let k = 0; k < 6; k += 1) {
        const angle = rad(30 + 60 * k);
        context[k === 0 ? 'moveTo' : 'lineTo'](
          x + edge * Math.cos(angle),
          y + edge * Math.sin(angle),
        );
      }
      context.closePath();
      context.globalAlpha = 0.18 + 0.62 * (count / most);
      context.fillStyle = fillHex;
      context.fill();
      context.globalAlpha = 0.9;
      context.lineWidth = 0.8;
      context.strokeStyle = outlineColor;
      context.stroke();
      context.globalAlpha = 1;
    }
  }

  points.forEach((p, index) => {
    if (p.ms < from || p.ms > to) return;
    const x = size.w / 2 + worldX(p.lon, view.z) - cx;
    const y = size.h / 2 + worldY(p.lat, view.z) - cy;
    if (x < -10 || y < -10 || x > size.w + 10 || y > size.h + 10) return;
    if (hex?.on && !p.ring) {
      hits.push({ x, y, index });
      return;
    }
    const hours = (to - p.ms) / 3_600_000;
    context.beginPath();
    context.arc(x, y, p.ring ? radius + 1 : radius, 0, Math.PI * 2);
    if (p.ring) {
      context.lineWidth = 1.4;
      context.strokeStyle = p.color ?? readCssToken('--grey');
      context.globalAlpha = 0.9;
      context.stroke();
      context.globalAlpha = 1;
    } else {
      context.fillStyle = p.color ?? colors[AGE_TOKENS.findIndex((age) => hours <= age.upTo)]!;
      context.globalAlpha = 0.9;
      context.fill();
      context.globalAlpha = 1;
      context.lineWidth = 0.8;
      context.strokeStyle = outlineColor;
      context.stroke();
    }
    if (index === selected) {
      context.beginPath();
      context.arc(x, y, radius + 6, 0, Math.PI * 2);
      context.lineWidth = 2;
      context.strokeStyle = readCssToken('--text');
      context.stroke();
    }
    hits.push({ x, y, index });
  });

  return hits;
}
