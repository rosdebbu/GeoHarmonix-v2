import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Feed } from '@/lib/nasa-feed';
import {
  isoDateToPentad,
  resolveSpotCalibration,
  spotCellDimensionsKm,
  summarizeLiveProximity,
  summarizeSpotHistory,
  type FireSpot,
  type SpotCalibrationCatalog,
  type StateSpotsDataset,
} from './fire-spots';

const SAMPLE_SPOT: FireSpot = {
  id: '29.975,75.595',
  lat: 29.975,
  lon: 75.595,
  x: 321.7,
  y: 203.1,
  district_id: 'dist-Mansa',
  district_name: 'Mansa',
  years_seen: [2023, 2024],
  month_hits: {
    '11': {
      '2023': ['2023-11-07'],
      '2024': ['2024-11-08'],
    },
  },
  bin_by_month: { '11': '7+' },
  model_b_p: { '11': 0.31 },
};

const SAMPLE_DATASET: StateSpotsDataset = {
  version: 1,
  state_slug: 'punjab',
  state_id: 'state-IND-3249',
  name: 'Punjab',
  box: [289.4, 148, 347.4, 211.7],
  grid_deg: 0.01,
  sensor: 'VIIRS_SNPP_SP',
  year_min: 2022,
  year_max: 2025,
  coverage_by_year: {
    '2022': { '11': 'complete' },
    '2023': { '11': 'complete' },
    '2024': { '11': 'complete' },
    '2025': { '11': 'missing' },
  },
  spots: [SAMPLE_SPOT],
};

const SAMPLE_CATALOG: SpotCalibrationCatalog = {
  version: 1,
  generated_at: '2026-12-04T00:00:00Z',
  sensor: 'VIIRS_SNPP_SP',
  grid_deg: 0.01,
  year_min: 2012,
  year_max: 2025,
  min_reliable_spots: 30,
  min_capture_pct: 25,
  bins: [{ id: '7+', label: '7+', min_prior: 7, max_prior: 99 }],
  states: [],
  months: {
    'punjab|11': {
      state_slug: 'punjab',
      state_id: 'state-IND-3249',
      month: 11,
      reliable: true,
      suppress_reason: null,
      capture_pct: 88.7,
      model: 'A',
      bss_a: 0.1,
      bss_b: 0.05,
      ece_a: 0.02,
      ece_b: 0.02,
      train_years: [2012],
      test_years: [2020],
    },
    'maharashtra|11': {
      state_slug: 'maharashtra',
      state_id: 'state-IND-3250',
      month: 11,
      reliable: false,
      suppress_reason: 'low_historical_capture',
      capture_pct: 9.4,
      model: 'A',
      bss_a: 0,
      bss_b: 0,
      ece_a: 0,
      ece_b: 0,
      train_years: [2012],
      test_years: [2020],
    },
  },
  entries: {
    'punjab|11|7+': {
      state_slug: 'punjab',
      state_id: 'state-IND-3249',
      month: 11,
      bin: '7+',
      label: '7+',
      min_prior: 7,
      max_prior: 99,
      p_hat: 0.35,
      ci_low: 0.326,
      ci_high: 0.375,
      n_spots: 725,
      n_obs: 1200,
      reliable: true,
      suppress_reason: null,
    },
    'maharashtra|11|7+': {
      state_slug: 'maharashtra',
      state_id: 'state-IND-3250',
      month: 11,
      bin: '7+',
      label: '7+',
      min_prior: 7,
      max_prior: 99,
      p_hat: 0.05,
      ci_low: 0.01,
      ci_high: 0.12,
      n_spots: 10,
      n_obs: 20,
      reliable: false,
      suppress_reason: 'low_historical_capture',
    },
  },
};

describe('fire spots helpers', () => {
  test('distinguishes missing archive years from verified zero-fire years', () => {
    const history = summarizeSpotHistory(SAMPLE_DATASET, SAMPLE_SPOT, 11, null);
    expect(history.hitCount).toBe(2);
    expect(history.verifiedYears).toBe(3);
    expect(history.missingYears).toBe(1);
    expect(history.records.find((r) => r.year === 2025)?.status).toBe('missing');
    expect(history.records.find((r) => r.year === 2022)?.status).toBe('no_fire');
  });

  test('computes pentad index and cell dimensions accurately', () => {
    expect(isoDateToPentad('2024-11-08')).toBe(63);
    const dims = spotCellDimensionsKm(30);
    expect(dims.widthKm).toBe(0.96);
    expect(dims.heightKm).toBe(1.11);
  });

  test('suppresses percentage when calibration is unreliable', () => {
    const ok = resolveSpotCalibration(SAMPLE_CATALOG, 'punjab', 11, SAMPLE_SPOT);
    expect(ok.reliable).toBe(true);
    expect(ok.pct).toBe(35);
    expect(ok.nSpots).toBe(725);

    const suppressed = resolveSpotCalibration(SAMPLE_CATALOG, 'maharashtra', 11, SAMPLE_SPOT);
    expect(suppressed.reliable).toBe(false);
    expect(suppressed.pct).toBeNull();
    expect(suppressed.suppressReason).toBe('low_historical_capture');
  });

  test('summarizes nearby 72h live FIRMS detections and missing key state', () => {
    const missingFeed: Feed = {
      region: 'india',
      checked: '2026-12-04T00:00:00Z',
      keyMissing: true,
      sensors: [],
    };
    expect(summarizeLiveProximity(missingFeed, 29.975, 75.595).status).toBe('key_missing');

    const nowMs = Date.parse('2026-12-04T06:00:00Z');
    const liveFeed: Feed = {
      region: 'india',
      checked: '2026-12-04T06:00:00Z',
      keyMissing: false,
      sensors: [
        {
          id: 'snpp',
          label: 'Suomi NPP',
          latest: '2026-12-04T05:00:00Z',
          pulledAt: '2026-12-04T05:55:00Z',
          error: false,
          recent: [
            { lat: 29.98, lon: 75.6, frp: 12.4, at: '2026-12-04T05:00:00Z' },
            { lat: 28.0, lon: 75.0, frp: 5.0, at: '2026-12-04T05:00:00Z' },
          ],
        },
      ],
    };
    const res = summarizeLiveProximity(liveFeed, 29.975, 75.595, 5, 72, nowMs);
    expect(res.status).toBe('ok');
    expect(res.nearby).toHaveLength(1);
    expect(res.nearby[0]!.distanceKm).toBeLessThan(2);
  });

  test('ADM2 districts asset stays under 500 KB gzip and includes CC-BY 4.0 attribution', () => {
    const districtsFile = path.resolve(
      import.meta.dir,
      '../../../public/map-search/india-districts.json',
    );
    if (!existsSync(districtsFile)) return;
    const raw = readFileSync(districtsFile);
    expect(gzipSync(raw).byteLength).toBeLessThan(500 * 1024);
    const parsed = JSON.parse(raw.toString('utf8')) as {
      license: string;
      districts: unknown[];
    };
    expect(parsed.license).toBe('CC-BY 4.0');
    expect(parsed.districts.length).toBeGreaterThan(500);
  });
});
