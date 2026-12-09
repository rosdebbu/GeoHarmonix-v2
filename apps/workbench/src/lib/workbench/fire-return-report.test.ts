import { describe, expect, test } from 'bun:test';
import { buildPlaceForecast, forecastShadeLevel } from './fire-return-report';
import type { MapPlace } from './map-search';

const SAMPLE_STATE: MapPlace = {
  id: 'state-test-1',
  name: 'Madhya Pradesh',
  kind: 'state',
  parent: 'India',
  cid: 'IND',
  d: '',
  b: [0, 0, 10, 10],
  s: {
    '2001': [120, 80],
    '2005': [150, 100],
    '2012': [220, 160],
    '2018': [310, 210],
    '2021': [420, 300],
    '2022': [480, 340],
    '2023': [510, 360],
    '2024': [600, 420],
    '2025': [550, 390],
  },
};

describe('fire return forecast report', () => {
  test('computes Laplace-smoothed recurrence percentage, range, and satellite eras', () => {
    const rep = buildPlaceForecast(SAMPLE_STATE);
    expect(rep.forecastPct).toBeGreaterThan(50);
    expect(rep.forecastPct).toBeLessThan(100);
    expect(rep.rangeLow).toBeLessThanOrEqual(rep.forecastPct);
    expect(rep.rangeHigh).toBeGreaterThanOrEqual(rep.forecastPct);
    expect(rep.peakYear).toBe(2024);
    expect(rep.peakCount).toBe(420);
    expect(rep.satellites.map((s) => s.id)).toEqual(['modis', 'snpp', 'noaa20', 'noaa21']);
    expect(rep.satellites.find((s) => s.id === 'noaa21')?.activeYears).toBe(2);
  });

  test('never returns 0% or 100% even for all-zero history', () => {
    const empty: MapPlace = {
      ...SAMPLE_STATE,
      id: 'state-zero',
      s: { '2021': [0, 0], '2022': [0, 0], '2023': [0, 0], '2024': [0, 0], '2025': [0, 0] },
    };
    const rep = buildPlaceForecast(empty);
    expect(rep.forecastPct).toBeGreaterThan(0);
    expect(rep.forecastPct).toBeLessThan(30);
    expect(rep.tier).toBe('low');
    expect(forecastShadeLevel(rep.forecastPct)).toBeLessThanOrEqual(1);
  });
});
