export const PLACE_DEG = 0.02;
export const BOX_DEG = 0.2;
export const MIN_BOX_VIIRS = 30;
export const MIN_BOX_MODIS = 3;

const KM_PER_DEG_LAT = 111.32;

export type RawDetection = {
  lat: number;
  lon: number;
  scan: number;
  track: number;
  date: string;
};

export type DetectionFootprint = [lon: number, lat: number, scan: number, track: number];

export type TwoEyesCounts = {
  viirsPlaces: number;
  viirsAlsoModis: number;
  modisPlaces: number;
  modisAlsoViirs: number;
};

export type TwoEyesExample = {
  box: [west: number, south: number, east: number, north: number];
  modis: DetectionFootprint[];
  viirs: DetectionFootprint[];
};

export type TwoEyesYear = TwoEyesCounts & {
  example: TwoEyesExample | null;
};

export type TwoEyesDataset = Record<string, TwoEyesYear>;

type PlaceEntry = {
  date: string;
  iy: number;
  ix: number;
};

type BoxBucket = {
  by: number;
  bx: number;
  key: string;
  viirsCount: number;
  viirsAlsoCount: number;
  modisCount: number;
};

/** Grid indices (iy, ix) of a 0.02 degree square; tiny epsilon avoids IEEE-754 boundary drift. */
export function placeIndices(lat: number, lon: number): { iy: number; ix: number } {
  return {
    iy: Math.floor(lat / PLACE_DEG + 1e-9),
    ix: Math.floor(lon / PLACE_DEG + 1e-9),
  };
}

/** Unique place identifier: `date | floor(lat/0.02) | floor(lon/0.02)`. */
export function placeKey(date: string, lat: number, lon: number): string {
  const { iy, ix } = placeIndices(lat, lon);
  return `${date}|${iy}|${ix}`;
}

/** Whole number 0..10 representing `also` out of `all`, or `null` when `all` is 0. */
export function ofTen(also: number, all: number): number | null {
  if (!Number.isFinite(all) || all <= 0) return null;
  if (!Number.isFinite(also) || also <= 0) return 0;
  return Math.max(0, Math.min(10, Math.round((also / all) * 10)));
}

function buildPlaceMap(rows: readonly RawDetection[]): Map<string, PlaceEntry> {
  const places = new Map<string, PlaceEntry>();
  for (const row of rows) {
    const { iy, ix } = placeIndices(row.lat, row.lon);
    const key = `${row.date}|${iy}|${ix}`;
    if (!places.has(key)) {
      places.set(key, { date: row.date, iy, ix });
    }
  }
  return places;
}

function hasNeighborOnSameDate(
  entry: PlaceEntry,
  otherPlaces: ReadonlyMap<string, PlaceEntry>,
): boolean {
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (otherPlaces.has(`${entry.date}|${entry.iy + dy}|${entry.ix + dx}`)) {
        return true;
      }
    }
  }
  return false;
}

function boxIndices(iy: number, ix: number): { by: number; bx: number; key: string } {
  const by = Math.floor(iy / 10);
  const bx = Math.floor(ix / 10);
  return { by, bx, key: `${by}|${bx}` };
}

function roundDeg(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function roundTuple(row: RawDetection): DetectionFootprint {
  return [
    Math.round(row.lon * 1e5) / 1e5,
    Math.round(row.lat * 1e5) / 1e5,
    Math.round(row.scan * 100) / 100,
    Math.round(row.track * 100) / 100,
  ];
}

/** Compute the four region-wide counts and the typical 0.2° example area in one pass. */
export function analyzeTwoEyes(
  modisRows: readonly RawDetection[],
  viirsRows: readonly RawDetection[],
): TwoEyesYear {
  const modisPlaces = buildPlaceMap(modisRows);
  const viirsPlaces = buildPlaceMap(viirsRows);

  const buckets = new Map<string, BoxBucket>();
  const ensureBucket = (iy: number, ix: number): BoxBucket => {
    const { by, bx, key } = boxIndices(iy, ix);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { by, bx, key, viirsCount: 0, viirsAlsoCount: 0, modisCount: 0 };
      buckets.set(key, bucket);
    }
    return bucket;
  };

  let viirsAlsoModis = 0;
  for (const entry of viirsPlaces.values()) {
    const seen = hasNeighborOnSameDate(entry, modisPlaces);
    if (seen) viirsAlsoModis += 1;
    const bucket = ensureBucket(entry.iy, entry.ix);
    bucket.viirsCount += 1;
    if (seen) bucket.viirsAlsoCount += 1;
  }

  let modisAlsoViirs = 0;
  for (const entry of modisPlaces.values()) {
    if (hasNeighborOnSameDate(entry, viirsPlaces)) {
      modisAlsoViirs += 1;
    }
    const bucket = ensureBucket(entry.iy, entry.ix);
    bucket.modisCount += 1;
  }

  const counts: TwoEyesCounts = {
    viirsPlaces: viirsPlaces.size,
    viirsAlsoModis,
    modisPlaces: modisPlaces.size,
    modisAlsoViirs,
  };

  const regionShare = viirsPlaces.size > 0 ? viirsAlsoModis / viirsPlaces.size : 0;
  let best: BoxBucket | null = null;
  let bestDiff = Infinity;

  for (const bucket of buckets.values()) {
    if (bucket.viirsCount < MIN_BOX_VIIRS || bucket.modisCount < MIN_BOX_MODIS) continue;
    const share = bucket.viirsAlsoCount / bucket.viirsCount;
    const diff = Math.abs(share - regionShare);
    if (
      best === null ||
      diff < bestDiff - 1e-12 ||
      (Math.abs(diff - bestDiff) <= 1e-12 &&
        (bucket.viirsCount > best.viirsCount ||
          (bucket.viirsCount === best.viirsCount && bucket.key < best.key)))
    ) {
      best = bucket;
      bestDiff = diff;
    }
  }

  if (!best) {
    return { ...counts, example: null };
  }

  const modisInBox: DetectionFootprint[] = [];
  for (const row of modisRows) {
    const { iy, ix } = placeIndices(row.lat, row.lon);
    const { by, bx } = boxIndices(iy, ix);
    if (by === best.by && bx === best.bx) {
      modisInBox.push(roundTuple(row));
    }
  }

  const viirsInBox: DetectionFootprint[] = [];
  for (const row of viirsRows) {
    const { iy, ix } = placeIndices(row.lat, row.lon);
    const { by, bx } = boxIndices(iy, ix);
    if (by === best.by && bx === best.bx) {
      viirsInBox.push(roundTuple(row));
    }
  }

  return {
    ...counts,
    example: {
      box: [
        roundDeg(best.bx * BOX_DEG),
        roundDeg(best.by * BOX_DEG),
        roundDeg((best.bx + 1) * BOX_DEG),
        roundDeg((best.by + 1) * BOX_DEG),
      ],
      modis: modisInBox,
      viirs: viirsInBox,
    },
  };
}

/**
 * Closed `[lon, lat]` rectangle ring centred on `(lon, lat)`, `scanKm` wide east-west and
 * `trackKm` tall north-south.
 */
export function footprintRectRing(
  lon: number,
  lat: number,
  scanKm: number,
  trackKm: number,
): [number, number][] {
  const cosLat = Math.max(0.05, Math.abs(Math.cos((lat * Math.PI) / 180)));
  const dLon = scanKm / 2 / (KM_PER_DEG_LAT * cosLat);
  const dLat = trackKm / 2 / KM_PER_DEG_LAT;
  return [
    [lon - dLon, lat - dLat],
    [lon + dLon, lat - dLat],
    [lon + dLon, lat + dLat],
    [lon - dLon, lat + dLat],
    [lon - dLon, lat - dLat],
  ];
}
