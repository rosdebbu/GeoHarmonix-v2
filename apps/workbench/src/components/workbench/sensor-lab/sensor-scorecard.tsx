'use client';

import { useLocale, useTranslations } from 'next-intl';
import { ICON, Icon } from '@/components/ui/icon';
import { buildScorecardRows, type ScorecardStatus } from '@/lib/workbench/sensor-lab';
import type { Calibration } from '@/lib/workbench/types';

function StatusBadge({ status }: { status: ScorecardStatus }) {
  if (status === 'ok')
    return <Icon icon={ICON.checkCircle} size="sm" className="text-ok shrink-0" />;
  if (status === 'worse')
    return <Icon icon={ICON.xCircle} size="sm" className="text-bad shrink-0" />;
  return <Icon icon={ICON.minus} size="sm" className="text-ink-subtle shrink-0" />;
}

export function SensorScorecard({ calibration }: { calibration: Calibration }) {
  const t = useTranslations('Lab');
  const locale = useLocale();
  const fmt = (n: number, digits = 3) =>
    new Intl.NumberFormat(locale, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(n);

  const rows = buildScorecardRows(calibration);

  return (
    <div className="border-line bg-panel rounded-lg border p-3">
      <h3 className="text-body font-semibold">{t('scoreTitle')}</h3>
      <ul className="mt-2 flex flex-col gap-1.5">
        {rows.map((item) => {
          const text =
            item.id === 'r2'
              ? t(`scoreR2_${item.status}`)
              : item.id === 'ks'
                ? t(`scoreKs_${item.status}`)
                : t(`scoreHoldout_${item.status}`);
          const metric =
            item.id === 'r2'
              ? `R² ${fmt(item.before!, 3)} → ${fmt(item.after!, 3)}`
              : item.id === 'ks'
                ? `KS ${fmt(item.before!, 3)} → ${fmt(item.after!, 3)}`
                : `${fmt(calibration.holdout.gainMw, 2)} MW (${fmt(calibration.holdout.ciLowMw, 1)}..${fmt(calibration.holdout.ciHighMw, 1)})`;

          return (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-0.5">
              <span className="flex items-center gap-2">
                <StatusBadge status={item.status} />
                <span className="text-meta text-ink">{text}</span>
              </span>
              <span className="text-meta text-ink-muted font-mono tabular-nums">{metric}</span>
            </li>
          );
        })}
      </ul>
      <p className="text-micro text-ink-subtle mt-2">{t('scoreFitNote')}</p>
    </div>
  );
}
