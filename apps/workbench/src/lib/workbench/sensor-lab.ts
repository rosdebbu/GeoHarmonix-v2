import type { Calibration, LabEpoch } from './types';

export type SensorHeadline =
  | { kind: 'no_data'; year: number }
  | { kind: 'modis_only'; year: number; modis: number }
  | { kind: 'viirs_only'; year: number; viirs: number }
  | { kind: 'newer_more'; year: number; ratio: number }
  | { kind: 'older_more'; year: number; ratio: number }
  | { kind: 'similar'; year: number };

export type ScorecardStatus = 'ok' | 'flat' | 'worse';

export type ScorecardRow = {
  id: 'r2' | 'ks' | 'holdout';
  status: ScorecardStatus;
  before?: number;
  after?: number;
};

/** Classify the single plain-language headline for the selected measured year. */
export function buildSensorHeadline(row: LabEpoch | undefined, year: number): SensorHeadline {
  if (!row || (row.modis === 0 && row.viirs === 0)) {
    return { kind: 'no_data', year };
  }
  if (row.viirs === 0) {
    return { kind: 'modis_only', year: row.year, modis: row.modis };
  }
  if (row.modis === 0) {
    return { kind: 'viirs_only', year: row.year, viirs: row.viirs };
  }
  const ratio = row.viirs / row.modis;
  if (ratio >= 1.15) {
    return {
      kind: 'newer_more',
      year: row.year,
      ratio: ratio >= 2 ? Math.round(ratio) : Math.round(ratio * 10) / 10,
    };
  }
  const inverse = row.modis / row.viirs;
  if (inverse >= 1.15) {
    return {
      kind: 'older_more',
      year: row.year,
      ratio: inverse >= 2 ? Math.round(inverse) : Math.round(inverse * 10) / 10,
    };
  }
  return { kind: 'similar', year: row.year };
}

/** Determine whether each correction metric improved, stayed flat, or got worse. */
export function buildScorecardRows(calibration: Calibration): ScorecardRow[] {
  const r2Diff = calibration.r2Harmonized - calibration.r2Raw;
  const r2Status: ScorecardStatus = r2Diff > 0.001 ? 'ok' : r2Diff < -0.001 ? 'worse' : 'flat';

  const ksDiff = calibration.ksAfter - calibration.ksBefore;
  const ksStatus: ScorecardStatus = ksDiff < -0.001 ? 'ok' : ksDiff > 0.001 ? 'worse' : 'flat';

  const { gainMw, ciLowMw, ciHighMw } = calibration.holdout;
  const crosses = ciLowMw <= 0 && ciHighMw >= 0;
  const holdoutStatus: ScorecardStatus = crosses
    ? 'flat'
    : gainMw > 0
      ? 'ok'
      : gainMw < 0
        ? 'worse'
        : 'flat';

  return [
    { id: 'r2', status: r2Status, before: calibration.r2Raw, after: calibration.r2Harmonized },
    { id: 'ks', status: ksStatus, before: calibration.ksBefore, after: calibration.ksAfter },
    { id: 'holdout', status: holdoutStatus },
  ];
}
