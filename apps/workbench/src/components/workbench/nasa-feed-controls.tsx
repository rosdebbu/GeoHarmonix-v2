'use client';

import { useCallback, type ChangeEvent, type MouseEvent } from 'react';
import { useTranslations } from 'next-intl';
import { SegmentedControl } from '@/components/ui/segmented-control';
import type { RegionId } from '@/lib/calendar/types';
import { SPEEDS, WINDOWS, type Detection, type Sensor } from './nasa-feed-helpers';

type ViewMode = 'nasa' | 'globe' | 'map';
type ScopeMode = 'region' | 'asia';

export function FeedControlsBar({
  region,
  view,
  hours,
  scope,
  speed,
  playing,
  cursor,
  now,
  span,
  upTo,
  keyMissing,
  count,
  capped,
  hover,
  onView,
  onHours,
  onScope,
  onSpeed,
  onTogglePlay,
  onLiveNow,
  onScrub,
}: {
  region: RegionId;
  view: ViewMode;
  hours: (typeof WINDOWS)[number];
  scope: ScopeMode;
  speed: (typeof SPEEDS)[number];
  playing: boolean;
  cursor: number | null;
  now: number;
  span: number;
  upTo: number;
  keyMissing: boolean;
  count: number;
  capped: boolean;
  hover: { sensor: Sensor; d: Detection } | null;
  onView: (view: ViewMode) => void;
  onHours: (hours: (typeof WINDOWS)[number]) => void;
  onScope: (scope: ScopeMode) => void;
  onSpeed: (speed: (typeof SPEEDS)[number]) => void;
  onTogglePlay: () => void;
  onLiveNow: () => void;
  onScrub: (value: number) => void;
}) {
  const t = useTranslations('Feed');
  const from = now - span;

  const handleHoursClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const value = Number(event.currentTarget.dataset.hours) as (typeof WINDOWS)[number];
      if (WINDOWS.includes(value)) onHours(value);
    },
    [onHours],
  );

  const handleSpeedClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const value = Number(event.currentTarget.dataset.speed) as (typeof SPEEDS)[number];
      if (SPEEDS.includes(value)) onSpeed(value);
    },
    [onSpeed],
  );

  const handleRangeChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      onScrub(Number(event.target.value));
    },
    [onScrub],
  );

  const viewOptions = [
    { value: 'nasa', label: t('viewNasa') },
    { value: 'globe', label: t('viewGlobe') },
    { value: 'map', label: t('viewMap') },
  ] as const;

  const scopeOptions = [
    { value: 'region', label: t('scopeRegion') },
    { value: 'asia', label: t('scopeAsia') },
  ] as const;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            label={t('view')}
            value={view}
            options={viewOptions}
            onChange={onView}
          />
          {region !== 'amazon' && view !== 'map' && (
            <SegmentedControl
              label={t('scope')}
              value={scope}
              options={scopeOptions}
              onChange={onScope}
            />
          )}
          <div
            role="group"
            aria-label={t('window')}
            className="border-line-strong inline-flex gap-0.5 rounded-md border p-0.5"
          >
            {WINDOWS.map((h) => (
              <button
                key={h}
                type="button"
                data-hours={h}
                aria-pressed={hours === h}
                onClick={handleHoursClick}
                className={`text-meta h-6 rounded-sm px-2 font-mono font-semibold ${
                  hours === h ? 'bg-seg text-ink' : 'text-ink-subtle hover:text-ink'
                }`}
              >
                {h}h
              </button>
            ))}
          </div>
          {view === 'globe' && (
            <div
              role="group"
              aria-label={t('speed')}
              className="border-line-strong inline-flex gap-0.5 rounded-md border p-0.5"
            >
              {SPEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  data-speed={s}
                  aria-pressed={speed === s}
                  onClick={handleSpeedClick}
                  className={`text-meta h-6 rounded-sm px-2 font-mono font-semibold ${
                    speed === s ? 'bg-seg text-ink' : 'text-ink-subtle hover:text-ink'
                  }`}
                >
                  {s}×
                </button>
              ))}
            </div>
          )}
        </div>
        <span className="text-micro text-ink-subtle font-mono tabular-nums">
          {hover
            ? `${hover.sensor.label} · ${hover.d.frp} MW · ${hover.d.lat.toFixed(2)}, ${hover.d.lon.toFixed(2)}`
            : keyMissing
              ? t('keyNotSet')
              : `${t('inView', { count })}${capped ? ' +' : ''}`}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onTogglePlay}
          className="border-line-strong text-micro text-ink hover:bg-chip h-6 rounded-md border px-2 font-mono font-semibold"
        >
          {playing ? t('stop') : t('replay')}
        </button>
        <input
          type="range"
          aria-label={t('scrub')}
          min={from}
          max={now}
          value={upTo}
          onChange={handleRangeChange}
          className="accent-fire min-w-32 flex-1"
        />
        {cursor !== null && (
          <button
            type="button"
            onClick={onLiveNow}
            className="border-line-strong text-micro text-ink hover:bg-chip h-6 rounded-md border px-2 font-mono"
          >
            {t('liveNow')}
          </button>
        )}
        <span className="text-micro text-ink-subtle font-mono tabular-nums">
          {new Date(upTo).toISOString().slice(11, 16)} UTC
        </span>
      </div>
    </div>
  );
}
