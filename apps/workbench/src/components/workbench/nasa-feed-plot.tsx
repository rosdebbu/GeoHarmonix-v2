'use client';

import { useCallback, useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { MAP_DATA } from '@/lib/workbench/map-data';
import { TINT, TINT_STYLE, ago, type Detection, type Sensor } from './nasa-feed-helpers';

const PLOT_BG_STYLE = { background: 'var(--map-ocean)' };

export type DotGroup = {
  sensor: Sensor;
  points: { d: Detection; x: number; y: number; ms: number }[];
};

export function FeedTooltip({
  hover,
  tip,
  upTo,
}: {
  hover: { sensor: Sensor; d: Detection } | null;
  tip: { x: number; y: number } | null;
  upTo: number;
}) {
  const t = useTranslations('Feed');
  const style = useMemo(
    () => (tip ? { left: tip.x + 12, top: Math.max(4, tip.y - 56) } : undefined),
    [tip],
  );
  if (!hover || !style) return null;
  return (
    <div
      role="tooltip"
      className="text-micro bg-panel text-ink border-line pointer-events-none absolute z-10 rounded-md border px-2.5 py-1.5 font-mono"
      style={style}
    >
      <p className="flex items-center gap-1.5 font-semibold">
        <span
          aria-hidden="true"
          className="size-2 rounded-sm"
          style={TINT_STYLE[hover.sensor.id]}
        />
        {hover.sensor.label}
      </p>
      <p>
        {hover.d.at.slice(0, 16).replace('T', ' ')} UTC {'\u00b7'}{' '}
        {ago(Date.parse(hover.d.at), upTo)} {t('agoSuffix')}
      </p>
      <p>
        {Math.abs(hover.d.lat).toFixed(3)}
        {'\u00b0'}
        {hover.d.lat >= 0 ? 'N' : 'S'} {Math.abs(hover.d.lon).toFixed(3)}
        {'\u00b0'}
        {hover.d.lon >= 0 ? 'E' : 'W'}
      </p>
      <p>{t('firePower', { mw: hover.d.frp })}</p>
    </div>
  );
}

export function FeedPlotSvg({
  data,
  windowed,
  upTo,
  span,
  fresh,
  cursor,
  onClearHover,
  onSelectDot,
}: {
  data: (typeof MAP_DATA.regions)[keyof typeof MAP_DATA.regions];
  windowed: DotGroup[];
  upTo: number;
  span: number;
  fresh: number;
  cursor: number | null;
  onClearHover: () => void;
  onSelectDot: (sensorId: string, d: Detection) => void;
}) {
  const t = useTranslations('Feed');
  const handleDotEnter = useCallback(
    (event: React.PointerEvent<SVGGElement>) => {
      const ds = event.currentTarget.dataset;
      if (!ds.sensor || !ds.at) return;
      onSelectDot(ds.sensor, {
        lat: Number(ds.lat),
        lon: Number(ds.lon),
        frp: Number(ds.frp),
        at: ds.at,
      });
    },
    [onSelectDot],
  );

  return (
    <svg
      viewBox={`0 0 ${MAP_DATA.width} ${MAP_DATA.height}`}
      role="img"
      aria-label={t('plotLabel')}
      className="fc-live-plot border-line w-full overflow-hidden rounded-md border"
      style={PLOT_BG_STYLE}
      onPointerLeave={onClearHover}
    >
      <path
        d={data.graticule}
        fill="none"
        stroke="var(--map-grat)"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
      {data.countries.map((country) => (
        <path
          key={`${country.id}-${country.d.length}-${country.d.slice(0, 16)}`}
          d={country.d}
          fill={country.focus ? 'var(--map-focus)' : 'var(--map-land)'}
        />
      ))}
      <path
        d={data.rivers}
        fill="none"
        stroke="var(--map-river)"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
      <path
        d={data.borders}
        fill="none"
        stroke="var(--map-border)"
        strokeWidth={0.8}
        vectorEffect="non-scaling-stroke"
      />
      <path
        d={data.coveragePath}
        fill="none"
        stroke="var(--amber)"
        strokeOpacity={0.6}
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
      {windowed.flatMap(({ sensor, points }) =>
        points.map((p) => {
          const age = Math.min(1, (upTo - p.ms) / span);
          const isNew = p.ms > fresh && fresh > 0 && cursor === null;
          return (
            <g
              key={`${sensor.id}-${p.d.at}-${p.d.lat}-${p.d.lon}`}
              data-sensor={sensor.id}
              data-at={p.d.at}
              data-lat={p.d.lat}
              data-lon={p.d.lon}
              data-frp={p.d.frp}
              onPointerEnter={handleDotEnter}
            >
              {isNew && (
                <circle cx={p.x} cy={p.y} r={6} fill="none" stroke="var(--text)" strokeWidth={1.2}>
                  <animate attributeName="r" values="4;14" dur="1.6s" repeatCount="indefinite" />
                  <animate
                    attributeName="opacity"
                    values="1;0"
                    dur="1.6s"
                    repeatCount="indefinite"
                  />
                </circle>
              )}
              <circle
                cx={p.x}
                cy={p.y}
                r={Math.min(9, 3 + Math.sqrt(p.d.frp) / 1.6)}
                fill={TINT[sensor.id]}
                fillOpacity={0.9 - 0.55 * age}
                stroke="var(--map-ocean)"
                strokeWidth={0.6}
              />
            </g>
          );
        }),
      )}
    </svg>
  );
}
