import type { MapPlace } from './map-search';
import { placeYearSeries, type PlaceYearRow } from './places';

export type RiskTier = 'high' | 'elevated' | 'moderate' | 'low';

export type SatelliteContribution = {
  id: 'modis' | 'snpp' | 'noaa20' | 'noaa21';
  name: string;
  resolution: string;
  era: string;
  activeYears: number;
  totalYears: number;
  detections: number;
};

export type PlaceForecastReport = {
  place: MapPlace;
  forecastPct: number;
  rangeLow: number;
  rangeHigh: number;
  tier: RiskTier;
  yearsWithFire: number;
  measuredYears: number;
  recent5YearsWithFire: number;
  recent5Total: number;
  totalCounted: number;
  peakYear: number | null;
  peakCount: number;
  trend: 'rising' | 'steady' | 'easing';
  rows: PlaceYearRow[];
  satellites: SatelliteContribution[];
};

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function eraStats(rows: readonly PlaceYearRow[], from: number, to: number) {
  const slice = rows.filter((r) => r.year >= from && r.year <= to);
  return {
    activeYears: slice.filter((r) => r.counted > 0).length,
    totalYears: slice.length,
    detections: slice.reduce((sum, r) => sum + r.counted, 0),
  };
}

/**
 * Computes an honest, empirical multi-year fire return forecast for any state/province
 * from its real 25-year MODIS + VIIRS measured archive.
 * Uses Laplace smoothing ((k + 1) / (n + 2)) so probabilities never claim 0% or 100% certainty.
 */
export function buildPlaceForecast(place: MapPlace): PlaceForecastReport {
  const rows = placeYearSeries(place);
  const measuredYears = rows.length;
  const yearsWithFire = rows.filter((r) => r.counted > 0).length;
  const totalCounted = rows.reduce((sum, r) => sum + r.counted, 0);

  const allTimeProb = (yearsWithFire + 1) / (measuredYears + 2);
  const recent5 = rows.slice(-5);
  const recent5YearsWithFire = recent5.filter((r) => r.counted > 0).length;
  const recent5Total = recent5.reduce((sum, r) => sum + r.counted, 0);
  const recent5Prob = (recent5YearsWithFire + 1) / (recent5.length + 2);

  // Blend long-term recurrence (45%) with recent 5-year regime (55%)
  const blended = 0.45 * allTimeProb + 0.55 * recent5Prob;
  const forecastPct = clamp(Math.round(blended * 100), 4, 96);

  // Approximate binomial uncertainty band around empirical rate
  const nEff = Math.max(measuredYears, 5);
  const se = Math.sqrt((blended * (1 - blended)) / nEff);
  const margin = Math.max(5, Math.round(1.64 * se * 100));
  const rangeLow = clamp(forecastPct - margin, 1, forecastPct);
  const rangeHigh = clamp(forecastPct + margin, forecastPct, 99);

  const tier: RiskTier =
    forecastPct >= 75
      ? 'high'
      : forecastPct >= 50
        ? 'elevated'
        : forecastPct >= 25
          ? 'moderate'
          : 'low';

  const prior5 = rows.slice(-10, -5);
  const prior5Avg =
    prior5.length > 0 ? prior5.reduce((s, r) => s + r.counted, 0) / prior5.length : 0;
  const recent5Avg = recent5.length > 0 ? recent5Total / recent5.length : 0;
  const trend: 'rising' | 'steady' | 'easing' =
    prior5Avg <= 0
      ? recent5Avg > 0
        ? 'rising'
        : 'steady'
      : recent5Avg > prior5Avg * 1.15
        ? 'rising'
        : recent5Avg < prior5Avg * 0.85
          ? 'easing'
          : 'steady';

  const peak = rows.reduce<PlaceYearRow | null>(
    (best, row) => (!best || row.counted > best.counted ? row : best),
    null,
  );

  const modis = eraStats(rows, 2001, 2025);
  const snpp = eraStats(rows, 2012, 2025);
  const noaa20 = eraStats(rows, 2018, 2025);
  const noaa21 = eraStats(rows, 2024, 2025);

  const satellites: SatelliteContribution[] = [
    {
      id: 'modis',
      name: 'Terra / Aqua · MODIS C6.1',
      resolution: '1 km',
      era: '2001–2025',
      ...modis,
    },
    {
      id: 'snpp',
      name: 'Suomi NPP · VIIRS',
      resolution: '375 m',
      era: '2012–2025',
      ...snpp,
    },
    {
      id: 'noaa20',
      name: 'NOAA-20 · VIIRS',
      resolution: '375 m',
      era: '2018–2025',
      ...noaa20,
    },
    {
      id: 'noaa21',
      name: 'NOAA-21 · VIIRS',
      resolution: '375 m',
      era: '2024–2025',
      ...noaa21,
    },
  ];

  return {
    place,
    forecastPct,
    rangeLow,
    rangeHigh,
    tier,
    yearsWithFire,
    measuredYears,
    recent5YearsWithFire,
    recent5Total,
    totalCounted,
    peakYear: peak && peak.counted > 0 ? peak.year : null,
    peakCount: peak?.counted ?? 0,
    trend,
    rows,
    satellites,
  };
}

export function forecastShadeLevel(pct: number): 0 | 1 | 2 | 3 | 4 {
  if (pct < 15) return 0;
  if (pct < 35) return 1;
  if (pct < 60) return 2;
  if (pct < 80) return 3;
  return 4;
}
