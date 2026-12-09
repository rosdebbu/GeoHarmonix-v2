'use client';

import { useTranslations } from 'next-intl';
import { FORECAST_BANDS, FORECAST_PALETTE, type ForecastMeta } from '@/lib/workbench/forecast-grid';

export type CellReading = {
  lat: number;
  lon: number;
  outlook: number;
  said: number;
  burned: boolean;
};

const swatch = (i: number) => ({ backgroundColor: FORECAST_PALETTE[i] });
const pct = (n: number) => `${n.toFixed(n < 10 ? 1 : 0)}%`;

/** Legend, the hexagon under the pointer or click, and the held-out score card. */
export function ForecastCard({
  meta,
  regionLabel,
  mode,
  reading,
}: {
  meta: ForecastMeta;
  regionLabel: string;
  mode: 'outlook' | 'said' | 'actual';
  reading: CellReading | null;
}) {
  const t = useTranslations('Forecast');
  const card = meta.scoreCard[meta.scoreCard.length - 1];
  const label = (i: number) =>
    i === FORECAST_BANDS.length - 1
      ? `${FORECAST_BANDS[i]}%+`
      : `${FORECAST_BANDS[i]}–${FORECAST_BANDS[i + 1]}%`;

  return (
    <aside className="border-line bg-panel flex flex-col gap-3 rounded-lg border p-3">
      <div>
        <p className="text-meta text-ink-muted font-medium">
          {t('legendTitle', { region: regionLabel })}
        </p>
        <ul className="text-micro text-ink-muted mt-1.5 flex flex-wrap gap-x-3 gap-y-1 font-mono">
          {FORECAST_BANDS.map((_, i) => (
            <li key={label(i)} className="flex items-center gap-1">
              <span className="size-3 rounded-sm" style={swatch(i)} />
              {label(i)}
            </li>
          ))}
        </ul>
        <p className="text-micro text-ink-subtle mt-1">{t('underOne')}</p>
      </div>

      <div className="border-line bg-raised rounded-md border p-2.5">
        {reading ? (
          <>
            <p className="text-micro text-ink-subtle font-mono tabular-nums">
              {reading.lat.toFixed(3)}°, {reading.lon.toFixed(3)}°
            </p>
            <p className="text-display text-ink font-semibold tabular-nums">
              {pct(reading.outlook)}
            </p>
            <p className="text-micro text-ink-muted">{t('outlookCaption')}</p>
            {mode !== 'outlook' && (
              <p className="text-meta text-ink-muted mt-1.5">
                {t('replayLine', { year: meta.replayYear, said: pct(reading.said) })}{' '}
                <span className={reading.burned ? 'text-fire font-semibold' : ''}>
                  {reading.burned ? t('burned') : t('noFire')}
                </span>
              </p>
            )}
          </>
        ) : (
          <p className="text-meta text-ink-muted">{t('hoverHint')}</p>
        )}
      </div>

      {card && (
        <div>
          <p className="text-meta text-ink font-medium">{t('scoreTitle', { year: card.year })}</p>
          <p className="text-micro text-ink-muted mt-0.5">
            {t('scoreSkill', { skill: card.skill.toFixed(2) })} ·{' '}
            {t('scoreFinds', { times: Math.round(card.pr_auc / Math.max(card.random, 1e-6)) })}
          </p>
          <table className="text-micro mt-1.5 w-full font-mono tabular-nums">
            <thead>
              <tr className="text-ink-subtle text-left">
                <th className="font-normal">{t('colSaid')}</th>
                <th className="font-normal">{t('colAvg')}</th>
                <th className="font-normal">{t('colBurned')}</th>
              </tr>
            </thead>
            <tbody>
              {card.bands.map((b) => (
                <tr key={b.lo} className="text-ink-muted">
                  <td>
                    {Math.round(b.lo * 100)}–{Math.round(b.hi * 100)}%
                  </td>
                  <td>{pct(b.said * 100)}</td>
                  <td>{pct(b.burned * 100)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-micro text-ink-subtle">
        {t('note', { from: meta.years[0], to: meta.years[1] })}
      </p>
    </aside>
  );
}
