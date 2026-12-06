'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { Icon, ICON } from '@/components/ui/icon';
import type { RegionId } from '@/lib/calendar/types';
import type { RegionSparkline } from './globe-landing';
import { RegionCard, type RegionCardData } from './region-card';

type LandingPanelProps = {
  regions: RegionCardData[];
  growth: Record<RegionId, number>;
  sparklines: Record<RegionId, RegionSparkline>;
  period: { start: number; end: number };
  yearStart: number;
  total: number;
  collapsed: boolean;
  hovered: RegionId | null;
  onToggle: () => void;
  onHover: (region: RegionId | null) => void;
  onSelect: (region: RegionId) => void;
  onExplore: () => void;
  onTour: () => void;
};

const W = 320;
const H = 68;
const PAD_X = 4;
const PAD_Y = 8;

function toPath(values: number[], maxVal: number): string {
  if (values.length < 2 || maxVal <= 0) return '';
  const step = (W - PAD_X * 2) / (values.length - 1);
  return values
    .map((v, i) => {
      const x = PAD_X + i * step;
      const y = H - PAD_Y - (Math.max(0, v) / maxVal) * (H - PAD_Y * 2);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

export function LandingPanel({
  regions,
  growth,
  sparklines,
  period,
  yearStart,
  total,
  collapsed,
  hovered,
  onToggle,
  onHover,
  onSelect,
  onExplore,
  onTour,
}: LandingPanelProps) {
  const t = useTranslations('Globe');
  const ratio = Math.max(growth.mekong, growth.amazon);
  const activeId: RegionId = hovered ?? 'india';
  const activeRegion = regions.find((r) => r.id === activeId) ?? regions[0]!;
  const activeSeries = sparklines[activeId];

  const chart = useMemo(() => {
    const raw = activeSeries.raw;
    const harm = activeSeries.harmonized;
    const maxVal = Math.max(1, ...raw, ...harm);
    const rawPath = toPath(raw, maxVal);
    const harmPath = toPath(harm, maxVal);
    const areaPath = rawPath
      ? `${rawPath} L${(W - PAD_X).toFixed(1)},${H - PAD_Y} L${PAD_X},${H - PAD_Y} Z`
      : '';
    return { rawPath, harmPath, areaPath };
  }, [activeSeries]);

  const rawSign = activeSeries.rawGrowthPct >= 0 ? '+' : '';
  const trendSign = activeSeries.trendPct >= 0 ? '+' : '';

  return (
    <section
      aria-label={t('choose')}
      data-collapsed={collapsed}
      className="fc-landing-panel border-line bg-panel/90 absolute inset-x-3 bottom-3 z-20 flex flex-col gap-4 overflow-y-auto rounded-xl border p-4 backdrop-blur-md xl:inset-x-auto xl:top-24 xl:bottom-auto xl:left-12 xl:max-h-none xl:w-[27.5rem] xl:gap-4 xl:overflow-visible xl:border-0 xl:bg-transparent xl:p-0 xl:backdrop-blur-none"
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={!collapsed}
        aria-label={collapsed ? t('showPanel') : t('hidePanel')}
        className="text-meta text-ink-muted border-line bg-panel/95 sticky -top-4 z-10 -mx-4 -mt-4 flex h-11 shrink-0 items-center justify-center gap-2 rounded-t-xl border-b px-4 backdrop-blur-md xl:hidden"
      >
        <span className="bg-line-strong h-1 w-9 rounded-full" />
        <span className="inline-flex items-center gap-1.5">
          <Icon icon={ICON.chevron} size="sm" className={collapsed ? 'rotate-180' : ''} />
          {collapsed ? t('showPanel') : t('hidePanel')}
        </span>
      </button>

      <div className="flex flex-col gap-3">
        <span className="border-line/80 bg-panel/70 text-micro text-ink-muted inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1 font-mono tracking-widest uppercase backdrop-blur-md">
          <span
            aria-hidden="true"
            className="bg-cyan size-1.5 rounded-full shadow-[0_0_8px_var(--cyan)]"
          />
          {t('eyebrow', { start: period.start, end: period.end })}
        </span>
        <h1 className="text-hero-sm tablet:text-hero-md xl:text-hero max-w-lg leading-[1.02] font-semibold tracking-tight text-balance drop-shadow-[0_2px_18px_rgba(0,0,0,0.65)]">
          {t('title', { ratio })}
        </h1>
        <p className="text-body text-ink-muted max-w-md leading-relaxed text-pretty">
          {t('body', {
            mekong: growth.mekong,
            amazon: growth.amazon,
          })}
        </p>
      </div>

      {/* Real-data 2-second visual proof: Raw (amber) vs. Harmonized (cyan) */}
      <div className="border-line/80 bg-panel/70 flex flex-col gap-2 rounded-xl border p-3.5 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-micro text-ink font-mono font-semibold tracking-wider uppercase">
            {activeRegion.name}
          </span>
          <div className="text-micro flex items-center gap-3 font-mono">
            <span className="text-raw inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="bg-raw h-0.5 w-3 rounded-full" />
              Raw {rawSign}
              {Math.round(activeSeries.rawGrowthPct)}%
            </span>
            <span className="text-cyan inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="bg-cyan h-0.5 w-3 rounded-full" />
              Harmonized {trendSign}
              {activeSeries.trendPct.toFixed(1)}%/yr
            </span>
          </div>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} className="h-16 w-full overflow-visible" aria-hidden="true">
          <defs>
            <linearGradient id="landingRawFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--raw)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--raw)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={chart.areaPath} fill="url(#landingRawFill)" />
          <path
            d={chart.rawPath}
            fill="none"
            stroke="var(--raw)"
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={chart.harmPath}
            fill="none"
            stroke="var(--cyan)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <div className="text-micro text-ink-subtle flex justify-between font-mono">
          <span>{activeSeries.years[0] ?? period.start}</span>
          <span>
            MODIS + VIIRS {'·'} {activeSeries.years.length} epochs
          </span>
          <span>{activeSeries.years.at(-1) ?? 2025}</span>
        </div>
      </div>

      {/* Primary actions right up front */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={onTour}
          className="bg-ink text-canvas text-body inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg px-4 font-semibold whitespace-nowrap shadow-[0_6px_24px_-8px_rgba(255,255,255,0.45)] transition-transform duration-150 hover:-translate-y-0.5"
        >
          <Icon icon={ICON.tour} size="sm" />
          {t('tour')}
        </button>
        <button
          type="button"
          onClick={onExplore}
          className="border-line-strong bg-panel/70 text-ink hover:bg-raised/90 text-body inline-flex h-10 flex-1 items-center justify-center rounded-lg border px-4 font-medium whitespace-nowrap backdrop-blur-md transition-colors"
        >
          {t('explore')}
        </button>
      </div>

      {/* Mobile/tablet region stack (desktop uses the floating bottom glass dock) */}
      <div className="flex flex-col gap-2 xl:hidden">
        <span className="text-label text-ink-subtle font-mono tracking-widest uppercase">
          {t('choose')}
        </span>
        {regions.map((region) => (
          <RegionCard
            key={region.id}
            region={region}
            yearStart={yearStart}
            total={total}
            highlighted={hovered === region.id}
            onHover={onHover}
            onSelect={onSelect}
          />
        ))}
      </div>
    </section>
  );
}
