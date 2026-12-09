'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type MouseEvent,
} from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ICON, Icon } from '@/components/ui/icon';
import { pentadDates } from '@/lib/calendar/pentad';
import type { RegionId } from '@/lib/calendar/types';
import {
  getSpotDatesForWindow,
  loadIndiaDistricts,
  loadSpotCalibration,
  loadStateSpots,
  pentadsInMonthSpots,
  resolveSpotCalibration,
  summarizeMonthCoverage,
  type FireSpot,
  type IndiaDistrictsCatalog,
  type SpotCalibrationCatalog,
  type StateSpotsDataset,
} from '@/lib/workbench/fire-spots';
import { loadPlaces, type MapPlace } from '@/lib/workbench/map-search';
import { FireSpotsCard } from './fire-spots-card';
import { FireSpotsCoverageBar } from './fire-spots-coverage-bar';
import { FireSpotsControls, type PickerItem } from './fire-spots-controls';
import { SectionHeading } from '@/components/ui/section-heading';
import { FORECAST_REGIONS } from '@/lib/workbench/forecast-grid';
import { FireSpotsNotBuilt } from './fire-spots-not-built';
import { ForecastMapView } from './forecast-map-view';
import { ForecastViewToggle } from './forecast-view-toggle';
import { useLiveSpotHits } from './use-live-spot-hits';
import { useRegionCountries } from './use-region-countries';
import { FireSpotsMap, type PlottedSpot } from './fire-spots-map';

export function FireSpotsSection({
  region,
  selectedPlace,
  onSwitchToState,
}: {
  region: RegionId;
  selectedPlace: MapPlace | null;
  onSwitchToState: (stateName: string) => void;
}) {
  const t = useTranslations('Spots');
  const regionNames = useTranslations('Header.regions');
  const locale = useLocale();
  const { countryNames, activeCountry, pickCountry } = useRegionCountries(region, selectedPlace);
  const [catalog, setCatalog] = useState<SpotCalibrationCatalog | null>(null);
  const [stateData, setStateData] = useState<Record<string, StateSpotsDataset>>({});
  const [districtsCatalog, setDistrictsCatalog] = useState<IndiaDistrictsCatalog | null>(null);
  const [indiaPlaces, setIndiaPlaces] = useState<MapPlace[] | null>(null);
  const [activeStateSlug, setActiveStateSlug] = useState<string>('punjab');
  const [selectedDistrictId, setSelectedDistrictId] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<number>(11);
  const [selectedPentad, setSelectedPentad] = useState<number | null>(null);
  const [pickedSpotId, setPickedSpotId] = useState<string | null>(null);
  const [spotFlySeq, setSpotFlySeq] = useState(0);
  const [viewMode, setViewMode] = useState<'regional' | 'spots'>('spots');
  const [showHistorical, setShowHistorical] = useState(true);
  const [showLive, setShowLive] = useState(true);

  useEffect(() => {
    let live = true;
    void loadSpotCalibration().then((res) => {
      if (live && res) setCatalog(res);
    });
    void loadPlaces('india').then((rows) => {
      if (live) setIndiaPlaces(rows);
    });
    void loadIndiaDistricts().then((res) => {
      if (live) setDistrictsCatalog(res);
    });
    return () => {
      live = false;
    };
  }, []);

  const supportedStates = useMemo(() => catalog?.states ?? [], [catalog]);

  const matchedPlaceState = useMemo(() => {
    if (region !== 'india' || selectedPlace?.kind !== 'state') return null;
    return supportedStates.find((st) => st.name === selectedPlace.name) ?? null;
  }, [region, selectedPlace, supportedStates]);

  const unsupportedState =
    region === 'india' && selectedPlace?.kind === 'state' && matchedPlaceState === null;

  const currentStateSlug = matchedPlaceState?.slug ?? activeStateSlug;
  const currentStateMeta = useMemo(
    () => supportedStates.find((st) => st.slug === currentStateSlug) ?? supportedStates[0] ?? null,
    [supportedStates, currentStateSlug],
  );

  useEffect(() => {
    const slug = currentStateMeta?.slug;
    if (!slug || stateData[slug]) return;
    let live = true;
    void loadStateSpots(slug).then((ds) => {
      if (live && ds) {
        setStateData((prev) => ({ ...prev, [slug]: ds }));
      }
    });
    return () => {
      live = false;
    };
  }, [currentStateMeta, stateData]);

  const currentDataset = currentStateMeta ? (stateData[currentStateMeta.slug] ?? null) : null;

  const stateShape = useMemo(() => {
    if (!currentStateMeta) return null;
    return (
      (indiaPlaces ?? []).find((p) => p.kind === 'state' && p.name === currentStateMeta.name) ??
      null
    );
  }, [indiaPlaces, currentStateMeta]);

  const stateDistricts = useMemo(() => {
    if (!districtsCatalog || !currentStateMeta) return [];
    return districtsCatalog.districts.filter((d) => d.parent === currentStateMeta.name);
  }, [districtsCatalog, currentStateMeta]);

  const selectedDistrict = useMemo(
    () => stateDistricts.find((d) => d.id === selectedDistrictId) ?? null,
    [stateDistricts, selectedDistrictId],
  );

  const activePentads = useMemo(
    () => (currentDataset ? pentadsInMonthSpots(currentDataset.spots, selectedMonth) : []),
    [currentDataset, selectedMonth],
  );

  const monthSpots = useMemo<PlottedSpot[]>(() => {
    if (!catalog || !currentDataset || !currentStateMeta) return [];
    const out: PlottedSpot[] = [];
    for (const spot of currentDataset.spots) {
      if (selectedDistrictId && spot.district_id !== selectedDistrictId) continue;
      const datesByYear = getSpotDatesForWindow(spot, selectedMonth, selectedPentad);
      const count = Object.keys(datesByYear).length;
      if (count === 0) continue;
      const cal = resolveSpotCalibration(catalog, currentStateMeta.slug, selectedMonth, spot);
      out.push({ spot, pct: cal.pct, count });
    }
    return out.sort((a, b) => b.count - a.count || (b.pct ?? 0) - (a.pct ?? 0));
  }, [
    catalog,
    currentDataset,
    currentStateMeta,
    selectedDistrictId,
    selectedMonth,
    selectedPentad,
  ]);

  const activeSpot = useMemo(() => {
    if (pickedSpotId) {
      const match = monthSpots.find((item) => item.spot.id === pickedSpotId);
      if (match) return match.spot;
    }
    return monthSpots[0]?.spot ?? null;
  }, [pickedSpotId, monthSpots]);

  const activeCalibration = useMemo(() => {
    if (!catalog || !currentStateMeta || !activeSpot) return null;
    return resolveSpotCalibration(catalog, currentStateMeta.slug, selectedMonth, activeSpot);
  }, [catalog, currentStateMeta, activeSpot, selectedMonth]);

  const monthSummary =
    catalog && currentStateMeta
      ? (catalog.months[`${currentStateMeta.slug}|${selectedMonth}`] ?? null)
      : null;

  const coverageSummary = currentDataset
    ? summarizeMonthCoverage(currentDataset, selectedMonth)
    : null;

  const { liveProximity, livePoints, liveAgeMin } = useLiveSpotHits(region, activeSpot, showLive);

  const handleStateClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const slug = event.currentTarget.dataset.slug;
      const name = event.currentTarget.dataset.name;
      if (!slug || !name) return;
      setActiveStateSlug(slug);
      setSelectedDistrictId('');
      setSelectedPentad(null);
      setPickedSpotId(null);
      setSpotFlySeq(0);
      if (region !== 'india' || unsupportedState) onSwitchToState(name);
    },
    [region, unsupportedState, onSwitchToState],
  );

  const handleSwitchPunjab = useCallback(() => {
    setActiveStateSlug('punjab');
    setSelectedDistrictId('');
    setSelectedPentad(null);
    setPickedSpotId(null);
    setSpotFlySeq(0);
    onSwitchToState('Punjab');
  }, [onSwitchToState]);

  const handleDistrictChange = useCallback((event: ChangeEvent<HTMLSelectElement>) => {
    setSelectedDistrictId(event.target.value);
    setPickedSpotId(null);
    setSpotFlySeq(0);
  }, []);

  const handleMonthChange = useCallback((event: ChangeEvent<HTMLSelectElement>) => {
    setSelectedMonth(Number(event.target.value));
    setSelectedPentad(null);
    setPickedSpotId(null);
  }, []);

  const handlePentadChange = useCallback((event: ChangeEvent<HTMLSelectElement>) => {
    const val = event.target.value;
    setSelectedPentad(val ? Number(val) : null);
    setPickedSpotId(null);
  }, []);

  const handleQuickSpotClick = useCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.spotId;
    if (id) {
      setPickedSpotId(id);
      setSpotFlySeq((n) => n + 1);
    }
  }, []);

  const handleSelectSpot = useCallback((spot: FireSpot) => {
    setPickedSpotId(spot.id);
    setSpotFlySeq((n) => n + 1);
  }, []);
  const toggleHistorical = useCallback(() => setShowHistorical((prev) => !prev), []);
  const toggleLive = useCallback(() => setShowLive((prev) => !prev), []);

  // Outside India the picker lists the open region's own countries, never Indian states.
  const activeSlug = currentStateMeta?.slug;
  const pickerItems = useMemo<PickerItem[]>(
    () =>
      region === 'india'
        ? supportedStates.map((st) => ({
            slug: st.slug,
            name: st.name,
            pressed: !unsupportedState && activeSlug === st.slug,
          }))
        : countryNames.map((name) => ({ slug: name, name, pressed: name === activeCountry })),
    [region, supportedStates, unsupportedState, activeSlug, countryNames, activeCountry],
  );

  const handleModeRegional = useCallback(() => setViewMode('regional'), []);
  const handleModeSpots = useCallback(() => setViewMode('spots'), []);

  if (region !== 'india' || viewMode === 'regional') {
    const regionLabel = regionNames(`${region}Long`);
    return (
      <section
        aria-labelledby="spots-title"
        className="mt-6 flex flex-col gap-3"
        data-testid="fire-spots"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <SectionHeading
            id="spots-title"
            icon="F"
            title={t('title')}
            subtitle={t('question')}
            large
          />
          {region === 'india' && (
            <ForecastViewToggle
              active="forecast"
              onForecast={handleModeRegional}
              onSpots={handleModeSpots}
            />
          )}
        </div>
        {FORECAST_REGIONS.includes(region) ? (
          <ForecastMapView region={region} regionLabel={regionLabel} />
        ) : (
          <FireSpotsNotBuilt place={regionLabel} region={regionLabel} />
        )}
      </section>
    );
  }

  if (!catalog || !currentStateMeta) return null;

  const monthLabel = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2023, selectedMonth - 1, 1)),
  );
  const pentadLabel = selectedPentad !== null ? pentadDates(selectedPentad, locale) : null;
  const mapBox = selectedDistrict?.b ?? stateShape?.b ?? currentStateMeta.box;
  const mapTitleName = selectedDistrict
    ? `${selectedDistrict.name}, ${currentStateMeta.name}`
    : currentStateMeta.name;
  return (
    <section
      aria-labelledby="spots-title"
      className="mt-6 flex flex-col gap-3"
      data-testid="fire-spots"
    >
      <div>
        <ForecastViewToggle
          active="spots"
          onForecast={handleModeRegional}
          onSpots={handleModeSpots}
        />
      </div>

      <FireSpotsControls
        pickerLabel={region === 'india' ? t('statePicker') : t('placePicker')}
        pickerItems={pickerItems}
        showFilters={region === 'india' && !unsupportedState}
        stateDistricts={stateDistricts}
        selectedDistrictId={selectedDistrictId}
        selectedMonth={selectedMonth}
        activePentads={activePentads}
        selectedPentad={selectedPentad}
        onPick={region === 'india' ? handleStateClick : pickCountry}
        onDistrictChange={handleDistrictChange}
        onMonthChange={handleMonthChange}
        onPentadChange={handlePentadChange}
      />

      {unsupportedState ? (
        <div className="border-line bg-panel flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
          <p className="text-meta text-ink-muted">
            {t('unavailablePlace', { name: selectedPlace!.name })}
          </p>
          <button
            type="button"
            onClick={handleSwitchPunjab}
            className="border-line-strong bg-seg text-meta text-ink hover:bg-chip rounded-md border px-3 py-1.5 font-medium"
          >
            {t('switchPunjab')}
          </button>
        </div>
      ) : (
        <>
          {coverageSummary && (
            <FireSpotsCoverageBar
              coverage={coverageSummary}
              yearMin={catalog.year_min}
              yearMax={catalog.year_max}
              liveStatus={liveProximity.status}
              liveAgeMin={liveAgeMin}
            />
          )}

          {monthSummary && !monthSummary.reliable && (
            <div
              role="status"
              className="border-warn bg-raised flex items-start gap-2 rounded-md border px-3 py-2"
            >
              <Icon icon={ICON.alert} size="sm" className="text-warn mt-0.5 shrink-0" />
              <p className="text-meta text-ink-muted">
                {t('monthSuppressedBanner', {
                  state: currentStateMeta.name,
                  month: monthLabel,
                })}
              </p>
            </div>
          )}

          <p className="text-display text-ink max-w-4xl leading-snug font-semibold">
            {activeSpot && activeCalibration
              ? activeCalibration.reliable && activeCalibration.pct !== null
                ? t('headlineSpot', {
                    state: mapTitleName,
                    pct: activeCalibration.pct,
                    count: Object.keys(
                      getSpotDatesForWindow(activeSpot, selectedMonth, selectedPentad),
                    ).length,
                    total: coverageSummary?.verifiedYears ?? 0,
                    window: pentadLabel ?? monthLabel,
                  })
                : t('headlineSpotUncalibrated', {
                    state: mapTitleName,
                    count: Object.keys(
                      getSpotDatesForWindow(activeSpot, selectedMonth, selectedPentad),
                    ).length,
                    total: coverageSummary?.verifiedYears ?? 0,
                    window: pentadLabel ?? monthLabel,
                  })
              : t('noSpots')}
          </p>

          {activeSpot && currentDataset && activeCalibration && (
            <div className="grid gap-2.5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <FireSpotsMap
                stateName={mapTitleName}
                statePath={stateShape?.d ?? ''}
                box={mapBox}
                selectedDistrict={selectedDistrict}
                spots={monthSpots}
                selectedSpot={activeSpot}
                spotFlySeq={spotFlySeq}
                reliable={activeCalibration.reliable}
                showHistorical={showHistorical}
                showLive={showLive}
                onToggleHistorical={toggleHistorical}
                onToggleLive={toggleLive}
                livePoints={livePoints}
                attribution={districtsCatalog?.attribution ?? null}
                onSelect={handleSelectSpot}
              />
              <FireSpotsCard
                spot={activeSpot}
                dataset={currentDataset}
                month={selectedMonth}
                monthLabel={monthLabel}
                pentad={selectedPentad}
                pentadLabel={pentadLabel}
                calibration={activeCalibration}
                liveSummary={liveProximity}
              />
            </div>
          )}

          {monthSpots.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-micro text-ink-subtle font-mono">{t('topSpotsLabel')}</span>
              {monthSpots.slice(0, 6).map(({ spot, count }) => (
                <button
                  key={spot.id}
                  type="button"
                  data-spot-id={spot.id}
                  onClick={handleQuickSpotClick}
                  className={`text-micro rounded-sm border px-2 py-0.5 font-mono tabular-nums ${
                    activeSpot?.id === spot.id
                      ? 'border-cyan bg-seg text-ink'
                      : 'border-line bg-panel text-ink-muted hover:text-ink'
                  }`}
                >
                  {spot.lat.toFixed(3)}, {spot.lon.toFixed(3)} ({count}/
                  {coverageSummary?.verifiedYears ?? 0})
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
