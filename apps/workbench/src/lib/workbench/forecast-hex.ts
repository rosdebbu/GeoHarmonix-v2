import { CELL_HIDDEN, type MapCells } from './tile-sources';

const KM_PER_DEG = 111.32;
/** Column height per chance band (metres, before the map's terrain exaggeration). */
export const BAND_HEIGHT_M = 1200;

export type HexFeature = {
  type: 'Feature';
  properties: { i: number; color: string; h: number };
  geometry: { type: 'Polygon'; coordinates: [number, number][][] };
};
export type HexCollection = { type: 'FeatureCollection'; features: HexFeature[] };

/** One pointy-top hexagon polygon (longitude, latitude), closed, around a cell centre. */
export function hexRing(lat: number, lon: number, edgeKm: number): [number, number][] {
  const dLat = edgeKm / KM_PER_DEG;
  const dLon = edgeKm / (KM_PER_DEG * Math.cos((lat * Math.PI) / 180));
  const ring: [number, number][] = [];
  for (let k = 0; k <= 6; k += 1) {
    const a = ((30 + 60 * (k % 6)) * Math.PI) / 180;
    ring.push([lon + dLon * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return ring;
}

/** The drawn cells (those not hidden) as extruded-hexagon GeoJSON: taller and darker = likelier. */
export function hexCollection(cells: MapCells): HexCollection {
  const features: HexFeature[] = [];
  for (let i = 0; i < cells.level.length; i += 1) {
    const level = cells.level[i]!;
    if (level === CELL_HIDDEN) continue;
    features.push({
      type: 'Feature',
      properties: { i, color: cells.palette[level]!, h: (level + 1) * BAND_HEIGHT_M },
      geometry: {
        type: 'Polygon',
        coordinates: [hexRing(cells.lat[i]!, cells.lon[i]!, cells.edgeKm)],
      },
    });
  }
  return { type: 'FeatureCollection', features };
}
