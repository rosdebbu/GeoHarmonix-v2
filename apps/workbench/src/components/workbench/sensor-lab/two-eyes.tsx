'use client';

import { useEffect, useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { formatEpochRange } from '@/lib/workbench/format';
import type { MapBaseId, MapOutline } from '@/lib/workbench/tile-sources';
import { footprintRectRing, type TwoEyesYear } from '@/lib/workbench/two-eyes';
import type { RegionId } from '@/lib/calendar/types';
import type { GlobePoint } from '../live-globe';
import { NasaMap } from '../nasa-map';

type SensorView = 'older' | 'newer' | 'both';

const TWO_EYES_BASES: readonly MapBaseId[] = ['satellite', 'street'];
const EMPTY_POINTS: GlobePoint[] = [];
const NOOP_HOVER = () => {};

function readFootprintTokens(): { amber: string; cyan: string } {
  if (typeof document === 'undefined') {
    return { amber: '#f5b23a', cyan: '#62d9f2' };
  }
  const style = getComputedStyle(document.documentElement);
  return {
    amber: style.getPropertyValue('--amber').trim() || '#f5b23a',
    cyan: style.getPropertyValue('--cyan').trim() || '#62d9f2',
  };
}

export function TwoEyes({
  region,
  year,
  dateWindow,
  yearData,
  status,
}: {
  region: RegionId;
  year: number;
  dateWindow: string | null;
  yearData: TwoEyesYear | null;
  status: 'loading' | 'missing' | 'ready';
}) {
  const t = useTranslations('Lab');
  const locale = useLocale();
  const fmt = (n: number) => new Intl.NumberFormat(locale).format(n);
  const [view, setView] = useState<SensorView>('both');
  // The map canvas needs real colour values, so read them again when the theme changes.
  const [tokens, setTokens] = useState(readFootprintTokens);

  useEffect(() => {
    const observer = new MutationObserver(() => setTokens(readFootprintTokens()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  const example = yearData?.example ?? null;

  const outlines = useMemo<MapOutline[]>(() => {
    if (!example) return [];
    const next: MapOutline[] = [];
    if ((view === 'older' || view === 'both') && example.modis.length > 0) {
      next.push({
        rings: example.modis.map(([lon, lat, scan, track]) =>
          footprintRectRing(lon, lat, scan, track),
        ),
        color: tokens.amber,
        lineWidth: 1.5,
      });
    }
    if ((view === 'newer' || view === 'both') && example.viirs.length > 0) {
      next.push({
        rings: example.viirs.map(([lon, lat, scan, track]) =>
          footprintRectRing(lon, lat, scan, track),
        ),
        color: tokens.cyan,
        lineWidth: 1.2,
      });
    }
    return next;
  }, [view, example, tokens]);

  const target = useMemo(
    () =>
      example
        ? {
            key: `${region}:${year}:${example.box.join(',')}`,
            box: example.box,
          }
        : null,
    [region, year, example],
  );

  const options = useMemo(
    () => [
      { value: 'older' as const, label: t('twoEyesOlder') },
      { value: 'newer' as const, label: t('twoEyesNewer') },
      { value: 'both' as const, label: t('twoEyesBoth') },
    ],
    [t],
  );

  if (status === 'loading') {
    return (
      <div className="border-line bg-panel text-meta text-ink-muted rounded-lg border p-3">
        {t('twoEyesLoading', { year })}
      </div>
    );
  }

  if (status === 'missing' || !yearData) {
    return (
      <div className="border-line bg-panel text-meta text-ink-muted rounded-lg border p-3">
        {t('twoEyesMissing', { year })}
      </div>
    );
  }

  if (!example) {
    return (
      <div className="border-line bg-panel text-meta text-ink-muted rounded-lg border p-3">
        {t('twoEyesNoBox', { year })}
      </div>
    );
  }

  const datesLabel = dateWindow ? `${formatEpochRange(dateWindow, locale)} ${year}` : null;

  return (
    <div className="border-line bg-panel flex flex-col gap-2.5 rounded-lg border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="text-body font-semibold">{t('twoEyesTitle')}</h3>
          <span className="text-micro text-ink-muted flex items-center gap-3 font-mono">
            <span className="inline-flex items-center gap-1">
              <span className="border-amber size-2.5 rounded-sm border-2" aria-hidden="true" />
              {t('twoEyesLegendOlder', { count: fmt(example.modis.length) })}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="border-cyan size-2.5 rounded-sm border-2" aria-hidden="true" />
              {t('twoEyesLegendNewer', { count: fmt(example.viirs.length) })}
            </span>
          </span>
        </div>
        <SegmentedControl
          label={t('twoEyesModeLabel')}
          value={view}
          options={options}
          onChange={setView}
        />
      </div>

      <div className="tablet:h-96 relative h-80 w-full">
        <NasaMap
          region={region}
          bases={TWO_EYES_BASES}
          defaultBase="satellite"
          ageLegend={false}
          points={EMPTY_POINTS}
          from={-Infinity}
          to={Infinity}
          outlines={outlines}
          target={target}
          onHover={NOOP_HOVER}
          fill
        />
      </div>

      <p className="text-micro text-ink-subtle leading-relaxed">
        {datesLabel
          ? t('twoEyesCaptionRule', { dates: datesLabel })
          : t('twoEyesCaptionRuleNoDates')}{' '}
        {t('twoEyesCaptionImagery', { year })}
      </p>
    </div>
  );
}
