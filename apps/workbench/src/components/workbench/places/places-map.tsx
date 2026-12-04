'use client';

import { useCallback, type MouseEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { MAP_DATA } from '@/lib/workbench/map-data';
import type { MapPlace } from '@/lib/workbench/map-search';
import { placeCounts, shadeLevel } from '@/lib/workbench/places';
import type { RegionId } from '@/lib/calendar/types';

const SHADE_FILL: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'var(--raised)',
  1: 'var(--amber)',
  2: 'var(--amber)',
  3: 'var(--fire)',
  4: 'var(--raw)',
};

const SHADE_OPACITY: Record<0 | 1 | 2 | 3 | 4, number> = {
  0: 0.7,
  1: 0.35,
  2: 0.65,
  3: 0.85,
  4: 1,
};

export function PlacesMap({
  region,
  year,
  states,
  selectedId,
  onSelect,
}: {
  region: RegionId;
  year: number;
  states: readonly MapPlace[];
  selectedId: string | null;
  onSelect: (place: MapPlace) => void;
}) {
  const t = useTranslations('Places');
  const locale = useLocale();
  const fmt = (n: number) => new Intl.NumberFormat(locale).format(n);
  const mapRegion = MAP_DATA.regions[region];

  const counts = states.map((state) => placeCounts(state, year)[1]);
  const max = Math.max(...counts, 1);

  const handleStateClick = useCallback(
    (event: MouseEvent<SVGPathElement>) => {
      const id = event.currentTarget.dataset.placeId;
      const found = states.find((s) => s.id === id);
      if (found) onSelect(found);
    },
    [states, onSelect],
  );

  return (
    <div className="border-line bg-panel flex flex-col gap-2 rounded-lg border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-meta text-ink-muted font-medium">{t('mapHint')}</span>
        <span className="text-micro text-ink-subtle flex items-center gap-1.5 font-mono">
          <span>{t('less')}</span>
          <span className="bg-raised border-line inline-block size-2.5 rounded-xs border" />
          <span className="bg-amber/40 inline-block size-2.5 rounded-xs" />
          <span className="bg-fire inline-block size-2.5 rounded-xs" />
          <span className="bg-raw inline-block size-2.5 rounded-xs" />
          <span>{t('more')}</span>
        </span>
      </div>
      <div className="border-line bg-canvas overflow-hidden rounded-md border">
        <svg
          viewBox={`0 0 ${MAP_DATA.width} ${MAP_DATA.height}`}
          role="img"
          aria-label={t('mapAria', { year })}
          className="block max-h-80 w-full"
        >
          <path
            d={mapRegion.landPath}
            fill="var(--raised)"
            stroke="var(--line)"
            strokeWidth={0.6}
          />
          {states.map((state) => {
            if (!state.d) return null;
            const counted = placeCounts(state, year)[1];
            const level = shadeLevel(counted, max);
            const active = state.id === selectedId;
            return (
              <path
                key={state.id}
                d={state.d}
                fill={SHADE_FILL[level]}
                fillOpacity={SHADE_OPACITY[level]}
                stroke={active ? 'var(--cyan)' : 'var(--bg)'}
                strokeWidth={active ? 2 : 0.6}
                data-place-id={state.id}
                onClick={handleStateClick}
                className="cursor-pointer transition-opacity hover:opacity-90"
              >
                <title>{`${state.name} (${state.parent}): ${fmt(counted)}`}</title>
              </path>
            );
          })}
          <path
            d={mapRegion.borders}
            fill="none"
            stroke="var(--line-strong)"
            strokeWidth={0.7}
            pointerEvents="none"
          />
        </svg>
      </div>
    </div>
  );
}
