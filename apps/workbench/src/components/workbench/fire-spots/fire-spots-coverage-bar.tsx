'use client';

import { useTranslations } from 'next-intl';
import type { summarizeLiveProximity, summarizeMonthCoverage } from '@/lib/workbench/fire-spots';

/** One line: how many years of satellite history back this month, and how fresh the live feed is. */
export function FireSpotsCoverageBar({
  coverage,
  yearMin,
  yearMax,
  liveStatus,
  liveAgeMin,
}: {
  coverage: ReturnType<typeof summarizeMonthCoverage>;
  yearMin: number;
  yearMax: number;
  liveStatus: ReturnType<typeof summarizeLiveProximity>['status'];
  liveAgeMin: number | null;
}) {
  const t = useTranslations('Spots');
  const years = {
    verified: coverage.verifiedYears,
    total: coverage.totalYears,
    min: yearMin,
    max: yearMax,
  };
  return (
    <div className="border-line bg-panel text-micro text-ink-muted flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-1.5 font-mono tabular-nums">
      <span>
        {coverage.verifiedYears === coverage.totalYears
          ? t('coverageComplete', years)
          : coverage.verifiedYears > 0
            ? t('coveragePartial', years)
            : t('coverageNone', years)}
      </span>
      <span>
        {liveStatus === 'key_missing'
          ? t('liveHeaderMissingKey')
          : liveStatus === 'ok' && liveAgeMin !== null
            ? t('liveHeaderUpdated', { mins: liveAgeMin })
            : liveStatus === 'unavailable'
              ? t('liveHeaderUnavailable')
              : t('liveLoading')}
      </span>
    </div>
  );
}
