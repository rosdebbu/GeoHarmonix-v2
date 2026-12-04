'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useIsDesktop, useIsTablet } from '@/lib/use-media';
import { usePageBoot } from '@/lib/use-page-boot';
import type { CalendarDataset, RegionId } from '@/lib/calendar/types';
import type { BootStep } from '@/lib/globe/types';
import type { MapFilters, WorkbenchData } from '@/lib/workbench/types';
import { MAP_DATA } from '@/lib/workbench/map-data';
import { AppHeader } from './app-header';
import { BriefingRail, type RailState } from './briefing-rail';
import { BurningCalendar } from './burning-calendar';
import { ClockPane } from './clock-pane';
import dynamic from 'next/dynamic';
const ComparatorPane = dynamic(() => import('./comparator-pane').then((m) => m.ComparatorPane), {
  loading: () => (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading comparison data"
      className="bg-chip h-64 animate-pulse rounded-md"
    />
  ),
});
import { EvidenceDrawer } from './evidence-drawer';
import { EvidenceQuickLook } from './evidence-quick-look';
import { KpiStrip } from './kpi-strip';
import { MapPane } from './map-pane';
import { loadPlaces, type MapPlace } from '@/lib/workbench/map-search';
import { FireSpotsSection } from './fire-spots/fire-spots-section';
import { NasaFeedPanel } from './nasa-feed-panel';
import { PlacesSection } from './places/places-section';
import { SectionNav, type SectionId } from './section-nav';
import { SensorLab } from './sensor-lab';
import { PanelBoundary } from '@/components/ui/panel-boundary';
import { tourFigures } from '@/lib/workbench/tour-figures';
import { ConclusionStrip } from './conclusion-strip';
import { TourOverlay, type TourTarget } from './tour';

type Tab = 'map' | 'trend' | 'cal' | 'brief';

const TABS: Tab[] = ['map', 'trend', 'cal', 'brief'];

// The phone tab that holds each walkthrough target.
const TOUR_TABS: Record<TourTarget, Tab> = {
  map: 'map',
  kpi: 'trend',
  cmp: 'trend',
  clock: 'trend',
  cal: 'cal',
  brief: 'brief',
};

const DEFAULT_PEAK = { value: null, pentad: null };

const WORKBENCH_BOOT: BootStep[] = ['fonts', 'page', 'map', 'data'];
const SECTIONS: readonly SectionId[] = ['overview', 'places', 'sensor-lab', 'fire-spots', 'live'];

export function WorkbenchShell({
  dataset,
  workbench,
  initialRegion = 'mekong',
  initialYear = 2024,
  initialTour = false,
}: {
  dataset: CalendarDataset;
  workbench: WorkbenchData;
  initialRegion?: RegionId;
  initialYear?: number;
  initialTour?: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useTranslations('Header.regions');
  const tTabs = useTranslations('Tabs');
  const [region, setRegion] = useState<RegionId>(initialRegion);
  const [year, setYear] = useState(initialYear);
  const [tab, setTab] = useState<Tab>('map');
  const isDesktop = useIsDesktop();
  const isTablet = useIsTablet();
  usePageBoot(WORKBENCH_BOOT);
  // Collapsed by default: the rail is for briefings, so the map and charts get the width.
  const [briefState, setBriefState] = useState<RailState>('closed');
  const [present, setPresent] = useState(false);
  const [filters, setFilters] = useState<MapFilters>({
    sza: true,
    saa: true,
    static: true,
    dedup: true,
  });
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(initialTour);
  const [selectedPlace, setSelectedPlace] = useState<MapPlace | null>(null);
  const [activeSection, setActiveSection] = useState<SectionId>('overview');

  const calendar = dataset.regions[region];
  const series = workbench.series[region];
  const epochs = workbench.epochs[region];
  const epoch = epochs.find((item) => item.year === year) ?? epochs[0];
  const epochYears = useMemo(() => epochs.map((item) => item.year), [epochs]);
  const peak = workbench.sfai[region][year] ?? DEFAULT_PEAK;
  const regionLabel = t(region);
  const briefingPressed = briefState === 'open' || (briefState === 'auto' && isDesktop);

  const changeRegion = useCallback(
    (next: RegionId) => {
      const nextEpochs = workbench.epochs[next];
      const nextYear =
        nextEpochs.find((item) => item.year === year)?.year ??
        nextEpochs.find((item) => item.year === 2024)?.year ??
        nextEpochs[0]?.year ??
        2001;
      setRegion(next);
      setYear(nextYear);
      setSelectedPlace(null);

      const query = new URLSearchParams(searchParams.toString());
      query.delete('region');
      query.set('epoch', String(nextYear));
      if (!tourOpen) query.delete('tour');
      router.push(`/workbench/${next}?${query.toString()}`);
    },
    [workbench.epochs, year, searchParams, tourOpen, router],
  );

  // Presentation mode: everything scales up (all sizes are rem) and the rail steps aside.
  useEffect(() => {
    const root = document.documentElement;
    if (present) root.dataset.present = 'true';
    else delete root.dataset.present;
    return () => {
      delete root.dataset.present;
    };
  }, [present]);

  const togglePresent = useCallback(() => {
    setPresent((value) => {
      if (!value) setBriefState('closed');
      return !value;
    });
  }, []);

  const toggleBrief = useCallback(() => {
    if (briefState === 'open') {
      setBriefState('closed');
      if (tab === 'brief') setTab('map');
      return;
    }
    if (briefState === 'closed') {
      setBriefState('open');
      return;
    }
    setBriefState(isDesktop ? 'closed' : 'open');
  }, [briefState, tab, isDesktop]);

  const chooseTab = useCallback(
    (next: Tab) => {
      setTab(next);
      if (next === 'brief') {
        setBriefState('open');
      } else if (briefState === 'open') {
        setBriefState('closed');
      }
    },
    [briefState],
  );

  const handleTour = useCallback(() => setTourOpen(true), []);
  const handleEvidence = useCallback(() => setEvidenceOpen(true), []);
  const handleService = useCallback(() => setBriefState('open'), []);
  const handleFilter = useCallback(
    (key: keyof MapFilters) => setFilters((current) => ({ ...current, [key]: !current[key] })),
    [],
  );
  const handleCloseEvidence = useCallback(() => setEvidenceOpen(false), []);
  const handleTourStep = useCallback((target: TourTarget) => {
    setTab(TOUR_TABS[target]);
    setBriefState(target === 'brief' ? 'open' : 'closed');
  }, []);
  const handleCloseTour = useCallback(() => {
    setTourOpen(false);
    setTab('map');
    setBriefState('closed');
  }, []);
  const handleTabClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => chooseTab(event.currentTarget.value as Tab),
    [chooseTab],
  );
  const handleSwitchToState = useCallback(
    (stateName: string) => {
      if (region !== 'india') changeRegion('india');
      void loadPlaces('india').then((rows) => {
        const hit = rows.find((item) => item.kind === 'state' && item.name === stateName);
        if (hit) setSelectedPlace(hit);
      });
    },
    [region, changeRegion],
  );

  return (
    <div className="bg-canvas relative flex h-dvh flex-col overflow-hidden">
      <AppHeader
        region={region}
        period={dataset.period}
        briefingOpen={briefingPressed}
        onRegion={changeRegion}
        onTour={handleTour}
        onEvidence={handleEvidence}
        onBriefing={toggleBrief}
        onService={handleService}
        present={present}
        onPresent={togglePresent}
      />

      <div className="flex min-h-0 flex-1">
        <main className="tablet:p-3 tablet:pb-3 min-w-0 flex-1 overflow-y-auto p-2.5 pb-20">
          <SectionNav sections={SECTIONS} active={activeSection} onSelect={setActiveSection} />
          <div id="section-overview">
            <ConclusionStrip
              series={series}
              calibration={workbench.calibration}
              measured={calendar.observedYears.length}
              total={calendar.years.length}
            />
            <div className="grid grid-cols-1 gap-2.5 xl:grid-cols-3">
              <div
                className={`${tab === 'map' ? 'block' : 'hidden'} tablet:block tablet:order-2 xl:order-1 xl:col-span-3`}
              >
                <MapPane
                  region={region}
                  regionLabel={regionLabel}
                  epochs={epochs}
                  physics={workbench.physics}
                  year={year}
                  filters={filters}
                  onFilter={handleFilter}
                  onYear={setYear}
                />
              </div>

              <div
                className={`${tab === 'trend' ? 'block' : 'hidden'} tablet:block tablet:order-1 xl:order-2 xl:col-span-3`}
              >
                <KpiStrip
                  series={series}
                  epoch={epoch}
                  year={year}
                  peak={peak}
                  filters={filters}
                  counts={MAP_DATA.regions[region].counts[String(year)]}
                />
              </div>

              <div
                className={`tablet:order-3 flex-col gap-2.5 xl:order-3 xl:col-span-3 ${
                  tab === 'trend' ? 'flex' : 'tablet:flex hidden'
                }`}
              >
                <div className="wide:grid-cols-3 grid grid-cols-1 gap-2.5">
                  <div className="wide:col-span-2">
                    <ComparatorPane
                      series={series}
                      regionLabel={regionLabel}
                      visible={tab === 'trend' || isTablet}
                    />
                  </div>
                  <ClockPane region={calendar} year={year} regionLabel={regionLabel} />
                </div>
                <EvidenceQuickLook
                  physics={workbench.physics}
                  calibration={workbench.calibration}
                  onOpen={handleEvidence}
                />
              </div>

              <div
                className={`${tab === 'cal' ? 'block' : 'hidden'} tablet:block tablet:order-4 xl:order-4 xl:col-span-3`}
              >
                <BurningCalendar
                  key={region}
                  region={calendar}
                  regionLabel={regionLabel}
                  unit={dataset.unit}
                  onMeasuredYear={setYear}
                />
              </div>
            </div>
          </div>
          <div id="section-places">
            <PanelBoundary name="Places">
              <PlacesSection
                region={region}
                regionLabel={regionLabel}
                year={year}
                epoch={epoch}
                selectedPlace={selectedPlace}
                onPlace={setSelectedPlace}
                onYear={setYear}
              />
            </PanelBoundary>
          </div>
          <div id="section-sensor-lab">
            <PanelBoundary name="The Sensor Laboratory">
              <SensorLab
                region={region}
                year={year}
                dateWindow={epoch?.date ?? null}
                onYear={setYear}
                lab={workbench.lab[region]}
                calibration={workbench.calibration}
                physics={workbench.physics}
                regionLabel={regionLabel}
              />
            </PanelBoundary>
          </div>
          <div id="section-fire-spots">
            <PanelBoundary name="Fire spots">
              <FireSpotsSection
                region={region}
                selectedPlace={selectedPlace}
                onSwitchToState={handleSwitchToState}
              />
            </PanelBoundary>
          </div>
          <div id="section-live">
            <PanelBoundary name="The live NASA panel">
              <NasaFeedPanel region={region} />
            </PanelBoundary>
          </div>
        </main>

        {briefState === 'open' && (
          <button
            type="button"
            aria-label={tTabs('closeBriefing')}
            onClick={toggleBrief}
            className="bg-scrim fixed inset-0 z-20 xl:hidden"
          />
        )}

        <BriefingRail
          region={region}
          years={epochYears}
          state={briefState}
          onToggle={toggleBrief}
          onRegion={changeRegion}
          onYear={setYear}
          onEvidence={handleEvidence}
          onTour={handleTour}
          onPresent={togglePresent}
        />
      </div>

      <nav
        aria-label={tTabs('label')}
        role="tablist"
        className="border-line bg-surface tablet:hidden fixed inset-x-0 bottom-0 z-40 flex h-14 border-t"
      >
        {TABS.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={tab === item}
            value={item}
            onClick={handleTabClick}
            className={`text-meta relative flex flex-1 flex-col items-center justify-center gap-0.5 font-medium transition-colors ${
              tab === item ? 'text-ink' : 'text-ink-subtle hover:text-ink'
            }`}
          >
            <span
              aria-hidden="true"
              className={`absolute top-0 h-0.5 w-8 rounded-b transition-colors ${
                tab === item ? 'bg-ink' : 'bg-transparent'
              }`}
            />
            {tTabs(item)}
          </button>
        ))}
      </nav>

      <EvidenceDrawer
        open={evidenceOpen}
        onClose={handleCloseEvidence}
        series={series}
        epochs={epochs}
        physics={workbench.physics}
        calibration={workbench.calibration}
        calendar={calendar}
      />
      {tourOpen && (
        <TourOverlay
          onClose={handleCloseTour}
          onStep={handleTourStep}
          figures={tourFigures(dataset, workbench, region)}
        />
      )}
    </div>
  );
}
