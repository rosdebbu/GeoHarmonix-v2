'use client';

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useTranslations } from 'next-intl';
import { formatCoord, type FireSpot, type IndiaDistrict } from '@/lib/workbench/fire-spots';
import { lonLatBox } from '@/lib/workbench/map-geo';
import {
  spotSquareRing,
  svgPathToLonLatRings,
  type MapBaseId,
  type MapOutline,
} from '@/lib/workbench/tile-sources';
import type { GlobePoint } from '../live-globe';
import { NasaMap } from '../nasa-map';

export type PlottedSpot = {
  spot: FireSpot;
  pct: number | null;
  count: number;
};

export type PlottedLiveHit = {
  sensorId: string;
  lat: number;
  lon: number;
  at: string;
  frp: number;
};

const SPOT_BASES: readonly MapBaseId[] = ['street', 'satellite'];
const AREA_BOX_MAX_FRAMING = { w: 420, h: 280 };

type MapTokens = {
  raw: string;
  fire: string;
  amber: string;
  grey: string;
  brand: string;
  cyan: string;
  lineStrong: string;
};

function readTokens(): MapTokens {
  if (typeof document === 'undefined') {
    return {
      raw: '#ff6a45',
      fire: '#ff8a3d',
      amber: '#f5b23a',
      grey: '#968d86',
      brand: '#ffb454',
      cyan: '#62d9f2',
      lineStrong: '#524d48',
    };
  }
  const style = getComputedStyle(document.documentElement);
  const read = (name: string) => style.getPropertyValue(name).trim();
  return {
    raw: read('--raw'),
    fire: read('--fire'),
    amber: read('--amber'),
    grey: read('--grey'),
    brand: read('--brand'),
    cyan: read('--cyan'),
    lineStrong: read('--line-strong'),
  };
}

function dotColor(pct: number | null, reliable: boolean, tokens: MapTokens): string {
  if (!reliable || pct === null) return tokens.grey;
  if (pct >= 32) return tokens.raw;
  if (pct >= 20) return tokens.fire;
  return tokens.amber;
}

type HoverState = {
  index: number;
  x: number;
  y: number;
} | null;

export function FireSpotsMap({
  stateName,
  statePath,
  box,
  selectedDistrict,
  spots,
  selectedSpot,
  spotFlySeq,
  reliable,
  showHistorical,
  showLive,
  onToggleHistorical,
  onToggleLive,
  livePoints,
  attribution,
  onSelect,
}: {
  stateName: string;
  statePath: string;
  box: readonly [number, number, number, number];
  selectedDistrict: IndiaDistrict | null;
  spots: readonly PlottedSpot[];
  selectedSpot: FireSpot | null;
  spotFlySeq: number;
  reliable: boolean;
  showHistorical: boolean;
  showLive: boolean;
  onToggleHistorical: () => void;
  onToggleLive: () => void;
  livePoints: readonly PlottedLiveHit[];
  attribution: string | null;
  onSelect: (spot: FireSpot) => void;
}) {
  const t = useTranslations('Spots');
  const [themeTick, setThemeTick] = useState(0);
  const [hover, setHover] = useState<HoverState>(null);

  useEffect(() => {
    const observer = new MutationObserver(() => setThemeTick((n) => n + 1));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  const tokens = useMemo(() => {
    void themeTick;
    return readTokens();
  }, [themeTick]);

  const { points, meta, selectedIndex } = useMemo(() => {
    const ordered = showHistorical ? spots.slice(0, 3500).reverse() : [];
    const pts: GlobePoint[] = [];
    const items: ({ kind: 'spot'; data: PlottedSpot } | { kind: 'live'; data: PlottedLiveHit })[] =
      [];
    let pickedIdx = -1;

    ordered.forEach((item, idx) => {
      if (selectedSpot && item.spot.id === selectedSpot.id) {
        pickedIdx = pts.length;
      }
      pts.push({
        lat: item.spot.lat,
        lon: item.spot.lon,
        ms: idx,
        sensor: 'viirs',
        color: dotColor(item.pct, reliable, tokens),
      });
      items.push({ kind: 'spot', data: item });
    });

    if (showLive) {
      livePoints.forEach((hit, idx) => {
        pts.push({
          lat: hit.lat,
          lon: hit.lon,
          ms: 1_000_000 + idx,
          sensor: hit.sensorId,
          color: tokens.cyan,
          ring: true,
        });
        items.push({ kind: 'live', data: hit });
      });
    }

    return { points: pts, meta: items, selectedIndex: pickedIdx };
  }, [showHistorical, spots, selectedSpot, reliable, tokens, showLive, livePoints]);

  const boundaryRings = useMemo(() => {
    const pathD = selectedDistrict?.d || statePath;
    return pathD ? svgPathToLonLatRings(pathD, 'india') : [];
  }, [selectedDistrict, statePath]);

  const outlines = useMemo<MapOutline[]>(() => {
    const out: MapOutline[] = [];
    if (boundaryRings.length > 0) {
      out.push({
        rings: boundaryRings,
        color: selectedDistrict ? tokens.brand : tokens.lineStrong,
        lineWidth: selectedDistrict ? 2 : 1.2,
      });
    }
    if (selectedSpot) {
      out.push({
        rings: [spotSquareRing(selectedSpot.lat, selectedSpot.lon, 0.01)],
        color: tokens.cyan,
        lineWidth: 2,
      });
    }
    return out;
  }, [boundaryRings, selectedDistrict, selectedSpot, tokens]);

  const target = useMemo(() => {
    if (spotFlySeq > 0 && selectedSpot) {
      return {
        key: `spot:${selectedSpot.id}:${spotFlySeq}`,
        lon: selectedSpot.lon,
        lat: selectedSpot.lat,
        z: 14,
      };
    }
    return {
      key: `area:${stateName}:${selectedDistrict?.id ?? ''}`,
      box: lonLatBox('india', box),
    };
  }, [spotFlySeq, selectedSpot, stateName, selectedDistrict, box]);

  const handleHover = useCallback((index: number | null, at?: { x: number; y: number }) => {
    setHover(index !== null && at ? { index, x: at.x, y: at.y } : null);
  }, []);

  const handlePick = useCallback(
    (index: number | null) => {
      if (index === null) return;
      const entry = meta[index];
      if (entry?.kind === 'spot') {
        onSelect(entry.data.spot);
      }
    },
    [meta, onSelect],
  );

  const hoveredEntry = hover ? (meta[hover.index] ?? null) : null;
  const tipStyle = useMemo<CSSProperties | undefined>(
    () =>
      hover
        ? {
            left: Math.min(hover.x + 12, AREA_BOX_MAX_FRAMING.w),
            top: Math.max(8, hover.y - 12),
          }
        : undefined,
    [hover],
  );

  return (
    <div className="border-line bg-panel flex flex-col gap-2 rounded-lg border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-meta text-ink-muted font-medium">
          {t('mapTitle', { state: stateName })}
        </span>
        <span className="text-micro text-ink-subtle flex items-center gap-2 font-mono">
          {reliable ? (
            <>
              <span className="inline-flex items-center gap-1">
                <span className="bg-amber size-2 rounded-full" />
                <span className="bg-fire size-2 rounded-full" />
                <span className="bg-raw size-2 rounded-full" />
              </span>
              <span>{t('mapLegend')}</span>
            </>
          ) : (
            <>
              <span className="bg-grey size-2 rounded-full" />
              <span>{t('mapLegendUncalibrated')}</span>
            </>
          )}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="text-micro text-ink-muted inline-flex cursor-pointer items-center gap-1.5 select-none">
          <input
            type="checkbox"
            checked={showHistorical}
            onChange={onToggleHistorical}
            className="accent-fire"
          />
          <span>{t('toggleHistorical')}</span>
        </label>
        <label className="text-micro text-ink-muted inline-flex cursor-pointer items-center gap-1.5 select-none">
          <input
            type="checkbox"
            checked={showLive}
            onChange={onToggleLive}
            className="accent-cyan"
          />
          <span>{t('toggleLive')}</span>
        </label>
      </div>

      <div className="tablet:h-[32rem] relative h-[26rem] w-full lg:h-[min(44rem,78vh)]">
        <NasaMap
          region="india"
          bases={SPOT_BASES}
          defaultBase="street"
          dock="right"
          fill
          points={points}
          from={-Infinity}
          to={Infinity}
          ageLegend={false}
          outlines={outlines}
          target={target}
          selected={selectedIndex >= 0 ? selectedIndex : null}
          onHover={handleHover}
          onPick={handlePick}
        >
          {hoveredEntry && tipStyle && (
            <div
              role="status"
              style={tipStyle}
              className="border-line bg-panel/95 text-micro pointer-events-none absolute z-20 rounded-md border px-2 py-1 font-mono shadow-sm"
            >
              {hoveredEntry.kind === 'spot' ? (
                <>
                  <p className="text-ink font-semibold tabular-nums">
                    {formatCoord(hoveredEntry.data.spot.lat, 'N', 'S')},{' '}
                    {formatCoord(hoveredEntry.data.spot.lon, 'E', 'W')}
                  </p>
                  <p className="text-ink-muted tabular-nums">
                    {hoveredEntry.data.count} yrs
                    {reliable && hoveredEntry.data.pct !== null
                      ? ` · ~${hoveredEntry.data.pct}%`
                      : ''}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-cyan font-semibold">FIRMS 72h</p>
                  <p className="text-ink-muted tabular-nums">
                    {formatCoord(hoveredEntry.data.lat, 'N', 'S')},{' '}
                    {formatCoord(hoveredEntry.data.lon, 'E', 'W')} ·{' '}
                    {hoveredEntry.data.frp.toFixed(1)} MW
                  </p>
                </>
              )}
            </div>
          )}
        </NasaMap>
      </div>

      {attribution && <p className="text-micro text-ink-subtle font-mono">{attribution}</p>}
    </div>
  );
}
