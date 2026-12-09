'use client';

import { useTranslations } from 'next-intl';

/** Switch between the hexagon forecast map and the 1 km spot drill-down (India only). */
export function ForecastViewToggle({
  active,
  onForecast,
  onSpots,
}: {
  active: 'forecast' | 'spots';
  onForecast: () => void;
  onSpots: () => void;
}) {
  const t = useTranslations('Spots');
  const cls = (on: boolean) =>
    `text-micro h-7 rounded-full px-3 ${on ? 'bg-seg text-ink font-semibold' : 'text-ink-subtle hover:text-ink font-medium'}`;
  return (
    <div
      role="group"
      aria-label={t('viewLabel')}
      className="border-line-strong/80 bg-panel inline-flex gap-0.5 rounded-full border p-0.5"
    >
      <button
        type="button"
        aria-pressed={active === 'forecast'}
        onClick={onForecast}
        className={cls(active === 'forecast')}
      >
        {t('viewForecast')}
      </button>
      <button
        type="button"
        aria-pressed={active === 'spots'}
        onClick={onSpots}
        className={cls(active === 'spots')}
      >
        {t('viewSpots')}
      </button>
    </div>
  );
}
