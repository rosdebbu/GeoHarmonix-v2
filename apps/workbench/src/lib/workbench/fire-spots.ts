import type { Feed } from '@/lib/nasa-feed';

export type CoverageStatus = 'complete' | 'partial' | 'checked_zero' | 'missing';

export type SpotBinInfo = {
  id: string;
  label: string;
  min_prior: number;
  max_prior: number;
};

export type SpotCalibrationEntry = {
  state_slug: string;
  state_id: string;
  month: number;
  bin: string;
  label: string;
  min_prior: number;
  max_prior: number;
  p_hat: number | null;
  ci_low: number | null;
  ci_high: number | null;
  n_spots: number;
  n_obs: number;
  capture_pct?: number;
  reliable: boolean;
  suppress_reason: string | null;
};

export type SpotMonthCalibration = {
  state_slug: string;
  state_id: string;
  month: number;
  reliable: boolean;
  suppress_reason: string | null;
  capture_pct: number;
  model: 'A' | 'B';
  bss_a: number;
  bss_b: number;
  ece_a: number;
  ece_b: number;
  train_years: number[];
  test_years: number[];
};

export type SpotStateMeta = {
  slug: string;
  id: string;
  name: string;
  box: [number, number, number, number];
  spot_count: number;
  default_month: number;
};

export type SpotCalibrationCatalog = {
  version: number;
  generated_at: string;
  sensor: string;
  grid_deg: number;
  year_min: number;
  year_max: number;
  min_reliable_spots: number;
  min_capture_pct: number;
  bins: SpotBinInfo[];
  states: SpotStateMeta[];
  months: Record<string, SpotMonthCalibration>;
  entries: Record<string, SpotCalibrationEntry>;
};

export type FireSpot = {
  id: string;
  lat: number;
  lon: number;
  x: number;
  y: number;
  district_id: string;
  district_name: string;
  years_seen: number[];
  month_hits: Record<string, Record<string, string[]>>;
  bin_by_month: Record<string, string>;
  model_b_p?: Record<string, number>;
};

export type StateSpotsDataset = {
  version: number;
  state_slug: string;
  state_id: string;
  name: string;
  box: [number, number, number, number];
  grid_deg: number;
  sensor: string;
  year_min: number;
  year_max: number;
  coverage_by_year: Record<string, Record<string, CoverageStatus>>;
  spots: FireSpot[];
};

export type IndiaDistrict = {
  id: string;
  name: string;
  parent: string;
  stateId: string;
  d: string;
  b: [number, number, number, number];
  c: [number, number];
};

export type IndiaDistrictsCatalog = {
  source: string;
  license: string;
  attribution: string;
  districts: IndiaDistrict[];
};

export type SpotYearRecord = {
  year: number;
  status: 'hit' | 'no_fire' | 'missing';
  dates: string[];
};

export type ResolvedSpotCalibration = {
  reliable: boolean;
  pct: number | null;
  ciLowPct: number | null;
  ciHighPct: number | null;
  nSpots: number;
  suppressReason: string | null;
  model: 'A' | 'B';
};

export type NearbyLiveHit = {
  sensorId: string;
  lat: number;
  lon: number;
  frp: number;
  at: string;
  distanceKm: number;
};

export type LiveProximitySummary = {
  status: 'loading' | 'key_missing' | 'unavailable' | 'ok';
  pulledAt: string | null;
  nearby: NearbyLiveHit[];
  recentInWindow: NearbyLiveHit[];
};

let calibrationPromise: Promise<SpotCalibrationCatalog | null> | null = null;
const stateSpotsCache = new Map<string, Promise<StateSpotsDataset | null>>();
let districtsPromise: Promise<IndiaDistrictsCatalog | null> | null = null;

export function loadSpotCalibration(): Promise<SpotCalibrationCatalog | null> {
  if (!calibrationPromise) {
    calibrationPromise = fetch('/spots/calibration.json')
      .then((res) => (res.ok ? (res.json() as Promise<SpotCalibrationCatalog>) : null))
      .catch(() => null);
  }
  return calibrationPromise;
}

export function loadStateSpots(stateSlug: string): Promise<StateSpotsDataset | null> {
  const existing = stateSpotsCache.get(stateSlug);
  if (existing) return existing;
  const req = fetch(`/spots/${encodeURIComponent(stateSlug)}.json`)
    .then((res) => (res.ok ? (res.json() as Promise<StateSpotsDataset>) : null))
    .catch(() => null);
  stateSpotsCache.set(stateSlug, req);
  return req;
}

export function loadIndiaDistricts(): Promise<IndiaDistrictsCatalog | null> {
  if (!districtsPromise) {
    districtsPromise = fetch('/map-search/india-districts.json')
      .then((res) => (res.ok ? (res.json() as Promise<IndiaDistrictsCatalog>) : null))
      .catch(() => null);
  }
  return districtsPromise;
}

export function formatCoord(value: number, pos: string, neg: string): string {
  const dir = value >= 0 ? pos : neg;
  return `${Math.abs(value).toFixed(3)} ${dir}`;
}

export function spotCellDimensionsKm(lat: number): { widthKm: number; heightKm: number } {
  const heightKm = 1.11;
  const widthKm = Math.max(0.1, Math.round(1.11 * Math.cos((lat * Math.PI) / 180) * 100) / 100);
  return { widthKm, heightKm };
}

export function isoDateToPentad(iso: string): number | null {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((v) => !Number.isFinite(v))) return null;
  const [yy, mm, dd] = parts as [number, number, number];
  const current = Date.UTC(yy, mm - 1, dd);
  const start = Date.UTC(yy, 0, 1);
  const doy = Math.floor((current - start) / 86_400_000) + 1;
  return Math.min(73, Math.max(1, Math.floor((doy - 1) / 5) + 1));
}

export function getSpotDatesForWindow(
  spot: FireSpot,
  month: number,
  pentad: number | null,
): Record<string, string[]> {
  const byYear = spot.month_hits[String(month)] ?? {};
  if (pentad === null) return byYear;
  const out: Record<string, string[]> = {};
  for (const [yr, dates] of Object.entries(byYear)) {
    const filtered = dates.filter((iso) => isoDateToPentad(iso) === pentad);
    if (filtered.length > 0) out[yr] = filtered;
  }
  return out;
}

export function pentadsInMonthSpots(spots: readonly FireSpot[], month: number): number[] {
  const set = new Set<number>();
  const key = String(month);
  for (const spot of spots) {
    const byYear = spot.month_hits[key];
    if (!byYear) continue;
    for (const dates of Object.values(byYear)) {
      for (const iso of dates) {
        const pt = isoDateToPentad(iso);
        if (pt !== null) set.add(pt);
      }
    }
  }
  return [...set].sort((a, b) => a - b);
}

export function summarizeMonthCoverage(
  dataset: StateSpotsDataset,
  month: number,
): { verifiedYears: number; missingYears: number; totalYears: number } {
  const key = String(month);
  let verifiedYears = 0;
  let missingYears = 0;
  let totalYears = 0;
  for (let yr = dataset.year_min; yr <= dataset.year_max; yr += 1) {
    totalYears += 1;
    const st = dataset.coverage_by_year[String(yr)]?.[key] ?? 'missing';
    if (st === 'complete' || st === 'checked_zero') {
      verifiedYears += 1;
    } else {
      missingYears += 1;
    }
  }
  return { verifiedYears, missingYears, totalYears };
}

export function summarizeSpotHistory(
  dataset: StateSpotsDataset,
  spot: FireSpot,
  month: number,
  pentad: number | null,
): {
  hitCount: number;
  verifiedYears: number;
  missingYears: number;
  records: SpotYearRecord[];
} {
  const datesByYear = getSpotDatesForWindow(spot, month, pentad);
  const monthKey = String(month);
  const records: SpotYearRecord[] = [];
  let hitCount = 0;
  let verifiedYears = 0;
  let missingYears = 0;

  for (let yr = dataset.year_max; yr >= dataset.year_min; yr -= 1) {
    const yrKey = String(yr);
    const dates = datesByYear[yrKey] ?? [];
    const cov = dataset.coverage_by_year[yrKey]?.[monthKey] ?? 'missing';
    const isVerified = cov === 'complete' || cov === 'checked_zero';

    if (dates.length > 0) {
      hitCount += 1;
      verifiedYears += 1;
      records.push({ year: yr, status: 'hit', dates });
    } else if (isVerified) {
      verifiedYears += 1;
      records.push({ year: yr, status: 'no_fire', dates: [] });
    } else {
      missingYears += 1;
      records.push({ year: yr, status: 'missing', dates: [] });
    }
  }
  return { hitCount, verifiedYears, missingYears, records };
}

export function resolveSpotCalibration(
  catalog: SpotCalibrationCatalog,
  stateSlug: string,
  month: number,
  spot: FireSpot,
): ResolvedSpotCalibration {
  const monthCal = catalog.months[`${stateSlug}|${month}`];
  const binId = spot.bin_by_month[String(month)];
  const entry = binId ? catalog.entries[`${stateSlug}|${month}|${binId}`] : undefined;

  if (!monthCal || !monthCal.reliable || !entry || !entry.reliable || entry.p_hat === null) {
    return {
      reliable: false,
      pct: null,
      ciLowPct: null,
      ciHighPct: null,
      nSpots: entry?.n_spots ?? 0,
      suppressReason:
        entry?.suppress_reason ?? monthCal?.suppress_reason ?? 'insufficient_multiyear_coverage',
      model: monthCal?.model ?? 'A',
    };
  }

  const rawP =
    monthCal.model === 'B' && spot.model_b_p?.[String(month)] !== undefined
      ? spot.model_b_p[String(month)]!
      : entry.p_hat;

  return {
    reliable: true,
    pct: Math.round(rawP * 100),
    ciLowPct: entry.ci_low !== null ? Math.round(entry.ci_low * 100) : null,
    ciHighPct: entry.ci_high !== null ? Math.round(entry.ci_high * 100) : null,
    nSpots: entry.n_spots,
    suppressReason: null,
    model: monthCal.model,
  };
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = 6371;
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function summarizeLiveProximity(
  feed: Feed | null,
  lat: number,
  lon: number,
  radiusKm = 5,
  maxAgeHours = 72,
  nowMs = Date.now(),
): LiveProximitySummary {
  if (!feed) {
    return { status: 'loading', pulledAt: null, nearby: [], recentInWindow: [] };
  }
  if (feed.keyMissing) {
    return { status: 'key_missing', pulledAt: null, nearby: [], recentInWindow: [] };
  }

  const pulledTimes = feed.sensors
    .map((s) => (s.pulledAt ? Date.parse(s.pulledAt) : NaN))
    .filter(Number.isFinite);
  const pulledAt = pulledTimes.length > 0 ? new Date(Math.max(...pulledTimes)).toISOString() : null;

  if (feed.sensors.every((s) => s.error && !s.pulledAt)) {
    return { status: 'unavailable', pulledAt: null, nearby: [], recentInWindow: [] };
  }

  const cutoffMs = nowMs - maxAgeHours * 3_600_000;
  const recentInWindow: NearbyLiveHit[] = [];
  const nearby: NearbyLiveHit[] = [];

  for (const sensor of feed.sensors) {
    for (const det of sensor.recent) {
      const ts = Date.parse(det.at);
      if (!Number.isFinite(ts) || ts < cutoffMs) continue;
      const dist = haversineKm(lat, lon, det.lat, det.lon);
      const item: NearbyLiveHit = {
        sensorId: sensor.id,
        lat: det.lat,
        lon: det.lon,
        frp: det.frp,
        at: det.at,
        distanceKm: dist,
      };
      recentInWindow.push(item);
      if (dist <= radiusKm) {
        nearby.push(item);
      }
    }
  }

  nearby.sort((a, b) => a.distanceKm - b.distanceKm);
  return {
    status: 'ok',
    pulledAt,
    nearby,
    recentInWindow,
  };
}
