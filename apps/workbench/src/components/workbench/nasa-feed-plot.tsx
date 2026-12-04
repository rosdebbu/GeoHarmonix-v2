'use client';

import { useCallback, useMemo, type CSSProperties, type MouseEvent } from 'react';
import { useTranslations } from 'next-intl';
import { MAP_DATA, type MapRegion } from '@/lib/workbench/map-data';
import { TINT, ago, type Detection, type Sensor } from './nasa-feed-helpers';

type PlottedPoint = { d: Detection; x: number; y: number; ms: number };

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
  data: MapRegion;
  windowed: { sensor: Sensor; points: PlottedPoint[] }[];
  upTo: number;
  span: number;
  fresh: number;
  cursor: number | null;
  onClearHover: () => void;
  onSelectDot: (sensorId: string, d: Detection) => void;
}) {
  const t = useTranslations('Feed');

  const handleDotClick = useCallback(
    (event: MouseEvent<SVGCircleElement>) => {
      event.stopPropagation();
      const sensorId = event.currentTarget.dataset.sensorId;
      const index = Number(event.currentTarget.dataset.pointIndex);
      const group = windowed.find((item) => item.sensor.id === sensorId);
      const pt = group?.points[index];
      if (sensorId && pt) onSelectDot(sensorId, pt.d);
    },
    [windowed, onSelectDot],
  );

  return (
    <div className="border-line bg-canvas relative overflow-hidden rounded-md border">
      <svg
        viewBox={`0 0 ${MAP_DATA.width} ${MAP_DATA.height}`}
        role="img"
        aria-label={t('plotLabel')}
        onClick={onClearHover}
        className="fc-live-view block w-full"
      >
        <path d={data.landPath} fill="var(--raised)" stroke="var(--line)" strokeWidth={0.8} />
        <path d={data.borders} fill="none" stroke="var(--line-strong)" strokeWidth={0.7} />
        <path
          d={data.queryBoxPath}
          fill="none"
          stroke="var(--text-subtle)"
          strokeWidth={0.8}
          strokeDasharray="4 3"
        />
        {windowed.map(({ sensor, points }) => {
          const fill = TINT[sensor.id] ?? 'var(--fire)';
          return points.map((pt, index) => {
            const age = Math.max(0, upTo - pt.ms);
            const opacity = Math.max(0.25, 1 - (age / Math.max(span, 1)) * 0.7);
            const isFresh = fresh > 0 && pt.ms > fresh && cursor === null;
            return (
              <circle
                key={`${sensor.id}-${pt.d.at}-${pt.d.lat}-${pt.d.lon}`}
                cx={pt.x}
                cy={pt.y}
                r={isFresh ? 4.5 : 2.8}
                fill={fill}
                fillOpacity={opacity}
                stroke={isFresh ? 'var(--text)' : 'none'}
                strokeWidth={isFresh ? 1 : 0}
                data-sensor-id={sensor.id}
                data-point-index={index}
                onClick={handleDotClick}
                className="cursor-pointer"
              />
            );
          });
        })}
      </svg>
    </div>
  );
}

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
  const style = useMemo<CSSProperties | undefined>(
    () =>
      tip
        ? {
            left: Math.min(tip.x + 12, 520),
            top: Math.max(8, tip.y - 12),
          }
        : undefined,
    [tip],
  );
  if (!hover || !tip || !style) return null;
  return (
    <div
      role="status"
      style={style}
      className="border-line bg-panel text-micro pointer-events-none absolute z-20 rounded-md border px-2 py-1 font-mono shadow-sm"
    >
      <p className="font-semibold">{hover.sensor.label}</p>
      <p className="text-ink-muted">
        {t('firePower', { mw: Math.round(hover.d.frp) })} · {ago(Date.parse(hover.d.at), upTo)}{' '}
        {t('agoSuffix')}
      </p>
      <p className="text-ink-subtle">
        {hover.d.lat.toFixed(3)}, {hover.d.lon.toFixed(3)} · {hover.d.at.slice(11, 16)} UTC
      </p>
    </div>
  );
}
