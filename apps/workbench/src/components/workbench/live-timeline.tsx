'use client';

import { useCallback, useMemo, useState, type ReactElement } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  Bar,
  BarChart,
  BarStack,
  CartesianGrid,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';
import { SegmentedControl } from '@/components/ui/segmented-control';
import type { Elements } from '@/lib/live-orbits';
import { formatCompact, formatCount } from '@/lib/workbench/format';
import {
  hourlyRows,
  overheadWindows,
  type HourRow,
  type Metric,
} from '@/lib/workbench/live-series';

const HOUR = 3_600_000;
const chartMargin = { top: 8, right: 4, bottom: 0, left: 0 } as const;
const tickStyle = { fill: 'var(--text-subtle)', fontSize: 10, fontFamily: 'var(--font-mono)' };
const axisLineStyle = { stroke: 'var(--line)' };
const cursorStyle = { fill: 'var(--line)', fillOpacity: 0.5 };
const barRadius: [number, number, number, number] = [2, 2, 0, 0];

/** "14:00", or "11-15" at midnight, so a 72 h axis still says which day it is. */
const hourTick = (ms: number) => {
  const iso = new Date(ms).toISOString();
  return iso.slice(11, 13) === '00' ? iso.slice(5, 10) : iso.slice(11, 16);
};
const stamp = (ms: number) => new Date(ms).toISOString().slice(5, 16).replace('T', ' ');

export type TimelineSensor = { id: string; label: string; color: string };
export type TimelineCraft = { label: string; el: Elements; swathKm: number };

function Swatch({ color }: { color: string }) {
  return (
    <svg aria-hidden="true" className="size-2 shrink-0 rounded-sm">
      <rect width="100%" height="100%" fill={color} />
    </svg>
  );
}

function HourTooltip({
  active,
  payload,
  sensors,
  format,
}: Partial<TooltipContentProps<number, string>> & {
  sensors: TimelineSensor[];
  format: (value: number) => string;
}) {
  const t = useTranslations('Feed');
  const row = payload?.[0]?.payload as HourRow | undefined;
  if (!active || !row) return null;
  return (
    <div className="border-line bg-panel text-micro rounded-md border px-2 py-1.5 font-mono">
      <p className="font-semibold">
        {stamp(row.start)}–{new Date(row.start + HOUR).toISOString().slice(11, 16)} UTC
      </p>
      {sensors.map((sensor) =>
        row.values[sensor.id] ? (
          <p key={sensor.id} className="flex items-center gap-1.5">
            <Swatch color={sensor.color} />
            <span className="flex-1">{sensor.label}</span>
            <span className="pl-3 tabular-nums">{format(row.values[sensor.id]!)}</span>
          </p>
        ) : null,
      )}
      <p className="border-line mt-1 flex justify-between gap-3 border-t pt-1 font-semibold">
        <span>{t('statsTotal')}</span>
        <span className="tabular-nums">{format(row.total)}</span>
      </p>
      <p className="text-ink-muted">
        {row.overhead.length
          ? t('chart.overhead', { names: row.overhead.join(', ') })
          : t('chart.noPass')}
      </p>
    </div>
  );
}

/** Detections (or fire power) per hour, stacked by satellite, over the same window as the map above. */
export function LiveTimeline({
  items,
  from,
  to,
  now,
  sensors,
  crafts,
  lon,
  lat,
  heldFrom,
  unavailable,
}: {
  items: Parameters<typeof hourlyRows>[0];
  from: number;
  to: number;
  now: number;
  /** The satellites switched on, in stacking order. */
  sensors: TimelineSensor[];
  crafts: TimelineCraft[];
  lon: number;
  lat: number;
  /** Data older than this is incomplete or was never fetched. */
  heldFrom: number;
  unavailable: 'noKey' | 'unreachable' | 'allOff' | null;
}) {
  const t = useTranslations('Feed');
  const locale = useLocale();
  const [metric, setMetric] = useState<Metric>('count');

  const options = useMemo(
    () => [
      { value: 'count' as const, label: t('chart.byCount') },
      { value: 'mw' as const, label: t('chart.byPower') },
    ],
    [t],
  );

  // Orbit maths is the slow part, so cover the whole slider range once and let replay reuse it.
  const reach = Math.round((to - from) / HOUR) * 2 * HOUR;
  const passes = useMemo(
    () =>
      crafts.flatMap((c) => overheadWindows(c.el, c.label, lon, lat, now - reach, now, c.swathKm)),
    [crafts, lon, lat, now, reach],
  );
  const rows = useMemo(
    () => hourlyRows(items, from, to, metric, passes),
    [items, from, to, metric, passes],
  );

  // Fixed tick hours, so midnight (shown as the date) is never the label that gets dropped.
  const ticks = useMemo(() => {
    const step = rows.length <= 7 ? 1 : rows.length <= 25 ? 6 : 12;
    return rows.filter((row) => (row.start / HOUR) % step === 0).map((row) => row.start);
  }, [rows]);

  const format = useCallback(
    (value: number) =>
      metric === 'count'
        ? formatCount(value, locale)
        : `${formatCount(Math.round(value), locale)} MW`,
    [metric, locale],
  );
  const yTick = useCallback((value: number) => formatCompact(value, locale), [locale]);
  const tooltip = useMemo(
    () => (<HourTooltip sensors={sensors} format={format} />) as ReactElement,
    [sensors, format],
  );

  const empty = rows.every((row) => row.total === 0);

  return (
    <figure
      aria-labelledby="live-timeline-title"
      className="border-line rounded-md border p-2.5"
      data-testid="live-timeline"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3
          id="live-timeline-title"
          className="text-micro text-ink-subtle font-mono tracking-widest uppercase"
        >
          {t('chart.title')}
        </h3>
        <SegmentedControl
          label={t('chart.metric')}
          value={metric}
          options={options}
          onChange={setMetric}
        />
      </div>

      {unavailable ? (
        <p className="text-meta text-ink-muted py-6 text-center" role="status">
          {t(`chart.${unavailable}`)}
        </p>
      ) : (
        <>
          <ul className="text-micro text-ink-muted mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
            {sensors.map((sensor) => (
              <li key={sensor.id} className="flex items-center gap-1.5">
                <Swatch color={sensor.color} />
                {sensor.label}
              </li>
            ))}
            <li className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="bg-chip border-line-strong size-2.5 shrink-0 border"
              />
              {t('chart.shaded')}
            </li>
          </ul>
          {empty && <p className="text-micro text-ink mt-1">{t('chart.none')}</p>}
          <div className="mt-1 h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} margin={chartMargin} barCategoryGap={1}>
                <CartesianGrid vertical={false} stroke="var(--line)" />
                {rows.map((row) =>
                  row.overhead.length ? (
                    <ReferenceArea
                      key={row.start}
                      x1={row.start}
                      x2={row.start}
                      fill="var(--chip)"
                      fillOpacity={1}
                    />
                  ) : null,
                )}
                <XAxis
                  dataKey="start"
                  ticks={ticks}
                  tickFormatter={hourTick}
                  tick={tickStyle}
                  tickLine={false}
                  axisLine={axisLineStyle}
                  minTickGap={4}
                />
                <YAxis
                  width={36}
                  allowDecimals={false}
                  tickFormatter={yTick}
                  tick={tickStyle}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip content={tooltip} cursor={cursorStyle} isAnimationActive={false} />
                <BarStack radius={barRadius}>
                  {sensors.map((sensor) => (
                    <Bar
                      key={sensor.id}
                      dataKey={`values.${sensor.id}`}
                      stackId="satellites"
                      fill={sensor.color}
                      stroke="var(--panel)"
                      strokeWidth={0.5}
                      maxBarSize={24}
                      isAnimationActive={false}
                    />
                  ))}
                </BarStack>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <details className="text-micro mt-1">
            <summary className="text-ink-muted hover:text-ink cursor-pointer">
              {t('chart.table')}
            </summary>
            <div className="mt-1 max-h-48 overflow-auto">
              <table className="w-full font-mono tabular-nums">
                <thead>
                  <tr className="text-ink-subtle text-right">
                    <th scope="col" className="text-left font-normal">
                      {t('chart.hour')}
                    </th>
                    {sensors.map((sensor) => (
                      <th key={sensor.id} scope="col" className="pl-2 font-normal">
                        {sensor.label}
                      </th>
                    ))}
                    <th scope="col" className="pl-2 font-normal">
                      {t('statsTotal')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows
                    .filter((row) => row.total > 0)
                    .map((row) => (
                      <tr key={row.start} className="border-line border-t text-right">
                        <th scope="row" className="text-left font-normal">
                          {stamp(row.start)}
                        </th>
                        {sensors.map((sensor) => (
                          <td key={sensor.id} className="pl-2">
                            {format(row.values[sensor.id] ?? 0)}
                          </td>
                        ))}
                        <td className="pl-2">{format(row.total)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}

      <figcaption className="text-micro text-ink-subtle mt-1.5">
        {t('chart.note')}
        {!unavailable && from < heldFrom - 60_000 && (
          <span className="text-warn block">
            {t('chart.incomplete', { time: stamp(heldFrom) })}
          </span>
        )}
      </figcaption>
    </figure>
  );
}
