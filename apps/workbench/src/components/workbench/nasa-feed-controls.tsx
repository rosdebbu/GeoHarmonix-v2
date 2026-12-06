'use client';

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { REGION_DEFS } from '@/lib/workbench/regions';
import type { RegionId } from '@/lib/calendar/types';
import { SPEEDS, WINDOWS, type Detection, type Sensor } from './nasa-feed-helpers';

const SEGMENT = 'border-line-strong inline-flex items-center gap-0.5 rounded-md border p-0.5';
const segmentButton = (on: boolean) =>
  `text-micro h-6 rounded-sm px-2 font-semibold ${on ? 'bg-seg text-ink' : 'text-ink-subtle hover:text-ink'}`;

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
  view: 'nasa' | 'globe' | 'map';
  hours: (typeof WINDOWS)[number];
  scope: 'region' | 'asia';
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
  onView: (v: 'nasa' | 'globe' | 'map') => void;
  onHours: (h: (typeof WINDOWS)[number]) => void;
  onScope: (s: 'region' | 'asia') => void;
  onSpeed: (sp: (typeof SPEEDS)[number]) => void;
  onTogglePlay: () => void;
  onLiveNow: () => void;
  onScrub: (value: number) => void;
}) {
  const t = useTranslations('Feed');

  const handleViewClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const v = event.currentTarget.dataset.view as 'nasa' | 'globe' | 'map' | undefined;
      if (v) onView(v);
    },
    [onView],
  );
  const handleHoursClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const h = Number(event.currentTarget.dataset.hours) as (typeof WINDOWS)[number];
      if (h) onHours(h);
    },
    [onHours],
  );
  const handleScopeClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const sc = event.currentTarget.dataset.scope as 'region' | 'asia' | undefined;
      if (sc) onScope(sc);
    },
    [onScope],
  );
  const handleSpeedClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const sp = Number(event.currentTarget.dataset.speed) as (typeof SPEEDS)[number];
      if (sp) onSpeed(sp);
    },
    [onSpeed],
  );
  const handleScrub = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => onScrub(Number(event.target.value)),
    [onScrub],
  );

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div role="group" aria-label={t('view')} className={SEGMENT}>
          {(['nasa', 'globe', 'map'] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={view === value}
              data-view={value}
              onClick={handleViewClick}
              className={segmentButton(view === value)}
            >
              {t(value === 'nasa' ? 'viewNasa' : value === 'globe' ? 'viewGlobe' : 'viewMap')}
            </button>
          ))}
        </div>
        <div role="group" aria-label={t('window')} className={SEGMENT}>
          {WINDOWS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={hours === value}
              data-hours={value}
              onClick={handleHoursClick}
              className={`${segmentButton(hours === value)} font-mono`}
            >
              {value} h
            </button>
          ))}
        </div>
        <div role="group" aria-label={t('scope')} className={SEGMENT}>
          {(['region', 'asia'] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={scope === value}
              data-scope={value}
              onClick={handleScopeClick}
              className={segmentButton(scope === value)}
            >
              {t(value === 'region' ? 'scopeRegion' : 'scopeAsia')}
            </button>
          ))}
        </div>
        {view === 'globe' && (
          <div role="group" aria-label={t('speed')} className={SEGMENT}>
            <span className="text-micro text-ink-subtle px-1.5">{t('speed')}</span>
            {SPEEDS.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={speed === value}
                data-speed={value}
                onClick={handleSpeedClick}
                className={`${segmentButton(speed === value)} font-mono`}
              >
                {value}
                {'\u00d7'}
              </button>
            ))}
          </div>
        )}
        <div className="ml-auto flex items-center gap-2">
          <a
            href={
              scope === 'asia'
                ? 'https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@96.0,17.8,4.1z'
                : `https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@${REGION_DEFS[region].anchor[0]},${REGION_DEFS[region].anchor[1]},5.5z`
            }
            target="_blank"
            rel="noopener noreferrer"
            className="border-line-strong text-micro text-ink-muted hover:bg-chip hover:text-ink rounded-md border px-2.5 py-1"
          >
            {t('openFirms')} {'\u2197'}
          </a>
          <button
            type="button"
            onClick={onTogglePlay}
            className="border-line-strong text-micro text-ink-muted hover:bg-chip hover:text-ink rounded-md border px-2.5 py-1"
          >
            {playing ? t('stop') : t('replay')}
          </button>
          <button
            type="button"
            onClick={onLiveNow}
            aria-pressed={cursor === null}
            className={`text-micro rounded-md border px-2 py-1 font-mono ${cursor === null ? 'border-cyan text-ink' : 'border-line-strong text-ink-muted'}`}
          >
            {t('liveNow')}
          </button>
        </div>
      </div>
      <input
        type="range"
        aria-label={t('scrub')}
        min={now - span}
        max={now}
        step={60_000}
        value={cursor ?? now}
        onChange={handleScrub}
        className="w-full"
      />
      <div className="text-micro text-ink-subtle flex flex-wrap justify-between gap-x-3 gap-y-0.5 font-mono">
        <span>
          {keyMissing
            ? t('keyNotSet')
            : `${t('inView', { count })}${capped ? '+' : ''} \u00b7 ${new Date(upTo).toISOString().slice(5, 16).replace('T', ' ')} UTC`}
        </span>
        <span className="min-w-0 truncate">
          {hover
            ? `${hover.sensor.label} \u00b7 ${hover.d.lat.toFixed(3)}, ${hover.d.lon.toFixed(3)} \u00b7 ${hover.d.frp} MW`
            : t('hoverHint')}
        </span>
      </div>
    </>
  );
}
