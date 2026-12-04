'use client';

import { useLocale, useTranslations } from 'next-intl';
import { ICON, Icon } from '@/components/ui/icon';
import {
  formatCoord,
  spotCellDimensionsKm,
  summarizeSpotHistory,
  type FireSpot,
  type LiveProximitySummary,
  type ResolvedSpotCalibration,
  type StateSpotsDataset,
} from '@/lib/workbench/fire-spots';

function reasonMessage(
  t: ReturnType<typeof useTranslations<'Spots'>>,
  reason: string | null,
): string {
  switch (reason) {
    case 'too_few_events':
      return t('reasonTooFew');
    case 'low_historical_capture':
      return t('reasonLowCapture');
    case 'non_monotonic':
      return t('reasonNonMonotonic');
    default:
      return t('reasonInsufficientCoverage');
  }
}

export function FireSpotsCard({
  spot,
  dataset,
  month,
  monthLabel,
  pentad,
  pentadLabel,
  calibration,
  liveSummary,
}: {
  spot: FireSpot;
  dataset: StateSpotsDataset;
  month: number;
  monthLabel: string;
  pentad: number | null;
  pentadLabel: string | null;
  calibration: ResolvedSpotCalibration;
  liveSummary: LiveProximitySummary;
}) {
  const t = useTranslations('Spots');
  const locale = useLocale();
  const monthFmt = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

  const history = summarizeSpotHistory(dataset, spot, month, pentad);
  const recentRecords = history.records.slice(0, 8);
  const dims = spotCellDimensionsKm(spot.lat);
  const windowLabel = pentadLabel ?? monthLabel;
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${spot.lat.toFixed(3)},${spot.lon.toFixed(3)}`;

  const formatDates = (dates: readonly string[]) =>
    dates
      .map((iso) => {
        const [yy, mm, dd] = iso.split('-').map(Number);
        return monthFmt.format(new Date(Date.UTC(yy!, mm! - 1, dd!)));
      })
      .join(', ');

  return (
    <aside className="border-line bg-panel flex flex-col justify-between gap-3 rounded-lg border p-3">
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="text-body-lg font-mono font-semibold tabular-nums">
              {formatCoord(spot.lat, 'N', 'S')}, {formatCoord(spot.lon, 'E', 'W')}
            </h3>
            {spot.district_name && (
              <p className="text-micro text-ink-muted">{spot.district_name}</p>
            )}
          </div>
          <span className="text-micro text-ink-subtle font-mono tabular-nums">
            {t('cellSize', {
              w: dims.widthKm.toFixed(2),
              h: dims.heightKm.toFixed(2),
            })}
          </span>
        </div>

        {calibration.reliable && calibration.pct !== null ? (
          <div className="border-line bg-canvas rounded-md border p-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-metric text-fire font-mono font-semibold tabular-nums">
                {t('aboutPct', { pct: calibration.pct })}
              </p>
              <span className="border-line bg-chip text-micro text-ink-subtle rounded-sm border px-1.5 py-0.5 font-mono">
                {t('modelTag', { model: calibration.model })}
              </span>
            </div>
            <p className="text-meta text-ink-muted">{t('chanceCaption', { window: monthLabel })}</p>
            <p className="text-micro text-ink-subtle mt-1 font-mono tabular-nums">
              {t('ciDetails', {
                low: calibration.ciLowPct ?? calibration.pct,
                high: calibration.ciHighPct ?? calibration.pct,
                n: calibration.nSpots,
              })}
            </p>
          </div>
        ) : (
          <div
            role="status"
            className="border-warn bg-raised flex items-start gap-2 rounded-md border p-2.5"
          >
            <Icon icon={ICON.alert} size="sm" className="text-warn mt-0.5 shrink-0" />
            <div className="flex flex-col gap-0.5">
              <p className="text-meta text-ink font-medium">{t('uncalibratedTitle')}</p>
              <p className="text-micro text-ink-muted">
                {reasonMessage(t, calibration.suppressReason)}
              </p>
            </div>
          </div>
        )}

        <div>
          <p className="text-meta text-ink font-medium">
            {t('burnedYears', {
              window: windowLabel,
              count: history.hitCount,
              total: history.verifiedYears,
            })}
          </p>
          {history.missingYears > 0 && (
            <p className="text-micro text-warn font-mono">
              {t('missingYearsNote', { missing: history.missingYears })}
            </p>
          )}
          <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 font-mono tabular-nums">
            {recentRecords.map((rec) => (
              <div key={rec.year} className="text-micro flex items-baseline justify-between gap-1">
                <dt className="text-ink-subtle">{rec.year}</dt>
                <dd
                  className={
                    rec.status === 'hit'
                      ? 'text-ink'
                      : rec.status === 'missing'
                        ? 'text-warn'
                        : 'text-ink-subtle'
                  }
                >
                  {rec.status === 'hit'
                    ? formatDates(rec.dates)
                    : rec.status === 'missing'
                      ? t('dataMissing')
                      : t('noFireSeen')}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="border-line bg-canvas flex flex-wrap items-center justify-between gap-2 rounded-md border px-2.5 py-2">
          <span className="text-micro text-ink-muted">{t('nearbyLiveLabel')}</span>
          <span className="text-micro font-mono tabular-nums">
            {liveSummary.status === 'key_missing' ? (
              <span className="text-warn">{t('liveKeyMissing')}</span>
            ) : liveSummary.status === 'unavailable' ? (
              <span className="text-warn">{t('liveUnavailable')}</span>
            ) : liveSummary.status === 'loading' ? (
              <span className="text-ink-subtle">{t('liveLoading')}</span>
            ) : liveSummary.nearby.length > 0 ? (
              <span className="text-cyan">
                {t('liveDetectionsSome', {
                  count: liveSummary.nearby.length,
                  km: liveSummary.nearby[0]!.distanceKm.toFixed(1),
                })}
              </span>
            ) : (
              <span className="text-ink-subtle">{t('liveDetectionsZero')}</span>
            )}
          </span>
        </div>
      </div>

      <div className="border-line flex flex-wrap items-center justify-between gap-2 border-t pt-2.5">
        <p className="text-micro text-ink-subtle">{t('notWarning')}</p>
        <a
          href={mapUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="border-line-strong text-micro text-ink hover:bg-chip inline-flex items-center gap-1 rounded-md border px-2 py-1 font-medium"
        >
          <span>{t('openMap')}</span>
          <Icon icon={ICON.external} size="xs" />
        </a>
      </div>
    </aside>
  );
}
