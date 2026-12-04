'use client';

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';
import {
  DOT_STYLE,
  PASS_OK_STYLE,
  TINT_STYLE,
  ago,
  dur,
  isSensorCapped,
  sensorState,
  type Detection,
  type Sensor,
} from './nasa-feed-helpers';

export type StatRow = { sensor: Sensor; count: number; mw: number; capped: boolean };
export type PassEntry = {
  craft: { id: string; label: string; sensor: string };
  pass: {
    inside: boolean;
    startMs: number | null;
    endMs: number | null;
    peakMs: number | null;
  } | null;
};

export function FeedSensorList({
  sensors,
  hidden,
  keyMissing,
  now,
  onToggle,
}: {
  sensors: Sensor[];
  hidden: Set<string>;
  keyMissing: boolean;
  now: number;
  onToggle: (id: string) => void;
}) {
  const t = useTranslations('Feed');
  const handleToggle = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const id = event.currentTarget.dataset.sensorId;
      if (id) onToggle(id);
    },
    [onToggle],
  );

  return (
    <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 xl:grid-cols-1">
      {sensors.map((sensor) => {
        const s = sensorState(sensor, now);
        const off = hidden.has(sensor.id);
        const capped = isSensorCapped(sensor);
        return (
          <li key={sensor.id}>
            <button
              type="button"
              aria-pressed={!off}
              data-sensor-id={sensor.id}
              onClick={handleToggle}
              className={`border-line hover:bg-chip w-full rounded-md border px-2.5 py-1.5 text-left ${off ? 'opacity-50' : ''}`}
            >
              <span className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full"
                  style={DOT_STYLE[s]}
                />
                <span className="text-meta min-w-0 flex-1 truncate font-semibold">
                  {sensor.label}
                </span>
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-sm"
                  style={TINT_STYLE[sensor.id]}
                />
              </span>
              <span className="text-micro text-ink block font-mono">
                {keyMissing
                  ? t('keyNotSet')
                  : sensor.latest
                    ? t('seen', { ago: ago(Date.parse(sensor.latest), now) })
                    : sensor.error
                      ? t('unreachable')
                      : t('empty')}
              </span>
              {!keyMissing && (
                <span className="text-micro text-ink-subtle block font-mono">
                  {sensor.latest ? `${sensor.latest.slice(11, 16)} UTC \u00b7 ` : ''}
                  {t(`status.${s}`)}
                  {capped ? ` \u00b7 ${t('capped')}` : ''}
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function FeedStatsCard({
  hours,
  keyMissing,
  stats,
  upTo,
}: {
  hours: number;
  keyMissing: boolean;
  stats: {
    rows: StatRow[];
    top: { sensor: Sensor; d: Detection } | null;
    count: number;
    mw: number;
    capped: boolean;
  };
  upTo: number;
}) {
  const t = useTranslations('Feed');
  return (
    <aside aria-label={t('statsTitle', { hours })} className="border-line rounded-md border p-2.5">
      <h3 className="text-micro text-ink-subtle mb-1.5 font-mono tracking-widest uppercase">
        {t('statsTitle', { hours })}
      </h3>
      {stats.rows.map((row) => (
        <div key={row.sensor.id} className="text-micro flex items-center gap-1.5 py-0.5 font-mono">
          <span
            aria-hidden="true"
            className="size-2 shrink-0 rounded-sm"
            style={TINT_STYLE[row.sensor.id]}
          />
          <span className="min-w-0 flex-1 truncate">{row.sensor.label}</span>
          <span className="tabular-nums">
            {keyMissing ? '\u2014' : `${row.count.toLocaleString()}${row.capped ? '+' : ''}`}
          </span>
          <span className="text-ink-subtle w-16 text-right tabular-nums">
            {keyMissing ? '\u2014' : `${Math.round(row.mw)} MW`}
          </span>
        </div>
      ))}
      <div className="text-micro border-line mt-1.5 flex justify-between border-t pt-1.5 font-mono font-semibold">
        <span>{t('statsTotal')}</span>
        <span className="tabular-nums">
          {keyMissing
            ? '\u2014'
            : `${stats.count.toLocaleString()}${stats.capped ? '+' : ''} \u00b7 ${Math.round(stats.mw)} MW`}
        </span>
      </div>
      {stats.capped && !keyMissing && <p className="text-micro text-warn mt-1">{t('capped')}</p>}
      {stats.top && !keyMissing && (
        <p className="text-micro text-ink-muted mt-1.5">
          {t('statsTop', {
            mw: stats.top.d.frp,
            lat: stats.top.d.lat.toFixed(2),
            lon: stats.top.d.lon.toFixed(2),
            ago: ago(Date.parse(stats.top.d.at), upTo),
          })}
        </p>
      )}
    </aside>
  );
}

export function FeedPassCard({ passes, now }: { passes: PassEntry[]; now: number }) {
  const t = useTranslations('Feed');
  return (
    <aside aria-label={t('passTitle')} className="border-line rounded-md border p-2.5">
      <h3 className="text-micro text-ink-subtle mb-1.5 font-mono tracking-widest uppercase">
        {t('passTitle')}
      </h3>
      {passes.map(({ craft, pass }) => (
        <div key={craft.id} className="text-micro flex items-start gap-1.5 py-0.5 font-mono">
          <span
            aria-hidden="true"
            className={`mt-1 size-2 shrink-0 rounded-full ${pass?.inside ? 'animate-pulse' : ''}`}
            style={pass?.inside ? PASS_OK_STYLE : TINT_STYLE[craft.sensor]}
          />
          <span className="min-w-0">
            <span className="font-semibold">{craft.label}</span>{' '}
            <span className="text-ink-muted">
              {!pass
                ? t('passNone')
                : pass.inside
                  ? t('passNow', { in: dur((pass.endMs ?? now) - now) })
                  : t('passNext', {
                      in: dur((pass.startMs ?? now) - now),
                      at: new Date(pass.peakMs ?? now).toISOString().slice(11, 16),
                    })}
            </span>
          </span>
        </div>
      ))}
    </aside>
  );
}
