'use client';

import { useCallback, useState, type MouseEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ICON, Icon } from '@/components/ui/icon';
import { axis } from '@/lib/workbench/chart';
import type { Calibration, LabEpoch, MapPhysics, Omission } from '@/lib/workbench/types';

const W = 420;
const H = 190;
const LEFT = 40;
const TOP = 10;
const BOTTOM = 22;
const PLOT_H = H - TOP - BOTTOM;
const PLOT_W = W - LEFT - 12;
const GRID = { stroke: 'var(--line-strong)', strokeDasharray: '3 3', strokeWidth: 1 } as const;
const TICK = { fontSize: 11, fill: 'var(--text-subtle)', fontFamily: 'var(--font-mono)' } as const;
const PANEL = 'border-line bg-panel rounded-lg border p-3';

export function SensorDetail({
  year,
  row,
  omission,
  calibration,
  physics,
}: {
  year: number;
  row: LabEpoch | undefined;
  omission: Omission | null;
  calibration: Calibration;
  physics: MapPhysics;
}) {
  const t = useTranslations('Lab');
  const locale = useLocale();
  const fmt = (n: number, digits = 0) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(n);

  const [pickHeld, setPickHeld] = useState<string | null>(null);
  const heldYears = omission ? Object.keys(omission.before).sort() : [];
  const heldMax = axis(Math.max(...heldYears.map((y) => omission!.before[y] ?? 0), 1.2));
  const hy = (v: number) => TOP + PLOT_H - (v / heldMax.top) * PLOT_H;
  const hw = PLOT_W / Math.max(heldYears.length, 1);

  const handleHeldClick = useCallback((event: MouseEvent<SVGRectElement>) => {
    const y = event.currentTarget.dataset.year;
    if (y) setPickHeld(y);
  }, []);

  const crosses = calibration.holdout.ciLowMw <= 0 && calibration.holdout.ciHighMw >= 0;
  const cards: [string, string, string][] = [
    [t('kpiModis', { year }), row ? fmt(row.modis) : '—', t('kpiWindow')],
    [
      t('kpiViirs', { year }),
      row && row.viirs > 0 ? fmt(row.viirs) : '—',
      row && row.viirs > 0 ? t('kpiWindow') : t('kpiNoViirs'),
    ],
    [
      t('kpiRatio'),
      row && row.viirs > 0 && row.modis > 0 ? `${fmt(row.viirs / row.modis, 1)}×` : '—',
      t('kpiRatioSub'),
    ],
    [
      t('kpiPixel'),
      `${fmt(physics.ratio, 0)}×`,
      t('kpiPixelSub', { edge: fmt(physics.modisEdge, 2), nadir: fmt(physics.viirsNadir, 2) }),
    ],
    [t('kpiSza'), row ? `${fmt(row.szaPct, 1)}%` : '—', t('kpiSzaSub')],
    [t('kpiSaa'), row ? fmt(row.saa) : '—', t('kpiSaaSub')],
  ];

  return (
    <details className="border-line bg-panel rounded-lg border">
      <summary className="text-meta text-ink-muted hover:text-ink flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 font-medium">
        <span>{t('techDetail')}</span>
        <Icon icon={ICON.chevron} size="sm" className="text-ink-subtle shrink-0" />
      </summary>
      <div className="border-line flex flex-col gap-3 border-t p-3">
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
          {cards.map(([label, value, sub]) => (
            <div key={label} className="border-line bg-canvas rounded-md border p-2.5">
              <dt className="text-micro text-ink-subtle font-mono tracking-widest uppercase">
                {label}
              </dt>
              <dd className="text-title font-mono font-semibold tabular-nums">{value}</dd>
              <p className="text-micro text-ink-subtle mt-0.5 leading-snug">{sub}</p>
            </div>
          ))}
        </dl>

        <div className="grid gap-2 md:grid-cols-2">
          <div className={PANEL}>
            <h4 className="text-body font-semibold">{t('heldTitle')}</h4>
            <p className="text-meta text-ink-subtle">
              {omission
                ? t('heldSub', {
                    from: Math.min(...omission.trainYears),
                    to: Math.max(...omission.trainYears),
                    k: fmt(omission.kFit, 1),
                  })
                : t('heldNone')}
            </p>
            {omission && (
              <svg
                viewBox={`0 0 ${W} ${H}`}
                role="img"
                aria-label={t('heldTitle')}
                className="mx-auto mt-2 w-full max-w-md"
              >
                {heldMax.ticks.map((tick) => (
                  <g key={tick}>
                    <line x1={LEFT} x2={W - 12} y1={hy(tick)} y2={hy(tick)} {...GRID} />
                    <text x={LEFT - 6} y={hy(tick) + 3} textAnchor="end" {...TICK}>
                      {fmt(tick, 1)}
                    </text>
                  </g>
                ))}
                <line
                  x1={LEFT}
                  x2={W - 12}
                  y1={hy(1)}
                  y2={hy(1)}
                  stroke="var(--ok)"
                  strokeWidth={1.5}
                  strokeDasharray="5 3"
                />
                {heldYears.map((y, i) => {
                  const before = omission.before[y] ?? 0;
                  const after = omission.after[y] ?? 0;
                  const x = LEFT + i * hw + hw * 0.12;
                  return (
                    <g key={y}>
                      <rect
                        x={x}
                        y={hy(before)}
                        width={hw * 0.36}
                        height={Math.max(TOP + PLOT_H - hy(before), 1)}
                        rx={3}
                        fill="var(--raw)"
                        className="cursor-pointer"
                        stroke={pickHeld === y ? 'var(--text)' : 'none'}
                        strokeWidth={2}
                        data-year={y}
                        onClick={handleHeldClick}
                      />
                      <rect
                        x={x + hw * 0.4}
                        y={hy(after)}
                        width={hw * 0.36}
                        height={Math.max(TOP + PLOT_H - hy(after), 1)}
                        rx={3}
                        fill="var(--teal)"
                        className="cursor-pointer"
                        stroke={pickHeld === y ? 'var(--text)' : 'none'}
                        strokeWidth={2}
                        data-year={y}
                        onClick={handleHeldClick}
                      />
                      <text x={x + hw * 0.38} y={H - 8} textAnchor="middle" {...TICK}>
                        {y}
                      </text>
                    </g>
                  );
                })}
                <line
                  x1={LEFT}
                  x2={W - 12}
                  y1={TOP + PLOT_H}
                  y2={TOP + PLOT_H}
                  stroke="var(--text-subtle)"
                  strokeWidth={1}
                />
              </svg>
            )}
            <p className="text-micro mt-1 flex flex-wrap gap-x-3 font-mono">
              <span className="text-raw">{t('before')}</span>
              <span className="text-teal">{t('after')}</span>
              <span className="text-ok">{t('agreement')}</span>
            </p>
            {omission && (
              <p
                className="text-meta text-ink border-line bg-chip mt-1 min-h-8 rounded-md border px-2 py-1.5 font-mono"
                aria-live="polite"
              >
                {pickHeld
                  ? t('heldPick', {
                      year: pickHeld,
                      before: fmt(omission.before[pickHeld] ?? 0, 2),
                      after: fmt(omission.after[pickHeld] ?? 0, 2),
                    })
                  : t('pickHint')}
              </p>
            )}
            <p className="text-meta text-ink-subtle mt-1">{t('heldNote')}</p>
          </div>

          <div className={PANEL}>
            <h4 className="text-meta text-warn flex items-center gap-1.5 font-semibold">
              <Icon icon={ICON.alert} size="xs" />
              {t('cautionTitle')}
            </h4>
            <p className="text-meta text-ink-muted mt-1.5">
              {t('agreeSub', { pairs: fmt(calibration.pairs) })} ·{' '}
              {t('agreeNote', {
                before: fmt(calibration.rmseRaw, 1),
                after: fmt(calibration.rmseHarmonized, 1),
              })}
            </p>
            <p className="text-meta text-ink-muted mt-1.5">
              {t('frp', {
                year: calibration.holdout.trainLastYear,
                gain: fmt(calibration.holdout.gainMw, 2),
                low: fmt(calibration.holdout.ciLowMw, 1),
                high: fmt(calibration.holdout.ciHighMw, 1),
              })}{' '}
              {crosses ? t('frpNoGain') : t('frpGain')}
            </p>
            <p className="text-meta text-ink-subtle mt-2 leading-relaxed">{t('caution')}</p>
          </div>
        </div>
      </div>
    </details>
  );
}
