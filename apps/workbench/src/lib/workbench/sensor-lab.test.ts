import { describe, expect, it } from 'bun:test';
import { buildScorecardRows, buildSensorHeadline } from './sensor-lab';
import type { Calibration } from './types';

const BASE_CAL: Calibration = {
  r2Raw: 0.7839,
  r2Harmonized: 0.8048,
  rmseRaw: 42.5,
  rmseHarmonized: 39.8,
  ksBefore: 0.1153,
  ksAfter: 0.0353,
  pairs: 20786,
  holdout: {
    gainMw: 0.4,
    ciLowMw: -1.2,
    ciHighMw: 2.0,
    trainLastYear: 2020,
  },
};

describe('buildSensorHeadline', () => {
  it('reports newer sensor ratio when VIIRS exceeds MODIS', () => {
    const headline = buildSensorHeadline(
      { year: 2018, modis: 2115, viirs: 12627, saa: 0, szaPct: 12 },
      2018,
    );
    expect(headline).toEqual({ kind: 'newer_more', year: 2018, ratio: 6 });
  });

  it('reports older sensor only before VIIRS flew', () => {
    const headline = buildSensorHeadline(
      { year: 2005, modis: 3200, viirs: 0, saa: 0, szaPct: 8 },
      2005,
    );
    expect(headline).toEqual({ kind: 'modis_only', year: 2005, modis: 3200 });
  });

  it('handles missing epoch safely', () => {
    expect(buildSensorHeadline(undefined, 2026)).toEqual({ kind: 'no_data', year: 2026 });
  });
});

describe('buildScorecardRows', () => {
  it('marks R2 and KS improved and crossing holdout CI as flat', () => {
    const rows = buildScorecardRows(BASE_CAL);
    expect(rows.map((r) => [r.id, r.status])).toEqual([
      ['r2', 'ok'],
      ['ks', 'ok'],
      ['holdout', 'flat'],
    ]);
  });

  it('marks worse metrics when calibration degrades', () => {
    const rows = buildScorecardRows({
      ...BASE_CAL,
      r2Harmonized: 0.7,
      ksAfter: 0.2,
      holdout: { gainMw: -3.5, ciLowMw: -5.0, ciHighMw: -1.5, trainLastYear: 2020 },
    });
    expect(rows.map((r) => [r.id, r.status])).toEqual([
      ['r2', 'worse'],
      ['ks', 'worse'],
      ['holdout', 'worse'],
    ]);
  });
});
