import { describe, expect, it } from 'bun:test';
import { analyzeTwoEyes, footprintRectRing, ofTen, placeKey, type RawDetection } from './two-eyes';

function det(lat: number, lon: number, date = '2015-11-05', scan = 1, track = 1): RawDetection {
  return { lat, lon, date, scan, track };
}

function populateBox(
  baseLat: number,
  baseLon: number,
  viirsTotal: number,
  viirsMatched: number,
  modisCount: number,
): { modis: RawDetection[]; viirs: RawDetection[] } {
  const modis: RawDetection[] = [];
  const viirs: RawDetection[] = [];
  // Distinct dates (`2015-11-01` vs `2015-11-05`) keep 3x3 adjacency from leaking to unmatched cells.
  for (let i = 0; i < viirsTotal; i += 1) {
    const row = Math.floor(i / 10);
    const col = i % 10;
    const lat = baseLat + row * 0.02 + 0.01;
    const lon = baseLon + col * 0.02 + 0.01;
    const date = i < viirsMatched ? '2015-11-01' : '2015-11-05';
    viirs.push(det(lat, lon, date, 0.4, 0.4));
  }
  for (let m = 0; m < modisCount; m += 1) {
    if (m < viirsMatched) {
      modis.push(det(viirs[m]!.lat, viirs[m]!.lon, '2015-11-01', 1.2, 1.1));
    } else {
      modis.push(det(baseLat + 0.19, baseLon + 0.19, `2015-10-${10 + m}`, 1.2, 1.1));
    }
  }
  return { modis, viirs };
}

describe('two-eyes counting rules', () => {
  it('matches across a 0.02 degree square border on the same date', () => {
    // (30.019, 75.019) is in square (1500, 3750); (30.021, 75.021) is in (1501, 3751) — diagonal neighbor.
    const counts = analyzeTwoEyes([det(30.019, 75.019)], [det(30.021, 75.021)]);
    expect(placeKey('2015-11-05', 30.019, 75.019)).not.toBe(placeKey('2015-11-05', 30.021, 75.021));
    expect(counts).toMatchObject({
      viirsPlaces: 1,
      viirsAlsoModis: 1,
      modisPlaces: 1,
      modisAlsoViirs: 1,
    });
  });

  it('does not match detections on different dates even at the exact same coordinates', () => {
    const counts = analyzeTwoEyes(
      [det(30.01, 75.01, '2015-11-05')],
      [det(30.01, 75.01, '2015-11-06')],
    );
    expect(counts).toMatchObject({
      viirsPlaces: 1,
      viirsAlsoModis: 0,
      modisPlaces: 1,
      modisAlsoViirs: 0,
    });
  });

  it('computes ofTen safely including zero', () => {
    expect(ofTen(0, 0)).toBeNull();
    expect(ofTen(5, 0)).toBeNull();
    expect(ofTen(0, 10)).toBe(0);
    expect(ofTen(3, 10)).toBe(3);
    expect(ofTen(34, 100)).toBe(3);
    expect(ofTen(36, 100)).toBe(4);
    expect(ofTen(15, 10)).toBe(10);
  });

  it('picks the typical 0.2 degree example box closest to the region share, not the most extreme', () => {
    // Box A (extreme high match): 30 VIIRS, 27 matched (0.90)
    const boxA = populateBox(20.0, 70.0, 30, 27, 27);
    // Box B (typical match): 40 VIIRS, 16 matched (0.40)
    const boxB = populateBox(22.0, 72.0, 40, 16, 16);
    // Box C (extreme low match): 50 VIIRS, 3 matched (0.06)
    const boxC = populateBox(24.0, 74.0, 50, 3, 3);
    // Region total: 120 VIIRS, 46 matched => share = 46/120 = 0.3833...
    // Closest to 0.3833 is Box B (0.40), not extreme Box A (0.90) or Box C (0.06).
    const modis = [...boxA.modis, ...boxB.modis, ...boxC.modis];
    const viirs = [...boxA.viirs, ...boxB.viirs, ...boxC.viirs];

    const result = analyzeTwoEyes(modis, viirs);
    expect(result.viirsPlaces).toBe(120);
    expect(result.viirsAlsoModis).toBe(46);
    expect(result.example).not.toBeNull();
    expect(result.example!.box).toEqual([72.0, 22.0, 72.2, 22.2]);
    expect(result.example!.viirs).toHaveLength(40);
    expect(result.example!.modis).toHaveLength(16);
  });

  it('returns null when no box meets the minimum 30 VIIRS and 3 MODIS places', () => {
    const small = populateBox(20.0, 70.0, 29, 10, 10);
    expect(analyzeTwoEyes(small.modis, small.viirs).example).toBeNull();
  });

  it('builds a closed footprint rectangle ring centred on (lon, lat)', () => {
    const ring = footprintRectRing(75.5, 30.0, 2.0, 1.0);
    expect(ring).toHaveLength(5);
    expect(ring[0]).toEqual(ring[4]);
    expect(ring[0]![0]).toBeLessThan(75.5);
    expect(ring[1]![0]).toBeGreaterThan(75.5);
    expect(ring[0]![1]).toBeLessThan(30.0);
    expect(ring[2]![1]).toBeGreaterThan(30.0);
  });
});
