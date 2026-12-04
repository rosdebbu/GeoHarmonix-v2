'use client';

import { useCallback, useMemo, type MouseEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { LabEpoch } from '@/lib/workbench/types';

export function GapBars({
  rows,
  year,
  onYear,
}: {
  rows: readonly LabEpoch[];
  year: number;
  onYear: (year: number) => void;
}) {
  const t = useTranslations('Lab');
  const locale = useLocale();
  const fmt = (n: number, digits = 1) =>
    new Intl.NumberFormat(locale, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(n);

  const bars = useMemo(() => {
    const both = rows.filter((r) => r.modis > 0 && r.viirs > 0);
    const maxRatio = Math.max(...both.map((r) => r.viirs / r.modis), 1);
    return both.map((r) => {
      const ratio = r.viirs / r.modis;
      const height = `${Math.max(6, Math.round((ratio / maxRatio) * 100))}%`;
      return { year: r.year, ratio, style: { height } };
    });
  }, [rows]);

  const handleClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const value = Number(event.currentTarget.dataset.year);
      if (Number.isFinite(value)) onYear(value);
    },
    [onYear],
  );

  if (bars.length === 0) return null;

  return (
    <div className="border-line bg-panel flex flex-col gap-2 rounded-lg border p-3">
      <div>
        <h3 className="text-body font-semibold">{t('gapTitle')}</h3>
        <p className="text-meta text-ink-subtle">{t('gapSub')}</p>
      </div>

      <div className="overflow-x-auto pb-1">
        <div role="group" aria-label={t('gapTitle')} className="flex min-w-max items-end gap-1.5">
          {bars.map((r) => {
            const active = r.year === year;
            const ratioText = `${fmt(r.ratio, 1)}×`;

            return (
              <button
                key={r.year}
                type="button"
                data-year={r.year}
                aria-pressed={active}
                aria-label={t('gapBarAria', { year: r.year, ratio: fmt(r.ratio, 1) })}
                onClick={handleClick}
                className={`flex min-w-11 flex-col items-center gap-1 rounded-md border px-1.5 py-1.5 transition-colors ${
                  active
                    ? 'border-cyan bg-seg text-ink'
                    : 'border-line bg-canvas text-ink-muted hover:border-line-strong hover:text-ink'
                }`}
              >
                <span className="text-micro font-mono font-semibold tabular-nums">{ratioText}</span>
                <span className="flex h-24 w-6 items-end justify-center" aria-hidden="true">
                  <span
                    className={`w-full rounded-t-sm transition-colors ${
                      active ? 'bg-cyan' : 'bg-cyan/45'
                    }`}
                    style={r.style}
                  />
                </span>
                <span className="text-micro font-mono tabular-nums">{r.year}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
