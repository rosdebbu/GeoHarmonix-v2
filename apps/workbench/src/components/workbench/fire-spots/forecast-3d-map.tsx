'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { GeoJSONSource, Map as GlMap, StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { RegionId } from '@/lib/calendar/types';
import { hexCollection } from '@/lib/workbench/forecast-hex';
import { REGION_DEFS } from '@/lib/workbench/regions';
import type { MapBaseId, MapCells } from '@/lib/workbench/tile-sources';

const EMPTY = { type: 'FeatureCollection', features: [] } as const;
const TERRAIN_EXAGGERATION = 1.6;

/** Street, satellite and terrain tiles are all key-less public sources. */
const STYLE: StyleSpecification = {
  version: 8,
  sources: {
    street: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 18,
      attribution: '© OpenStreetMap contributors',
    },
    satellite: {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 17,
      attribution: 'Imagery © Esri and its data providers',
    },
    terrain: {
      type: 'raster-dem',
      tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
      encoding: 'terrarium',
      tileSize: 256,
      maxzoom: 14,
      attribution: 'Terrain: Mapzen, AWS Open Data',
    },
    hexes: { type: 'geojson', data: EMPTY },
  },
  layers: [
    { id: 'street', type: 'raster', source: 'street' },
    { id: 'satellite', type: 'raster', source: 'satellite', layout: { visibility: 'none' } },
    {
      id: 'hexes',
      type: 'fill-extrusion',
      source: 'hexes',
      paint: {
        'fill-extrusion-color': ['get', 'color'],
        'fill-extrusion-height': ['get', 'h'],
        'fill-extrusion-opacity': 0.88,
      },
    },
  ],
  terrain: { source: 'terrain', exaggeration: TERRAIN_EXAGGERATION },
};

type Box = readonly [number, number, number, number];

/** The forecast as a tilted 3D map: real terrain, one extruded hexagon per cell (taller = likelier). */
export function Forecast3DMap({
  region,
  cells,
  base,
  box,
  onCellHover,
  onCellPick,
  children,
}: {
  region: RegionId;
  cells: MapCells | undefined;
  base: MapBaseId;
  /** A place to fly to, as [west, south, east, north]. */
  box: Box | null;
  onCellHover: (index: number | null, at?: { x: number; y: number }) => void;
  onCellPick: (index: number | null) => void;
  children?: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<GlMap | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const life = { dead: false };
    let map: GlMap | undefined;
    void import('maplibre-gl').then((gl) => {
      if (life.dead || !host.current) return;
      // The bundler cannot resolve MapLibre's worker file, so it is served from public/maplibre
      // (a copy of node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs: refresh it on upgrade).
      gl.setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');
      const [west, south, east, north] = REGION_DEFS[region].bbox;
      map = new gl.Map({
        container: host.current,
        style: STYLE,
        bounds: [west, south, east, north],
        maxPitch: 80,
        attributionControl: { compact: true },
      });
      map.addControl(new gl.NavigationControl({ visualizePitch: true }), 'top-right');
      map.on('mousemove', 'hexes', (e) => {
        map!.getCanvas().style.cursor = 'pointer';
        const i = e.features?.[0]?.properties?.i;
        if (typeof i === 'number') onCellHover(i, { x: e.point.x, y: e.point.y });
      });
      map.on('mouseleave', 'hexes', () => {
        map!.getCanvas().style.cursor = '';
        onCellHover(null);
      });
      map.on('click', (e) => {
        const hit = map!.queryRenderedFeatures(e.point, { layers: ['hexes'] })[0];
        const i = hit?.properties?.i;
        onCellPick(typeof i === 'number' ? i : null);
      });
      map.on('load', () => {
        map!.fitBounds([west, south, east, north], {
          padding: 24,
          pitch: 55,
          bearing: -8,
          duration: 0,
        });
        mapRef.current = map!;
        setReady(true);
      });
    });
    return () => {
      life.dead = true;
      mapRef.current = null;
      setReady(false);
      map?.remove();
    };
  }, [region, onCellHover, onCellPick]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const satellite = base === 'satellite';
    map.setLayoutProperty('street', 'visibility', satellite ? 'none' : 'visible');
    map.setLayoutProperty('satellite', 'visibility', satellite ? 'visible' : 'none');
  }, [ready, base]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    (map.getSource('hexes') as GeoJSONSource).setData(cells ? hexCollection(cells) : EMPTY);
  }, [ready, cells]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !box) return;
    map.fitBounds([box[0], box[1], box[2], box[3]], { padding: 40, maxZoom: 9, pitch: 55 });
  }, [ready, box]);

  return (
    <div className="absolute inset-0">
      <div ref={host} className="h-full w-full overflow-hidden rounded-md" />
      {children}
    </div>
  );
}
