'use client';

import { useCallback, useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { Icon, ICON } from '@/components/ui/icon';
import type { RegionId } from '@/lib/calendar/types';

export type RegionCardData = {
  id: RegionId;
  name: string;
  coverage: string;
  measured: number[];
  lastEpoch: number;
  growthRatio: number;
  trendPct: number;
};

type RegionCardProps = {
  region: RegionCardData;
  yearStart: number;
  total: number;
  highlighted: boolean;
  onHover: (region: RegionId | null) => void;
  onSelect: (region: RegionId) => void;
};

export function RegionCard({ region, total, highlighted, onHover, onSelect }: RegionCardProps) {
  const t = useTranslations('Globe');

  const handleSelect = useCallback(() => onSelect(region.id), [onSelect, region.id]);
  const handleEnter = useCallback(() => onHover(region.id), [onHover, region.id]);
  const handleLeave = useCallback(() => onHover(null), [onHover]);
  const fillStyle = useMemo(
    () => ({
      width: `${Math.min(100, Math.round((region.measured.length / Math.max(1, total)) * 100))}%`,
    }),
    [region.measured.length, total],
  );

  return (
    <button
      type="button"
      onClick={handleSelect}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
      onFocus={handleEnter}
      onBlur={handleLeave}
      className={`group flex flex-col gap-1.5 rounded-xl border px-3.5 py-2.5 text-left backdrop-blur-md transition-all duration-200 ${
        highlighted
          ? 'border-amber/90 bg-raised/90 -translate-y-0.5 shadow-[0_8px_28px_-10px_rgba(245,158,11,0.45)]'
          : 'border-line/80 bg-panel/70 hover:border-line-strong hover:bg-raised/80 hover:-translate-y-0.5'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className={`size-2 shrink-0 rounded-full transition-colors ${
              highlighted ? 'bg-amber shadow-[0_0_8px_var(--amber)]' : 'bg-cyan/80'
            }`}
          />
          <span className="text-subhead truncate font-semibold tracking-tight">{region.name}</span>
        </span>
        <Icon
          icon={ICON.arrow}
          size="sm"
          className="text-ink-muted group-hover:text-ink shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
        />
      </div>

      <span className="text-micro text-ink-subtle truncate font-mono">{region.coverage}</span>

      <div className="mt-0.5 flex items-center justify-between gap-2">
        <span className="text-micro text-ink-muted font-mono">
          {t('epochs', { count: region.measured.length, total })}
        </span>
        {region.growthRatio > 1 && (
          <span className="text-micro border-raw/30 bg-raw/10 text-raw rounded-full border px-2 py-0.5 font-mono font-medium">
            {region.growthRatio}
            {'×'} raw
          </span>
        )}
      </div>

      <span
        aria-hidden="true"
        className="bg-line/70 mt-0.5 block h-1 w-full overflow-hidden rounded-full"
      >
        <span
          className={`block h-full rounded-full transition-colors ${highlighted ? 'bg-amber' : 'bg-cyan/80'}`}
          style={fillStyle}
        />
      </span>
    </button>
  );
}
