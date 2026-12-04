'use client';

import { useCallback, type MouseEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { shadeLevel, type PlaceYearRow } from '@/lib/workbench/places';

const SQUARE_CLS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-raised text-ink-subtle border-line',
  1: 'bg-amber/25 text-ink border-amber/40',
  2: 'bg-amber/55 text-ink border-amber/70',
  3: 'bg-fire/80 text-canvas border-fire',
  4: 'bg-raw text-canvas border-raw',
};

export function YearSquares({
  rows,
  year,
  onYear,
}: {
  rows: readonly PlaceYearRow[];
  year: number;
  onYear: (year: number) => void;
}) {
  const t = useTranslations('Places');
  const locale = useLocale();
  const fmt = (n: number) => new Intl.NumberFormat(locale).format(n);

  const max = Math.max(...rows.map((r) => r.counted), 1);

  const handleClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const value = Number(event.currentTarget.dataset.year);
      if (Number.isFinite(value)) onYear(value);
    },
    [onYear],
  );

  return (
    <div className="border-line bg-panel flex flex-col gap-2 rounded-lg border p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-meta text-ink-muted font-medium">{t('yearsLabel')}</span>
        <span className="text-micro text-ink-subtle font-mono">
          {t('yearsActive', {
            active: rows.filter((r) => r.counted > 0).length,
            total: rows.length,
          })}
        </span>
      </div>
      <div role="group" aria-label={t('yearsLabel')} className="flex flex-wrap gap-1.5">
        {rows.map((row) => {
          const level = shadeLevel(row.counted, max);
          const active = row.year === year;
          return (
            <button
              key={row.year}
              type="button"
              data-year={row.year}
              aria-pressed={active}
              title={`${row.year}: ${fmt(row.counted)}`}
              onClick={handleClick}
              className={`text-micro flex min-w-11 flex-col items-center rounded-sm border px-1.5 py-1 font-mono transition-colors ${SQUARE_CLS[level]} ${
                active ? 'ring-cyan ring-2 ring-offset-1 ring-offset-transparent' : ''
              }`}
            >
              <span className="font-semibold tabular-nums">{String(row.year).slice(-2)}</span>
              <span className="tabular-nums opacity-80">
                {row.counted > 0 ? fmt(row.counted) : '0'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
