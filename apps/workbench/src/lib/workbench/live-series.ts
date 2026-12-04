// Hourly series for the live feed chart: what each satellite reported, and when one was overhead.
import { nextPass, type Elements } from '../live-orbits';

const HOUR = 3_600_000;
const KEEP = 3000; // mirrors lib/nasa-feed.ts: newest detections kept per satellite and region

export type Metric = 'count' | 'mw';
export type Overhead = { label: string; startMs: number; endMs: number };
export type HourRow = {
  start: number;
  total: number;
  values: Record<string, number>;
  overhead: string[];
};

type Item = { point: { ms: number; sensor: string }; d: { frp: number } };

/** One row per clock hour (UTC) touching [from, to], empty hours kept. Only detections inside the window count. */
export function hourlyRows(
  items: readonly Item[],
  from: number,
  to: number,
  metric: Metric,
  passes: readonly Overhead[],
): HourRow[] {
  const first = Math.floor(from / HOUR) * HOUR;
  const rows: HourRow[] = [];
  for (let start = first; start < to; start += HOUR) {
    const names = passes
      .filter((p) => p.startMs < Math.min(to, start + HOUR) && p.endMs > Math.max(from, start))
      .map((p) => p.label);
    rows.push({ start, total: 0, values: {}, overhead: [...new Set(names)] });
  }
  for (const { point, d } of items) {
    if (point.ms < from || point.ms > to) continue;
    // a detection stamped exactly on `to` belongs to the last row
    const row = rows[Math.min(rows.length - 1, Math.floor((point.ms - first) / HOUR))];
    if (!row) continue;
    const amount = metric === 'count' ? 1 : d.frp;
    row.values[point.sensor] = (row.values[point.sensor] ?? 0) + amount;
    row.total += amount;
  }
  return rows;
}

/** Every time in [from, to] when the satellite's swath covers the point. */
export function overheadWindows(
  el: Elements,
  label: string,
  lon: number,
  lat: number,
  from: number,
  to: number,
  swathKm: number,
): Overhead[] {
  const windows: Overhead[] = [];
  for (let t = from; t < to;) {
    const pass = nextPass(el, lon, lat, t, swathKm, (to - t) / HOUR);
    if (!pass) break;
    const endMs = pass.endMs ?? to;
    windows.push({ label, startMs: pass.startMs ?? t, endMs });
    t = endMs + 60_000;
  }
  return windows;
}

/** If any satellite hit the cap, data older than the returned time is incomplete; 0 when nothing was cut. */
export function cutFrom(
  feeds: readonly { sensors: readonly { recent: readonly { at: string }[] }[] }[],
): number {
  let cut = 0;
  for (const { sensors } of feeds)
    for (const { recent } of sensors)
      if (recent.length >= KEEP) cut = Math.max(cut, Date.parse(recent[recent.length - 1]!.at));
  return cut;
}
