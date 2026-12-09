'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type MouseEvent,
} from 'react';
import { useLocale } from 'next-intl';
import { Badge } from '@astryxdesign/core/Badge';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import type { RegionId } from '@/lib/calendar/types';
import type { Feed } from '@/lib/nasa-feed';
import { MAP_DATA } from '@/lib/workbench/map-data';
import { loadPlaces, type MapPlace } from '@/lib/workbench/map-search';
import { sanitizePlaces } from '@/lib/workbench/places';
import {
  buildPlaceForecast,
  forecastShadeLevel,
  type PlaceForecastReport,
  type RiskTier,
} from '@/lib/workbench/fire-return-report';
import { HEAT_FILL } from '../places/places-map';
import { PlaceForecastReportCard } from './place-forecast-report-card';

const TIER_LABEL: Record<RiskTier, string> = {
  high: 'High return likelihood',
  elevated: 'Elevated return likelihood',
  moderate: 'Moderate return likelihood',
  low: 'Low return likelihood',
};

const TREND_LABEL: Record<PlaceForecastReport['trend'], string> = {
  rising: 'Recent 5-yr rising',
  steady: 'Recent 5-yr steady',
  easing: 'Recent 5-yr easing',
};

const LEGEND_STEPS: readonly (0 | 1 | 2 | 3 | 4)[] = [0, 1, 2, 3, 4];
const LEGEND_SWATCH: Record<0 | 1 | 2 | 3 | 4, { backgroundColor: string }> = {
  0: { backgroundColor: HEAT_FILL[0] },
  1: { backgroundColor: HEAT_FILL[1] },
  2: { backgroundColor: HEAT_FILL[2] },
  3: { backgroundColor: HEAT_FILL[3] },
  4: { backgroundColor: HEAT_FILL[4] },
};

export function RegionForecastView({
  region,
  regionLabel,
  selectedPlace,
  feed,
}: {
  region: RegionId;
  regionLabel: string;
  selectedPlace: MapPlace | null;
  feed: Feed | null;
}) {
  const locale = useLocale();
  const fmt = useCallback((n: number) => new Intl.NumberFormat(locale).format(n), [locale]);
  const [places, setPlaces] = useState<MapPlace[] | null>(null);
  const [pickedCountry, setPickedCountry] = useState<{ region: RegionId; name: string } | null>(
    null,
  );
  const [pickedState, setPickedState] = useState<{ region: RegionId; id: string } | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void loadPlaces(region).then((rows) => {
      if (live) setPlaces(sanitizePlaces(rows));
    });
    return () => {
      live = false;
    };
  }, [region]);

  const countries = useMemo(() => {
    if (!places) return [];
    const byCountry = new Set<string>();
    for (const p of places) {
      if (p.kind === 'state' && p.parent) byCountry.add(p.parent);
    }
    return [...byCountry].sort((a, b) => a.localeCompare(b));
  }, [places]);

  const placeCountry =
    selectedPlace?.kind === 'country' ? selectedPlace.name : (selectedPlace?.parent ?? '');
  const activeCountry = useMemo(() => {
    const chosen = pickedCountry?.region === region ? pickedCountry.name : '';
    return [chosen, placeCountry].find((c) => c && countries.includes(c)) ?? countries[0] ?? '';
  }, [pickedCountry, region, placeCountry, countries]);

  const countryReports = useMemo(() => {
    if (!places || !activeCountry) return [];
    return places
      .filter((p) => p.kind === 'state' && p.parent === activeCountry)
      .map(buildPlaceForecast)
      .sort((a, b) => b.forecastPct - a.forecastPct || b.totalCounted - a.totalCounted);
  }, [places, activeCountry]);

  const activeReport = useMemo(() => {
    if (countryReports.length === 0) return null;
    const chosenId = pickedState?.region === region ? pickedState.id : '';
    const externalId = selectedPlace?.kind === 'state' ? selectedPlace.id : '';
    return (
      countryReports.find((r) => r.place.id === chosenId) ??
      countryReports.find((r) => r.place.id === externalId) ??
      countryReports[0]!
    );
  }, [countryReports, pickedState, region, selectedPlace]);

  const hoveredReport = useMemo(() => {
    const id = hoveredId ?? activeReport?.place.id ?? null;
    return id ? (countryReports.find((r) => r.place.id === id) ?? null) : null;
  }, [hoveredId, activeReport, countryReports]);

  const handleCountryClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const name = event.currentTarget.dataset.country;
      if (!name) return;
      setPickedCountry({ region, name });
      setPickedState(null);
      setHoveredId(null);
    },
    [region],
  );

  const handleStateSelect = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) => {
      if (event.target.value) setPickedState({ region, id: event.target.value });
    },
    [region],
  );

  const handleStateClick = useCallback(
    (event: MouseEvent<HTMLElement | SVGPathElement>) => {
      const id = event.currentTarget.dataset.stateId;
      if (id) setPickedState({ region, id });
    },
    [region],
  );

  const handleStateEnter = useCallback((event: MouseEvent<SVGPathElement>) => {
    setHoveredId(event.currentTarget.dataset.stateId ?? null);
  }, []);

  const handleStateLeave = useCallback(() => setHoveredId(null), []);

  const mapRegion = MAP_DATA.regions[region];
  const liveSensorsReporting = useMemo(() => {
    if (!feed || feed.keyMissing) return 0;
    return feed.sensors.filter((s) => !s.error && s.recent.length > 0).length;
  }, [feed]);
  const liveTotal24h = useMemo(() => {
    if (!feed || feed.keyMissing) return 0;
    return feed.sensors.reduce((sum, s) => sum + s.recent.length, 0);
  }, [feed]);

  if (!places) {
    return (
      <Card padding={4} className="border-line/80 bg-panel rounded-xl border">
        <Text type="supporting" color="secondary">
          Loading historical satellite records for {regionLabel}...
        </Text>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Country & State Selector Bar */}
      <Card
        padding={3}
        className="border-line/80 bg-panel flex flex-wrap items-center gap-3 rounded-xl border"
      >
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Country">
          {countries.map((country) => {
            const active = country === activeCountry;
            return (
              <button
                key={country}
                type="button"
                data-country={country}
                aria-pressed={active}
                onClick={handleCountryClick}
                className={`text-meta rounded-full border px-3 py-1 font-medium transition-colors ${
                  active
                    ? 'border-amber/70 bg-amber/15 text-ink'
                    : 'border-line bg-canvas text-ink-muted hover:border-line-strong hover:text-ink'
                }`}
              >
                {country}
              </button>
            );
          })}
        </div>

        <label className="ml-auto flex items-center gap-2">
          <Text type="supporting" size="2xs" color="secondary">
            State / Province
          </Text>
          <select
            value={activeReport?.place.id ?? ''}
            onChange={handleStateSelect}
            className="border-line-strong bg-canvas text-meta text-ink rounded-lg border px-2.5 py-1.5 outline-none"
          >
            {countryReports.map((r) => (
              <option key={r.place.id} value={r.place.id}>
                {r.place.name} ({r.forecastPct}%)
              </option>
            ))}
          </select>
        </label>
      </Card>

      {/* 3 Astryx Summary KPI Cards */}
      {activeReport && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Card
            padding={3}
            className="border-line/80 bg-panel flex flex-col gap-1 rounded-xl border"
          >
            <Text type="supporting" size="2xs" color="secondary">
              Next-season return likelihood {'·'} {activeReport.place.name}
            </Text>
            <div className="flex items-baseline gap-2">
              <Heading level={2} weight="semibold">
                {activeReport.forecastPct}%
              </Heading>
              <Badge label={TIER_LABEL[activeReport.tier]} />
            </div>
            <Text type="supporting" size="2xs" color="secondary" hasTabularNumbers>
              Estimated range: {activeReport.rangeLow}%{'–'}
              {activeReport.rangeHigh}% (2026{'–'}2027)
            </Text>
          </Card>

          <Card
            padding={3}
            className="border-line/80 bg-panel flex flex-col gap-1 rounded-xl border"
          >
            <Text type="supporting" size="2xs" color="secondary">
              Past fire track record (2001{'–'}2025)
            </Text>
            <div className="flex items-baseline gap-2">
              <Heading level={3} weight="semibold">
                {activeReport.yearsWithFire} / {activeReport.measuredYears} yrs
              </Heading>
              <Badge label={TREND_LABEL[activeReport.trend]} />
            </div>
            <Text type="supporting" size="2xs" color="secondary" hasTabularNumbers>
              {activeReport.peakYear
                ? `Peak ${activeReport.peakYear} (${fmt(activeReport.peakCount)}) · ${fmt(activeReport.totalCounted)} total`
                : 'No historical fire detections recorded'}
            </Text>
          </Card>

          <Card
            padding={3}
            className="border-line/80 bg-panel flex flex-col gap-1 rounded-xl border"
          >
            <Text type="supporting" size="2xs" color="secondary">
              Satellites observing {activeCountry}
            </Text>
            <Heading level={4} weight="semibold">
              MODIS C6.1 + VIIRS 375 m
            </Heading>
            <Text type="supporting" size="2xs" color="secondary">
              {feed && !feed.keyMissing
                ? `Live 72h feed: ${liveSensorsReporting} satellites active (${fmt(liveTotal24h)} regional hits)`
                : 'Terra/Aqua, Suomi NPP, NOAA-20 & NOAA-21 archive'}
            </Text>
          </Card>
        </div>
      )}

      {/* Main 7/5 Interactive Risk Map + Full Place Report */}
      <div className="grid gap-3 lg:grid-cols-12">
        <Card
          padding={4}
          className="border-line/80 bg-panel flex flex-col gap-3 rounded-xl border lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Heading level={4} weight="semibold">
                {activeCountry} {'·'} Fire Return Likelihood Map
              </Heading>
              <Badge label={`${countryReports.length} states`} />
            </div>
            <div className="flex items-center gap-1.5 font-mono">
              <Text type="supporting" size="2xs" color="secondary">
                Low
              </Text>
              <div className="border-line/70 bg-canvas/80 flex items-center gap-0.5 rounded-full border p-0.5">
                {LEGEND_STEPS.map((lvl) => (
                  <span
                    key={lvl}
                    aria-hidden="true"
                    className="h-2 w-4 first:rounded-l-full last:rounded-r-full"
                    style={LEGEND_SWATCH[lvl]}
                  />
                ))}
              </div>
              <Text type="supporting" size="2xs" color="secondary">
                High
              </Text>
            </div>
          </div>

          <div className="border-line/80 bg-canvas relative overflow-hidden rounded-lg border">
            <svg
              viewBox={`0 0 ${MAP_DATA.width} ${MAP_DATA.height}`}
              role="img"
              aria-label={`${activeCountry} fire return forecast map`}
              className="block h-80 w-full sm:h-96"
            >
              <path
                d={mapRegion.graticule}
                fill="none"
                stroke="var(--map-grat)"
                strokeWidth={0.7}
                pointerEvents="none"
              />
              <path
                d={mapRegion.landPath}
                fill="var(--map-land)"
                stroke="var(--line)"
                strokeWidth={0.7}
              />
              {countryReports.map((rep) => {
                if (!rep.place.d) return null;
                const lvl = forecastShadeLevel(rep.forecastPct);
                const isSelected = rep.place.id === activeReport?.place.id;
                const isHover = rep.place.id === hoveredId;
                return (
                  <path
                    key={rep.place.id}
                    d={rep.place.d}
                    fill={HEAT_FILL[lvl]}
                    fillOpacity={isHover ? 1 : lvl === 0 ? 0.45 : 0.86}
                    stroke={isSelected ? 'var(--cyan)' : isHover ? 'var(--text)' : 'var(--bg)'}
                    strokeWidth={isSelected ? 2.2 : isHover ? 1.4 : 0.65}
                    data-state-id={rep.place.id}
                    onClick={handleStateClick}
                    onMouseEnter={handleStateEnter}
                    onMouseLeave={handleStateLeave}
                    className="cursor-pointer transition-all duration-150"
                  />
                );
              })}
              <path
                d={mapRegion.borders}
                fill="none"
                stroke="var(--line-strong)"
                strokeWidth={0.8}
                pointerEvents="none"
              />
            </svg>

            {hoveredReport && (
              <div className="pointer-events-none absolute bottom-3 left-3">
                <div className="border-line-strong/80 bg-panel/85 flex items-center gap-3 rounded-lg border px-3 py-2 shadow-lg backdrop-blur-md">
                  <div className="flex flex-col">
                    <span className="text-meta text-ink font-semibold">
                      {hoveredReport.place.name}
                    </span>
                    <span className="text-micro text-ink-subtle font-mono">
                      {hoveredReport.yearsWithFire}/{hoveredReport.measuredYears} yrs {'·'}{' '}
                      {activeCountry}
                    </span>
                  </div>
                  <span className="text-subhead text-ink font-mono font-semibold tabular-nums">
                    {hoveredReport.forecastPct}%
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Clickable top-risk states strip for quick switching */}
          <div className="flex flex-wrap gap-1.5">
            {countryReports.slice(0, 8).map((rep) => {
              const selected = rep.place.id === activeReport?.place.id;
              return (
                <button
                  key={rep.place.id}
                  type="button"
                  data-state-id={rep.place.id}
                  onClick={handleStateClick}
                  className={`text-micro rounded-full border px-2.5 py-1 font-mono transition-colors ${
                    selected
                      ? 'border-cyan bg-seg text-ink font-semibold'
                      : 'border-line/80 bg-canvas text-ink-muted hover:border-line-strong hover:text-ink'
                  }`}
                >
                  {rep.place.name} {'·'} {rep.forecastPct}%
                </button>
              );
            })}
          </div>
        </Card>

        {activeReport && (
          <PlaceForecastReportCard
            report={activeReport}
            country={activeCountry}
            regionLabel={regionLabel}
            fmt={fmt}
          />
        )}
      </div>
    </div>
  );
}
