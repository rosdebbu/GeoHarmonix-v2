import { describe, expect, test } from 'bun:test';
import { mapProjection } from './map-geo';
import {
  clampZoom,
  creditForBase,
  maxZoomForBase,
  spotSquareRing,
  svgPathToLonLatRings,
  tileUrl,
} from './tile-sources';

describe('tile sources and geographic outlines', () => {
  test('tileUrl uses z/x/y for street and z/y/x for satellite', () => {
    expect(tileUrl('street', 14, 11632, 6789)).toBe(
      'https://tile.openstreetmap.org/14/11632/6789.png',
    );
    expect(tileUrl('satellite', 14, 11632, 6789)).toBe(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/14/6789/11632',
    );
  });

  test('zoom limits and credits match layer definitions', () => {
    expect(maxZoomForBase('street')).toBe(18);
    expect(maxZoomForBase('satellite')).toBe(17);
    expect(maxZoomForBase('noaa20')).toBe(10);
    expect(clampZoom(20, 'street')).toBe(18);
    expect(clampZoom(20, 'satellite')).toBe(17);
    expect(clampZoom(15, 'terra')).toBe(10);
    expect(creditForBase('street')).toBe('© OpenStreetMap contributors');
    expect(creditForBase('satellite')).toBe('Imagery © Esri and its data providers');
    expect(creditForBase('noaa20')).toBeNull();
  });

  test('svgPathToLonLatRings converts India map units back to [lon, lat]', () => {
    const { forward } = mapProjection('india');
    const [x1, y1] = forward([75.5, 30.0]);
    const [x2, y2] = forward([76.0, 30.0]);
    const [x3, y3] = forward([76.0, 30.5]);
    const d = `M${x1.toFixed(2)},${y1.toFixed(2)}L${x2.toFixed(2)},${y2.toFixed(2)}L${x3.toFixed(2)},${y3.toFixed(2)}Z`;
    const rings = svgPathToLonLatRings(d, 'india');
    expect(rings).toHaveLength(1);
    expect(rings[0]).toHaveLength(4);
    expect(rings[0]![0]![0]).toBeCloseTo(75.5, 2);
    expect(rings[0]![0]![1]).toBeCloseTo(30.0, 2);
    expect(rings[0]![2]![0]).toBeCloseTo(76.0, 2);
    expect(rings[0]![2]![1]).toBeCloseTo(30.5, 2);
  });

  test('spotSquareRing builds a 0.01 deg square centred on (lat, lon)', () => {
    const ring = spotSquareRing(29.975, 75.595);
    expect(ring).toHaveLength(5);
    expect(ring[0]![0]).toBeCloseTo(75.59, 6);
    expect(ring[0]![1]).toBeCloseTo(29.97, 6);
    expect(ring[2]![0]).toBeCloseTo(75.6, 6);
    expect(ring[2]![1]).toBeCloseTo(29.98, 6);
    expect(ring[0]).toEqual(ring[4]);
  });
});
