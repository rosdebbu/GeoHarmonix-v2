'use client';

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Badge } from '@astryxdesign/core/Badge';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { ICON, Icon } from '@/components/ui/icon';
import { SectionHeading } from '@/components/ui/section-heading';
import { formatEpochRange } from '@/lib/workbench/format';
import { loadPlaces, type MapPlace } from '@/lib/workbench/map-search';
import {
  placeCounts,
  placeYearSeries,
  rankStates,
  sanitizePlaces,
  searchPlacesList,
} from '@/lib/workbench/places';
import type { RegionId } from '@/lib/calendar/types';
import type { Epoch } from '@/lib/workbench/types';
import { PlacesList } from './places-list';
import { PlacesMap } from './places-map';
import { YearSquares } from './year-squares';

export function PlacesSection({
  region,
  regionLabel,
  year,
  epoch,
  selectedPlace,
  onPlace,
  onYear,
}: {
  region: RegionId;
  regionLabel: string;
  year: number;
  epoch: Epoch | undefined;
  selectedPlace: MapPlace | null;
  onPlace: (place: MapPlace | null) => void;
  onYear: (year: number) => void;
}) {
  const t = useTranslations('Places');
  const locale = useLocale();
  const fmt = useCallback((n: number) => new Intl.NumberFormat(locale).format(n), [locale]);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const [places, setPlaces] = useState<MapPlace[] | null>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    let live = true;
    void loadPlaces(region).then((rows) => {
      if (live) setPlaces(sanitizePlaces(rows));
    });
    return () => {
      live = false;
    };
  }, [region]);

  const place = useMemo(() => {
    if (!places || !selectedPlace) return null;
    return places.find((item) => item.id === selectedPlace.id) ?? null;
  }, [places, selectedPlace]);

  const countryFilter =
    place?.kind === 'country' ? place.name : place?.kind === 'state' ? place.parent : undefined;

  const ranked = useMemo(
    () => rankStates(places ?? [], year, countryFilter),
    [places, year, countryFilter],
  );
  const allRanked = useMemo(() => rankStates(places ?? [], year), [places, year]);
  const mapStates = useMemo(
    () =>
      (places ?? []).filter(
        (item) => item.kind === 'state' && (!countryFilter || item.parent === countryFilter),
      ),
    [places, countryFilter],
  );

  const results = useMemo(
    () => (places ? searchPlacesList(places, query, year, 10) : []),
    [places, query, year],
  );

  const choose = useCallback(
    (item: MapPlace) => {
      onPlace(item);
      setQuery('');
      setOpen(false);
      inputRef.current?.blur();
    },
    [onPlace],
  );

  const handleClear = useCallback(() => {
    onPlace(null);
    setQuery('');
  }, [onPlace]);

  const handleQueryChange = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    setQuery(event.target.value);
    setActiveIndex(0);
    setOpen(true);
  }, []);

  const handleInputFocus = useCallback(() => setOpen(true), []);
  const handleInputBlur = useCallback(() => {
    window.setTimeout(() => setOpen(false), 120);
  }, []);

  const handleInputKeyDown = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setOpen(true);
        setActiveIndex((idx) => Math.min(idx + 1, Math.max(results.length - 1, 0)));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((idx) => Math.max(idx - 1, 0));
      } else if (event.key === 'Enter' && results[activeIndex]) {
        event.preventDefault();
        choose(results[activeIndex]);
      } else if (event.key === 'Escape') {
        setOpen(false);
      }
    },
    [results, activeIndex, choose],
  );

  const handleOptionMouseDown = useCallback(
    (event: MouseEvent<HTMLLIElement>) => {
      event.preventDefault();
      const id = event.currentTarget.dataset.placeId;
      const hit = results.find((item) => item.id === id);
      if (hit) choose(hit);
    },
    [results, choose],
  );

  const handleOptionMouseEnter = useCallback((event: MouseEvent<HTMLLIElement>) => {
    const idx = Number(event.currentTarget.dataset.index);
    if (Number.isFinite(idx)) setActiveIndex(idx);
  }, []);

  const windowLabel = epoch?.date
    ? `${formatEpochRange(epoch.date, locale)} ${year}`
    : String(year);
  const yearRows = useMemo(() => {
    if (place) return placeYearSeries(place);
    const byYear = new Map<number, [number, number]>();
    for (const item of places ?? []) {
      if (item.kind !== 'country') continue;
      for (const row of placeYearSeries(item)) {
        const prev = byYear.get(row.year) ?? [0, 0];
        byYear.set(row.year, [prev[0] + row.total, prev[1] + row.counted]);
      }
    }
    return [...byYear.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([y, [total, counted]]) => ({ year: y, total, counted }));
  }, [place, places]);

  const headlineText = useMemo(() => {
    if (!places) return t('loading');
    if (place?.kind === 'state') {
      const [, counted] = placeCounts(place, year);
      const myRank = ranked.find((r) => r.place.id === place.id)?.rank ?? 0;
      if (counted === 0) {
        return t('headlineStateZero', { name: place.name, window: windowLabel });
      }
      if (myRank === 1) {
        return t('headlineStateTop', {
          name: place.name,
          country: place.parent,
          window: windowLabel,
          count: fmt(counted),
        });
      }
      return t('headlineStateRank', {
        name: place.name,
        rank: myRank,
        country: place.parent,
        count: fmt(counted),
        window: windowLabel,
      });
    }
    if (place?.kind === 'country') {
      const [, counted] = placeCounts(place, year);
      const top = ranked[0];
      if (!top || counted === 0) {
        return t('headlineCountryZero', { name: place.name, window: windowLabel });
      }
      return t('headlineCountry', {
        name: place.name,
        count: fmt(counted),
        top: top.place.name,
        window: windowLabel,
      });
    }
    const leader = allRanked[0];
    if (!leader || leader.counted === 0) {
      return t('headlineRegionZero', { region: regionLabel, window: windowLabel });
    }
    return t('headlineRegionTop', {
      name: leader.place.name,
      country: leader.place.parent,
      count: fmt(leader.counted),
      window: windowLabel,
    });
  }, [places, place, year, ranked, allRanked, regionLabel, windowLabel, t, fmt]);

  return (
    <section
      aria-labelledby="places-title"
      className="mt-6 flex flex-col gap-3"
      data-testid="regional-intelligence"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <SectionHeading id="places-title" icon="P" title={t('title')} subtitle={t('subtitle')} />
        <div className="relative w-full sm:w-72">
          <div className="border-line-strong bg-canvas flex items-center gap-1.5 rounded-md border px-2.5 py-1.5">
            <Icon icon={ICON.search} size="xs" className="text-ink-subtle shrink-0" />
            <input
              ref={inputRef}
              type="search"
              role="combobox"
              aria-expanded={open}
              aria-controls={listId}
              aria-autocomplete="list"
              aria-label={t('searchLabel')}
              placeholder={t('searchPlaceholder')}
              value={query}
              onChange={handleQueryChange}
              onFocus={handleInputFocus}
              onBlur={handleInputBlur}
              onKeyDown={handleInputKeyDown}
              className="text-meta text-ink placeholder:text-ink-subtle w-full bg-transparent outline-none"
            />
          </div>
          {open && (
            <ul
              id={listId}
              role="listbox"
              className="border-line bg-panel absolute top-full right-0 left-0 z-20 mt-1 max-h-64 overflow-y-auto rounded-md border py-1 shadow-md"
            >
              {!places && (
                <li className="text-micro text-ink-subtle px-2.5 py-1.5">{t('loading')}</li>
              )}
              {places && results.length === 0 && (
                <li className="text-micro text-ink-subtle px-2.5 py-1.5">{t('noMatch')}</li>
              )}
              {results.map((item, idx) => (
                <li
                  key={item.id}
                  role="option"
                  aria-selected={idx === activeIndex}
                  data-place-id={item.id}
                  data-index={idx}
                  onMouseDown={handleOptionMouseDown}
                  onMouseEnter={handleOptionMouseEnter}
                  className={`flex cursor-pointer items-baseline justify-between gap-2 px-2.5 py-1 ${
                    idx === activeIndex ? 'bg-chip' : ''
                  }`}
                >
                  <span className="text-meta min-w-0 truncate">
                    {item.name}
                    <span className="text-micro text-ink-subtle ml-1.5">
                      {item.kind === 'country' ? t('countryTag') : item.parent}
                    </span>
                  </span>
                  <span className="text-micro text-ink-muted shrink-0 font-mono tabular-nums">
                    {fmt(placeCounts(item, year)[1])}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <Badge
          label={
            place
              ? place.kind === 'state'
                ? `${place.parent} › ${place.name}`
                : place.name
              : regionLabel
          }
        />
        <Badge label={windowLabel} />
        {place && (
          <button
            type="button"
            onClick={handleClear}
            className="border-line-strong text-micro text-ink-muted hover:bg-chip hover:text-ink rounded-full border px-2.5 py-0.5 transition-colors"
          >
            {t('clearPlace')}
          </button>
        )}
      </div>

      <p
        className="text-display text-ink max-w-4xl leading-snug font-semibold tracking-tight"
        data-testid="places-headline"
      >
        {headlineText}
      </p>

      {/* Astryx 3-KPI headline summary strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card padding={3} className="border-line/80 bg-panel flex flex-col gap-1 rounded-xl border">
          <Text type="supporting" size="2xs" color="secondary">
            {place ? 'Focused place' : 'Top hotspot state'}
          </Text>
          <Heading level={4} weight="semibold">
            {place ? place.name : (allRanked[0]?.place.name ?? '—')}
          </Heading>
          <Text type="supporting" size="2xs" color="secondary">
            {place
              ? place.kind === 'state'
                ? place.parent
                : regionLabel
              : (allRanked[0]?.place.parent ?? regionLabel)}
          </Text>
        </Card>

        <Card padding={3} className="border-line/80 bg-panel flex flex-col gap-1 rounded-xl border">
          <Text type="supporting" size="2xs" color="secondary">
            Counted detections {'·'} {year}
          </Text>
          <Heading level={3} weight="semibold">
            {fmt(
              place
                ? placeCounts(place, year)[1]
                : allRanked.reduce((sum, item) => sum + item.counted, 0),
            )}
          </Heading>
          <Text type="supporting" size="2xs" color="secondary">
            {windowLabel}
          </Text>
        </Card>

        <Card padding={3} className="border-line/80 bg-panel flex flex-col gap-1 rounded-xl border">
          <Text type="supporting" size="2xs" color="secondary">
            Peak measured year
          </Text>
          <Heading level={3} weight="semibold">
            {(() => {
              const peak = yearRows.reduce<(typeof yearRows)[number] | null>(
                (best, r) => (!best || r.counted > best.counted ? r : best),
                null,
              );
              return peak ? `${peak.year} (${fmt(peak.counted)})` : '—';
            })()}
          </Heading>
          <Text type="supporting" size="2xs" color="secondary">
            {t('yearsActive', {
              active: yearRows.filter((r) => r.counted > 0).length,
              total: yearRows.length,
            })}
          </Text>
        </Card>
      </div>

      <div className="grid gap-3 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <PlacesMap
            region={region}
            year={year}
            states={mapStates}
            selectedId={place?.id ?? null}
            onSelect={choose}
          />
        </div>
        <div className="lg:col-span-5">
          <PlacesList
            ranked={ranked}
            selectedId={place?.id ?? null}
            showCountry={!countryFilter}
            onSelect={choose}
          />
        </div>
      </div>

      <YearSquares rows={yearRows} year={year} onYear={onYear} />

      <details className="border-line bg-panel rounded-lg border">
        <summary className="text-meta text-ink-muted hover:text-ink flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 font-medium">
          <span>{t('tableSummary')}</span>
          <Icon icon={ICON.chevron} size="sm" className="text-ink-subtle shrink-0" />
        </summary>
        <div className="border-line overflow-x-auto border-t p-3">
          <table className="text-meta w-full border-collapse font-mono">
            <thead>
              <tr className="border-line text-ink-subtle border-b text-left">
                <th className="py-1 pr-3">{t('colYear')}</th>
                <th className="py-1 pr-3 text-right">{t('colCounted')}</th>
                <th className="py-1 text-right">{t('colTotal')}</th>
              </tr>
            </thead>
            <tbody>
              {yearRows
                .slice()
                .reverse()
                .map((row) => (
                  <tr key={row.year} className="border-line/50 border-b last:border-0">
                    <td className="py-1 pr-3">{row.year}</td>
                    <td className="py-1 pr-3 text-right tabular-nums">{fmt(row.counted)}</td>
                    <td className="text-ink-subtle py-1 text-right tabular-nums">
                      {fmt(row.total)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          <p className="text-micro text-ink-subtle mt-2">{t('methodNote')}</p>
        </div>
      </details>
    </section>
  );
}
