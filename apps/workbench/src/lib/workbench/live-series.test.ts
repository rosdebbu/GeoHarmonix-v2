import { describe, expect, test } from 'bun:test';
import { BUILTIN_TLES, parseTle } from '../live-orbits';
import { cutFrom, hourlyRows, overheadWindows } from './live-series';

const at = (iso: string) => Date.parse(iso);
const item = (iso: string, sensor: string, frp: number) => ({
  point: { ms: at(iso), sensor },
  d: { frp },
});

describe('hourlyRows', () => {
  const from = at('2026-11-15T10:30:00Z');
  const to = at('2026-11-15T13:30:00Z');
  const items = [
    item('2026-11-15T10:10:00Z', 'noaa21', 100), // same clock hour as `from`, but before the window
    item('2026-11-15T10:40:00Z', 'noaa21', 2),
    item('2026-11-15T10:50:00Z', 'modis', 3),
    item('2026-11-15T13:30:00Z', 'noaa21', 5), // exactly at the end
    item('2026-11-15T14:00:00Z', 'noaa21', 100),
  ];
  const passes = [
    { label: 'NOAA-21', startMs: at('2026-11-15T11:55:00Z'), endMs: at('2026-11-15T12:05:00Z') },
  ];

  test('keeps empty hours and counts only what is inside the window', () => {
    const rows = hourlyRows(items, from, to, 'count', passes);
    expect(rows.map((r) => r.total)).toEqual([2, 0, 0, 1]);
    expect(rows[0]!.values).toEqual({ noaa21: 1, modis: 1 });
    expect(rows.map((r) => r.overhead)).toEqual([[], ['NOAA-21'], ['NOAA-21'], []]);
  });

  test('sums fire power when asked', () => {
    expect(hourlyRows(items, from, to, 'mw', []).map((r) => r.total)).toEqual([5, 0, 0, 5]);
  });
});

describe('overheadWindows', () => {
  test('finds repeated short passes inside the range only', () => {
    const from = at('2026-11-16T00:00:00Z');
    const to = from + 24 * 3_600_000;
    const windows = overheadWindows(
      parseTle(BUILTIN_TLES.noaa21!),
      'NOAA-21',
      105,
      12,
      from,
      to,
      3040,
    );
    expect(windows.length).toBeGreaterThan(1);
    for (const w of windows) {
      expect(w.startMs).toBeGreaterThanOrEqual(from);
      expect(w.endMs).toBeLessThanOrEqual(to);
      expect(w.endMs - w.startMs).toBeLessThan(20 * 60_000);
    }
  });
});

describe('cutFrom', () => {
  const sensor = (n: number) => ({
    recent: Array.from({ length: n }, (_, i) => ({
      at: new Date(at('2026-11-15T00:00:00Z') - i * 60_000).toISOString(),
    })),
  });

  test('is 0 below the cap and the oldest kept time at the cap', () => {
    expect(cutFrom([{ sensors: [sensor(10)] }])).toBe(0);
    expect(cutFrom([{ sensors: [sensor(10), sensor(3000)] }])).toBe(
      at('2026-11-15T00:00:00Z') - 2999 * 60_000,
    );
  });
});
