'use client';

import { useLocale, useTranslations } from 'next-intl';
import { formatDecimal, formatPercent } from '@/lib/workbench/format';
import type { AnnualSeries, Calibration } from '@/lib/workbench/types';

export function ConclusionStrip({
  series,
  calibration,
  measured,
  total,
}: {
  series: AnnualSeries;
  calibration: Calibration;
  measured: number;
  total: number;
}) {
  const t = useTranslations('Conclusion');
  const locale = useLocale();
  const rawPct = formatPercent(series.rawGrowthPct, locale);
  const trendPct = formatPercent(series.trendPct, locale, 1);
  const ksBefore = formatDecimal(calibration.ksBefore, locale, 4);
  const ksAfter = formatDecimal(calibration.ksAfter, locale, 4);

  return (
    <div
      className="border-line/80 bg-panel/80 mb-2.5 flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 backdrop-blur-md"
      data-testid="conclusion-strip"
    >
      <span className="text-micro text-ink-subtle inline-flex items-center gap-1.5 font-mono tracking-widest uppercase">
        <span
          aria-hidden="true"
          className="bg-cyan size-1.5 rounded-full shadow-[0_0_6px_var(--cyan)]"
        />
        {t('label')}
      </span>

      <span className="border-raw/30 bg-raw/10 text-micro text-raw inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono font-medium">
        Raw {series.growthWindow[0]}
        {'–'}
        {series.growthWindow[1]}: {rawPct}
      </span>

      <span className="border-cyan/30 bg-cyan/10 text-micro text-cyan inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono font-medium">
        Harmonized: {trendPct}/yr
      </span>

      <span className="border-ok/30 bg-ok/10 text-micro text-ok inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono font-medium">
        KS {ksBefore} {'→'} {ksAfter}
      </span>

      <span className="text-micro text-ink-muted ml-auto font-mono">
        {measured} / {total} yrs measured
      </span>
    </div>
  );
}
