import { describe, expect, test } from 'bun:test';
import { BAND_HEIGHT_M, hexCollection, hexRing } from './forecast-hex';
import { CELL_HIDDEN } from './tile-sources';

describe('hexRing', () => {
  test('is a closed hexagon about one edge from the centre', () => {
    const ring = hexRing(0, 100, 3.23);
    expect(ring).toHaveLength(7);
    expect(ring[0]).toEqual(ring[6]!);
    const dLat = Math.abs(ring[1]![1] - 0) * 111.32; // vertex 1 is straight above the centre
    expect(dLat).toBeCloseTo(3.23, 1);
  });
});

describe('hexCollection', () => {
  test('keeps only drawn cells, taller for higher bands', () => {
    const cells = {
      lat: new Float32Array([10, 11, 12]),
      lon: new Float32Array([100, 101, 102]),
      level: new Uint8Array([0, CELL_HIDDEN, 5]),
      palette: ['#aaa', '#bbb', '#ccc', '#ddd', '#eee', '#fff'],
      edgeKm: 3.23,
    };
    const out = hexCollection(cells);
    expect(out.features.map((f) => f.properties.i)).toEqual([0, 2]);
    expect(out.features[0]!.properties.h).toBe(BAND_HEIGHT_M);
    expect(out.features[1]!.properties.h).toBe(6 * BAND_HEIGHT_M);
    expect(out.features[1]!.properties.color).toBe('#fff');
  });
});
