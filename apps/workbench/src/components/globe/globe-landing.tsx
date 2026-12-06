'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import { useTheme } from '@/components/ui/theme-provider';
import type { RegionId } from '@/lib/calendar/types';
import { formatQueryBox } from '@/lib/workbench/query-box';
import { REGION_DEFS } from '@/lib/workbench/regions';
import { usePageBoot } from '@/lib/use-page-boot';
import { useLoading } from '@/components/ui/loading-provider';
import { BOOT_STEPS, type GlobeHandle } from '@/lib/globe/types';
import type { GlobeLabel } from './globe-canvas';
import { LandingHeader } from './landing-header';
import { LandingPanel } from './landing-panel';
import { RegionCard } from './region-card';

const GlobeCanvas = dynamic(() => import('./globe-canvas').then((m) => m.GlobeCanvas), {
  ssr: false,
  loading: () => <div className="bg-canvas absolute inset-0" />,
});

export type LandingRegion = {
  id: RegionId;
  measured: number[];
  lastEpoch: number;
};

export type RegionSparkline = {
  years: number[];
  raw: number[];
  harmonized: number[];
  rawGrowthPct: number;
  trendPct: number;
};

type GlobeLandingProps = {
  period: { start: number; end: number };
  yearStart: number;
  total: number;
  growth: Record<RegionId, number>;
  regions: LandingRegion[];
  sparklines: Record<RegionId, RegionSparkline>;
};

export function GlobeLanding({
  period,
  yearStart,
  total,
  growth,
  regions,
  sparklines,
}: GlobeLandingProps) {
  const t = useTranslations('Globe');
  const locale = useLocale();
  const regionNames = useTranslations('Header.regions');
  const router = useRouter();
  const { theme } = useTheme();
  const globeRef = useRef<GlobeHandle>(null);
  const [hovered, setHovered] = useState<RegionId | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const leavingRef = useRef(false);
  usePageBoot(BOOT_STEPS);
  const { mark } = useLoading();

  const enterNow = useCallback(
    (region: RegionId) => {
      const target = regions.find((entry) => entry.id === region);
      router.push(`/workbench/${region}?epoch=${target?.lastEpoch ?? 2024}`);
    },
    [regions, router],
  );

  const beginEnter = useCallback(
    (region: RegionId) => {
      if (leavingRef.current) return;
      leavingRef.current = true;
      setHovered(null);
      const started = globeRef.current?.flyTo(region) ?? false;
      if (!started) enterNow(region);
    },
    [enterNow],
  );

  const handleToggle = useCallback(() => setCollapsed((value) => !value), []);
  const handleExplore = useCallback(() => router.push('/workbench/india'), [router]);
  const handleTour = useCallback(() => router.push('/workbench/india?tour=1'), [router]);

  const cards = useMemo(
    () =>
      regions.map((region) => ({
        id: region.id,
        name: regionNames(`${region.id}Long`),
        coverage: t(`coverage.${region.id}`, {
          box: formatQueryBox(REGION_DEFS[region.id].queryBox, locale),
        }),
        measured: region.measured,
        lastEpoch: region.lastEpoch,
        growthRatio: growth[region.id],
        trendPct: sparklines[region.id].trendPct,
      })),
    [regions, regionNames, t, locale, growth, sparklines],
  );

  const labels = useMemo<GlobeLabel[]>(
    () =>
      regions.map((region) => ({
        id: region.id,
        name: t(`short.${region.id}`),
        measured: region.measured,
        yearStart,
        total,
      })),
    [regions, t, yearStart, total],
  );

  return (
    <div className="fc-globe-bg text-ink relative h-dvh overflow-hidden">
      <LandingHeader years={total} />

      <main className="absolute inset-0">
        <GlobeCanvas
          ref={globeRef}
          labels={labels}
          theme={theme}
          hovered={hovered}
          onHover={setHovered}
          onSelect={beginEnter}
          onArrive={enterNow}
          onProgress={mark}
        />

        <LandingPanel
          regions={cards}
          growth={growth}
          sparklines={sparklines}
          period={period}
          yearStart={yearStart}
          total={total}
          collapsed={collapsed}
          hovered={hovered}
          onToggle={handleToggle}
          onHover={setHovered}
          onSelect={beginEnter}
          onExplore={handleExplore}
          onTour={handleTour}
        />

        {/* Desktop floating 4-region glass command dock */}
        <section
          aria-label={t('choose')}
          className="pointer-events-none fixed inset-x-12 bottom-7 z-20 hidden flex-col gap-2 xl:flex"
        >
          <div className="flex items-center justify-between px-0.5">
            <span className="text-micro text-ink-subtle font-mono tracking-widest uppercase">
              {t('choose')}
            </span>
            <span className="text-micro text-ink-subtle font-mono">{t('drag')}</span>
          </div>
          <div className="pointer-events-auto grid grid-cols-4 gap-3">
            {cards.map((region) => (
              <RegionCard
                key={region.id}
                region={region}
                yearStart={yearStart}
                total={total}
                highlighted={hovered === region.id}
                onHover={setHovered}
                onSelect={beginEnter}
              />
            ))}
          </div>
        </section>
      </main>

      {/* Top-right floating satellite orbit telemetry pill */}
      <div className="border-line/80 bg-panel/70 text-micro text-ink-muted pointer-events-none fixed top-20 right-12 z-10 hidden items-center gap-2 rounded-full border px-3 py-1.5 backdrop-blur-md xl:flex">
        <svg width={24} height={10} viewBox="0 0 26 10" aria-hidden="true">
          <line
            x1={1}
            y1={5}
            x2={25}
            y2={5}
            stroke="currentColor"
            strokeWidth={1.2}
            strokeDasharray="3 3"
            opacity={0.7}
          />
          <circle cx={18} cy={5} r={2.4} fill="var(--amber)" />
        </svg>
        <b className="text-ink font-medium">{t('orbit')}</b>
        <span className="text-ink-subtle font-mono uppercase">{t('illustration')}</span>
      </div>

      <span className="text-micro text-ink-subtle/80 pointer-events-none fixed right-12 bottom-1.5 z-10 hidden font-mono xl:block">
        {t('credit')}
      </span>
    </div>
  );
}
