'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type MouseEvent,
} from 'react';
import dynamic from 'next/dynamic';
import { useLocale, useTranslations } from 'next-intl';
import { pentadDates } from '@/lib/calendar/pentad';
import type { RegionId } from '@/lib/calendar/types';
import {
  bandOf,
  FORECAST_PALETTE,
  loadForecastCells,
  loadForecastMeta,
  loadForecastWindow,
  windowOfDate,
  type ForecastCells,
  type ForecastMeta,
  type ForecastWindow,
} from '@/lib/workbench/forecast-grid';
import { lonLatBox } from '@/lib/workbench/map-geo';
import { loadPlaces, type MapPlace } from '@/lib/workbench/map-search';
import {
  CELL_HIDDEN,
  svgPathToLonLatRings,
  type MapBaseId,
  type MapCells,
  type MapOutline,
} from '@/lib/workbench/tile-sources';
import { NasaMap } from '../nasa-map';
import { ForecastCard, type CellReading } from './forecast-card';

type Mode = 'outlook' | 'said' | 'actual';
type View = 'flat' | '3d';
const Forecast3DMap = dynamic(() => import('./forecast-3d-map').then((m) => m.Forecast3DMap), {
  ssr: false,
});
const NO_POINTS: never[] = [];
const NO_HOVER = () => undefined;
const BASES: readonly MapBaseId[] = ['street', 'satellite'];
const selectClass = 'border-line-strong bg-panel text-meta text-ink rounded-md border px-2 py-1';

/** The forecast map: one coloured hexagon per ~36 km² of land, a 5-day window, zoomable. */
export function ForecastMapView({
  region,
  regionLabel,
}: {
  region: RegionId;
  regionLabel: string;
}) {
  const t = useTranslations('Forecast');
  const locale = useLocale();
  const [meta, setMeta] = useState<ForecastMeta | null>(null);
  const [cells, setCells] = useState<ForecastCells | null>(null);
  const [places, setPlaces] = useState<MapPlace[]>([]);
  const [windowIndex, setWindowIndex] = useState(() => windowOfDate(new Date()));
  const [data, setData] = useState<ForecastWindow | null>(null);
  const [mode, setMode] = useState<Mode>('outlook');
  const [view, setView] = useState<View>('flat');
  const [base, setBase] = useState<MapBaseId>('street');
  const [country, setCountry] = useState('');
  const [stateName, setStateName] = useState('');
  const [hover, setHover] = useState<{ index: number; x: number; y: number } | null>(null);
  const [picked, setPicked] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    void Promise.all([
      loadForecastMeta(region),
      loadForecastCells(region),
      loadPlaces(region),
    ]).then(([m, c, p]) => {
      if (!live) return;
      setMeta(m);
      setCells(c);
      setPlaces(p);
    });
    return () => {
      live = false;
    };
  }, [region]);

  useEffect(() => {
    if (!meta) return;
    let live = true;
    void loadForecastWindow(region, windowIndex, meta.cells).then((w) => {
      if (live) setData(w);
    });
    return () => {
      live = false;
    };
  }, [region, windowIndex, meta]);

  const countries = useMemo(() => places.filter((p) => p.kind === 'country'), [places]);
  const states = useMemo(
    () => places.filter((p) => p.kind === 'state' && p.parent === country),
    [places, country],
  );

  const mapCells = useMemo<MapCells | undefined>(() => {
    if (!meta || !cells || !data) return undefined;
    const n = meta.cells;
    const level = new Uint8Array(n);
    for (let i = 0; i < n; i += 1) {
      level[i] =
        mode === 'actual'
          ? data.actual[i]
            ? 5
            : CELL_HIDDEN
          : bandOf(((mode === 'said' ? data.said : data.outlook)[i]! * 100) / meta.scale);
    }
    return {
      lat: cells.lat,
      lon: cells.lon,
      level,
      palette: FORECAST_PALETTE,
      edgeKm: meta.edgeKm,
    };
  }, [meta, cells, data, mode]);

  const reading = useCallback(
    (index: number | null): CellReading | null =>
      index === null || !meta || !cells || !data
        ? null
        : {
            lat: cells.lat[index]!,
            lon: cells.lon[index]!,
            outlook: (data.outlook[index]! * 100) / meta.scale,
            said: (data.said[index]! * 100) / meta.scale,
            burned: data.actual[index] === 1,
          },
    [meta, cells, data],
  );

  const outlines = useMemo<MapOutline[]>(() => {
    const rings = places
      .filter((p) => p.kind === 'state' && p.d)
      .flatMap((p) => svgPathToLonLatRings(p.d, region));
    const style =
      typeof document === 'undefined' ? null : getComputedStyle(document.documentElement);
    return [
      {
        rings,
        color: style?.getPropertyValue('--line-strong').trim() || '#524d48',
        lineWidth: 0.8,
      },
    ];
  }, [places, region]);

  const target = useMemo(() => {
    const place =
      states.find((p) => p.name === stateName) ?? countries.find((p) => p.name === country);
    return place ? { key: `place:${region}:${place.id}`, box: lonLatBox(region, place.b) } : null;
  }, [states, countries, stateName, country, region]);

  const handleHover = useCallback((index: number | null, at?: { x: number; y: number }) => {
    setHover(index !== null && at ? { index, x: at.x, y: at.y } : null);
  }, []);
  const handlePick = useCallback((index: number | null) => setPicked(index), []);
  const handleView = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => setView(e.currentTarget.dataset.view as View),
    [],
  );
  const handleBase = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => setBase(e.currentTarget.dataset.base as MapBaseId),
    [],
  );
  const handleMode = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => setMode(e.currentTarget.dataset.mode as Mode),
    [],
  );
  const tipStyle = useMemo<CSSProperties | undefined>(
    () =>
      hover ? { left: Math.min(hover.x + 12, 420), top: Math.max(8, hover.y - 12) } : undefined,
    [hover],
  );
  const handleWindow = useCallback((e: ChangeEvent<HTMLSelectElement>) => {
    setWindowIndex(Number(e.target.value));
    setPicked(null);
  }, []);
  const handleCountry = useCallback((e: ChangeEvent<HTMLSelectElement>) => {
    setCountry(e.target.value);
    setStateName('');
  }, []);
  const handleState = useCallback(
    (e: ChangeEvent<HTMLSelectElement>) => setStateName(e.target.value),
    [],
  );

  if (!meta || !cells) return <p className="text-meta text-ink-muted">{t('loading')}</p>;

  const year = meta.replayYear;
  const modes: [Mode, string][] = [
    ['outlook', t('modeOutlook')],
    ['said', t('modeSaid', { year })],
    ['actual', t('modeBurned', { year })],
  ];
  const hovered = reading(hover?.index ?? null);
  const tip =
    hovered && hover ? (
      <div
        role="status"
        style={tipStyle}
        className="border-line bg-panel/95 text-micro pointer-events-none absolute z-20 rounded-md border px-2 py-1 font-mono shadow-sm"
      >
        <p className="text-ink font-semibold tabular-nums">
          {mode === 'said' ? hovered.said.toFixed(1) : hovered.outlook.toFixed(1)}%
        </p>
        {mode === 'actual' && (
          <p className="text-ink-muted">{hovered.burned ? t('burned') : t('noFire')}</p>
        )}
      </div>
    ) : null;
  const pill = (on: boolean) =>
    `text-meta h-6 rounded-sm px-2.5 font-medium ${on ? 'bg-seg text-ink' : 'text-ink-subtle hover:text-ink'}`;
  const groupClass = 'border-line-strong inline-flex gap-0.5 rounded-md border p-0.5';

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label={t('viewLabel')} className={groupClass}>
          {(['flat', '3d'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              data-view={v}
              onClick={handleView}
              className={pill(view === v)}
            >
              {v === 'flat' ? t('viewFlat') : t('view3d')}
            </button>
          ))}
        </div>
        {view === '3d' && (
          <div role="group" aria-label={t('baseLabel')} className={groupClass}>
            {BASES.map((b) => (
              <button
                key={b}
                type="button"
                aria-pressed={base === b}
                data-base={b}
                onClick={handleBase}
                className={pill(base === b)}
              >
                {b === 'street' ? t('baseStreet') : t('baseSatellite')}
              </button>
            ))}
          </div>
        )}
        <div role="group" aria-label={t('modeLabel')} className={groupClass}>
          {modes.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={mode === id}
              data-mode={id}
              onClick={handleMode}
              className={pill(mode === id)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="text-micro text-ink-muted inline-flex items-center gap-1.5">
          <span>{t('windowLabel')}</span>
          <select
            aria-label={t('windowLabel')}
            value={windowIndex}
            onChange={handleWindow}
            className={`${selectClass} font-mono`}
          >
            {Array.from({ length: meta.windows }, (_, w) => (
              <option key={w} value={w}>
                {pentadDates(w + 1, locale)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-micro text-ink-muted inline-flex items-center gap-1.5">
          <span>{t('countryLabel')}</span>
          <select
            aria-label={t('countryLabel')}
            value={country}
            onChange={handleCountry}
            className={selectClass}
          >
            <option value="">{regionLabel}</option>
            {countries.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        {states.length > 0 && (
          <label className="text-micro text-ink-muted inline-flex items-center gap-1.5">
            <span>{t('stateLabel')}</span>
            <select
              aria-label={t('stateLabel')}
              value={stateName}
              onChange={handleState}
              className={selectClass}
            >
              <option value="">{t('allPlaces')}</option>
              {states.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {view === '3d' && <p className="text-micro text-ink-subtle">{t('hint3d')}</p>}

      <div className="grid gap-2.5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="border-line bg-panel rounded-lg border p-3">
          <div className="tablet:h-[32rem] relative h-[26rem] w-full lg:h-[min(44rem,78vh)]">
            {view === '3d' ? (
              <Forecast3DMap
                region={region}
                cells={mapCells}
                base={base}
                box={target?.box ?? null}
                onCellHover={handleHover}
                onCellPick={handlePick}
              >
                {tip}
              </Forecast3DMap>
            ) : (
              <NasaMap
                region={region}
                bases={BASES}
                defaultBase="street"
                dock="right"
                fill
                points={NO_POINTS}
                from={-Infinity}
                to={Infinity}
                ageLegend={false}
                outlines={outlines}
                cells={mapCells}
                target={target}
                onHover={NO_HOVER}
                onCellHover={handleHover}
                onCellPick={handlePick}
              >
                {tip}
              </NasaMap>
            )}
          </div>
        </div>
        <ForecastCard
          meta={meta}
          regionLabel={regionLabel}
          mode={mode}
          reading={reading(picked ?? hover?.index ?? null)}
        />
      </div>
    </div>
  );
}
