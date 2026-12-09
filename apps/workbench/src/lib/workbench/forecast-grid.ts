import type { RegionId } from '@/lib/calendar/types';
import { CELL_HIDDEN } from './tile-sources';

/** Regions with a built hexagon forecast under public/forecast/<region>/. */
export const FORECAST_REGIONS: readonly RegionId[] = ['india', 'mekong', 'maritime'];

export type ForecastBand = { lo: number; hi: number; n: number; said: number; burned: number };
export type ForecastYearCard = {
  year: number;
  skill: number;
  pr_auc: number;
  random: number;
  bands: ForecastBand[];
};
export type ForecastMeta = {
  region: string;
  cells: number;
  windows: number;
  /** Stored chances are whole numbers of 1/scale (scale 200 = steps of 0.5%). */
  scale: number;
  years: [number, number];
  replayYear: number;
  edgeKm: number;
  scoreCard: ForecastYearCard[];
};
export type ForecastCells = { lat: Float32Array; lon: Float32Array };
/** One 5-day window: the outlook, what we would have said for the replay year, what burned. */
export type ForecastWindow = { outlook: Uint8Array; said: Uint8Array; actual: Uint8Array };

/** Chance bands, low to high. A hexagon under the first band is not drawn. */
export const FORECAST_BANDS = [1, 5, 10, 20, 35, 50] as const;

/** One warm hue, light to dark, one colour per band (the last also marks "it burned"). */
export const FORECAST_PALETTE = [
  '#fde68a',
  '#fcd34d',
  '#f59e0b',
  '#ea580c',
  '#dc2626',
  '#991b1b',
] as const;

/** 5-day window 0..72 for a date, matching the Python table (day 366 joins the last window). */
export function windowOfDate(date: Date): number {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const doy = Math.round(
    (Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - start) / 86_400_000,
  );
  return Math.min(Math.floor((doy - 1) / 5), 72);
}

/** Palette index for a chance in percent, or CELL_HIDDEN when it is under the first band. */
export function bandOf(pct: number): number {
  if (pct < FORECAST_BANDS[0]) return CELL_HIDDEN;
  let level = 0;
  for (let i = 1; i < FORECAST_BANDS.length; i += 1) if (pct >= FORECAST_BANDS[i]!) level = i;
  return level;
}

async function gunzip(url: string): Promise<ArrayBuffer | null> {
  const res = await fetch(url);
  if (!res.ok || !res.body) return null;
  return new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

const base = (region: RegionId) => `/forecast/${region}`;

export async function loadForecastMeta(region: RegionId): Promise<ForecastMeta | null> {
  const res = await fetch(`${base(region)}/meta.json`);
  return res.ok ? ((await res.json()) as ForecastMeta) : null;
}

export async function loadForecastCells(region: RegionId): Promise<ForecastCells | null> {
  const buf = await gunzip(`${base(region)}/cells.bin.gz`);
  if (!buf) return null;
  const packed = new Int32Array(buf);
  const n = packed.length / 2;
  const lat = new Float32Array(n);
  const lon = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    lat[i] = packed[i]! / 1e4;
    lon[i] = packed[n + i]! / 1e4;
  }
  return { lat, lon };
}

export async function loadForecastWindow(
  region: RegionId,
  windowIndex: number,
  cells: number,
): Promise<ForecastWindow | null> {
  const buf = await gunzip(`${base(region)}/w${String(windowIndex).padStart(2, '0')}.bin.gz`);
  if (!buf || buf.byteLength !== cells * 3) return null;
  const all = new Uint8Array(buf);
  return {
    outlook: all.subarray(0, cells),
    said: all.subarray(cells, cells * 2),
    actual: all.subarray(cells * 2),
  };
}
