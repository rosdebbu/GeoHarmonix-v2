'use client';

import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { SectionHeading } from '@/components/ui/section-heading';
import type { RegionId } from '@/lib/calendar/types';
import { buildSensorHeadline } from '@/lib/workbench/sensor-lab';
import { ofTen, type TwoEyesDataset } from '@/lib/workbench/two-eyes';
import type { Calibration, MapPhysics, SensorLabData } from '@/lib/workbench/types';
import { GapBars } from './sensor-lab/gap-bars';
import { SensorDetail } from './sensor-lab/sensor-detail';
import { SensorScorecard } from './sensor-lab/sensor-scorecard';
import { TwoEyes } from './sensor-lab/two-eyes';

const DOT_INDICES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

type TwoEyesFetch =
  | { region: RegionId; status: 'ready'; data: TwoEyesDataset }
  | { region: RegionId; status: 'missing' };

/** Can we trust the two satellites? Same ground, both sensors, gap over time, and scorecard. */
export function SensorLab({
  region,
  year,
  dateWindow = null,
  onYear,
  lab,
  calibration,
  physics,
  regionLabel,
}: {
  region: RegionId;
  year: number;
  dateWindow?: string | null;
  onYear: (year: number) => void;
  lab: SensorLabData;
  calibration: Calibration;
  physics: MapPhysics;
  regionLabel: string;
}) {
  const t = useTranslations('Lab');
  const locale = useLocale();
  const fmt = useCallback(
    (n: number, digits = 0) =>
      new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(n),
    [locale],
  );

  const [loaded, setLoaded] = useState<TwoEyesFetch | null>(null);

  useEffect(() => {
    let live = true;
    fetch(`/two-eyes/${region}.json`)
      .then((res) => (res.ok ? (res.json() as Promise<TwoEyesDataset>) : null))
      .then((json) => {
        if (!live) return;
        if (json && typeof json === 'object') {
          setLoaded({ region, status: 'ready', data: json });
        } else {
          setLoaded({ region, status: 'missing' });
        }
      })
      .catch(() => {
        if (live) setLoaded({ region, status: 'missing' });
      });
    return () => {
      live = false;
    };
  }, [region]);

  const rows = lab.epochs;
  const row = rows.find((r) => r.year === year);
  const headline = buildSensorHeadline(row, year);
  const hasBothSensors = Boolean(row && row.modis > 0 && row.viirs > 0);

  const twoEyesStatus: 'loading' | 'missing' | 'ready' =
    loaded === null || loaded.region !== region ? 'loading' : loaded.status;
  const yearTwoEyes =
    loaded?.region === region && loaded.status === 'ready'
      ? (loaded.data[String(year)] ?? null)
      : null;
  const seenOfTen = yearTwoEyes ? ofTen(yearTwoEyes.viirsAlsoModis, yearTwoEyes.viirsPlaces) : null;

  const handleYearChange = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) => {
      onYear(Number(event.target.value));
    },
    [onYear],
  );

  const headlineText = (() => {
    if (hasBothSensors) {
      if (twoEyesStatus === 'loading') return t('twoEyesLoading', { year });
      if (twoEyesStatus === 'missing' || seenOfTen === null) {
        return t('twoEyesMissing', { year });
      }
      return t('headlineTwoEyes', { year, seen: fmt(seenOfTen) });
    }
    switch (headline.kind) {
      case 'modis_only':
        return t('headlineModisOnly', { year: headline.year, count: fmt(headline.modis) });
      case 'viirs_only':
        return t('headlineViirsOnly', { year: headline.year, count: fmt(headline.viirs) });
      case 'no_data':
        return t('headlineNoData', { year: headline.year });
      default:
        return t('headlineNoData', { year });
    }
  })();

  return (
    <section
      aria-labelledby="lab-title"
      className="mt-6 flex flex-col gap-3"
      data-testid="sensor-lab"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <SectionHeading
          id="lab-title"
          icon="S"
          title={t('simpleTitle')}
          subtitle={t('simpleQuestion', { region: regionLabel })}
        />
        <label className="flex items-center gap-2">
          <span className="text-meta text-ink-subtle font-mono tracking-widest uppercase">
            {t('year')}
          </span>
          <select
            value={year}
            onChange={handleYearChange}
            className="border-line-strong bg-canvas text-meta text-ink rounded-md border px-2 py-1 font-mono"
          >
            {rows
              .map((r) => r.year)
              .reverse()
              .map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
          </select>
        </label>
      </header>

      <div className="flex flex-col gap-2">
        <p
          className="text-display text-ink max-w-4xl leading-snug font-semibold"
          data-testid="sensor-lab-headline"
        >
          {headlineText}
        </p>

        {hasBothSensors && seenOfTen !== null && (
          <div
            role="img"
            aria-label={t('dotsAria', { seen: seenOfTen, total: 10 })}
            className="flex items-center gap-1.5"
          >
            {DOT_INDICES.map((dot) => (
              <span
                key={dot}
                aria-hidden="true"
                className={`size-3 rounded-full border ${
                  dot < seenOfTen ? 'border-amber bg-amber' : 'border-line-strong bg-raised'
                }`}
              />
            ))}
          </div>
        )}

        {hasBothSensors && row && (
          <p className="text-meta text-ink-muted font-mono">
            {row.viirs >= row.modis
              ? t('countsLine', {
                  modis: fmt(row.modis),
                  viirs: fmt(row.viirs),
                  ratio: fmt(row.viirs / row.modis, 1),
                })
              : t('countsLineEqual', {
                  modis: fmt(row.modis),
                  viirs: fmt(row.viirs),
                })}
          </p>
        )}

        {!hasBothSensors && headline.kind === 'modis_only' && (
          <p className="text-meta text-ink-muted">{t('noNewerReason', { year: headline.year })}</p>
        )}
      </div>

      {hasBothSensors ? (
        <div className="grid gap-2.5 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <TwoEyes
              region={region}
              year={year}
              dateWindow={dateWindow}
              yearData={yearTwoEyes}
              status={twoEyesStatus}
            />
          </div>
          <div className="lg:col-span-1">
            <SensorScorecard calibration={calibration} />
          </div>
        </div>
      ) : (
        <SensorScorecard calibration={calibration} />
      )}

      <GapBars rows={rows} year={year} onYear={onYear} />

      <p className="text-body text-ink-muted">{t('reasonSentence')}</p>

      <SensorDetail
        year={year}
        row={row}
        omission={lab.omission}
        calibration={calibration}
        physics={physics}
      />
    </section>
  );
}
