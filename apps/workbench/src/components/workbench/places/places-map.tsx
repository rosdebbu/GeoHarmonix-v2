'use client';

import { useCallback, useMemo, useState, type MouseEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Badge } from '@astryxdesign/core/Badge';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { MAP_DATA } from '@/lib/workbench/map-data';
import type { MapPlace } from '@/lib/workbench/map-search';
import { placeCounts, shadeLevel } from '@/lib/workbench/places';
import type { RegionId } from '@/lib/calendar/types';

// Astryx calibrated sequential thermal scale (tokens-data) - crisp on dark & light modes
export const HEAT_FILL: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'var(--color-data-gray-5)',
  1: 'var(--color-data-orange-5)',
  2: 'var(--color-data-orange-4)',
  3: 'var(--color-data-orange-3)',
  4: 'var(--color-data-categorical-red)',
};

const HEAT_OPACITY: Record<0 | 1 | 2 | 3 | 4, number> = {
  0: 0.48,
  1: 0.78,
  2: 0.88,
  3: 0.94,
  4: 1,
};

const LEGEND_STEPS: readonly (0 | 1 | 2 | 3 | 4)[] = [0, 1, 2, 3, 4];
const LEGEND_SWATCH: Record<0 | 1 | 2 | 3 | 4, { backgroundColor: string; opacity: number }> = {
  0: { backgroundColor: HEAT_FILL[0], opacity: 0.65 },
  1: { backgroundColor: HEAT_FILL[1], opacity: 0.85 },
  2: { backgroundColor: HEAT_FILL[2], opacity: 0.92 },
  3: { backgroundColor: HEAT_FILL[3], opacity: 0.96 },
  4: { backgroundColor: HEAT_FILL[4], opacity: 1 },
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
  const fmt = useCallback((n: number) => new Intl.NumberFormat(locale).format(n), [locale]);
  const mapRegion = MAP_DATA.regions[region];
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const { max, totalCount } = useMemo(() => {
    let m = 1;
    let sum = 0;
    for (const s of states) {
      const c = placeCounts(s, year)[1];
      if (c > m) m = c;
      sum += c;
    }
    return { max: m, totalCount: sum };
  }, [states, year]);

  const activeHover = useMemo(() => {
    const id = hoveredId ?? selectedId;
    if (!id) return null;
    const found = states.find((s) => s.id === id);
    if (!found) return null;
    const count = placeCounts(found, year)[1];
    const share = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
    return { place: found, count, share };
  }, [hoveredId, selectedId, states, year, totalCount]);

  const handleStateClick = useCallback(
    (event: MouseEvent<SVGPathElement>) => {
      const id = event.currentTarget.dataset.placeId;
      const found = states.find((s) => s.id === id);
      if (found) onSelect(found);
    },
    [states, onSelect],
  );

  const handleStateEnter = useCallback((event: MouseEvent<SVGPathElement>) => {
    setHoveredId(event.currentTarget.dataset.placeId ?? null);
  }, []);

  const handleStateLeave = useCallback(() => setHoveredId(null), []);

  return (
    <Card padding={4} className="border-line/80 bg-panel flex flex-col gap-3 rounded-xl border">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Heading level={4} weight="semibold">
            {t('mapHint')}
          </Heading>
          <Badge label={String(year)} />
        </div>

        <div className="flex items-center gap-2 font-mono">
          <Text type="supporting" size="2xs" color="secondary">
            {t('less')}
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
            {t('more')}
          </Text>
        </div>
      </div>

      <div className="border-line/80 bg-canvas relative overflow-hidden rounded-lg border">
        <svg
          viewBox={`0 0 ${MAP_DATA.width} ${MAP_DATA.height}`}
          role="img"
          aria-label={t('mapAria', { year })}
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
          {states.map((state) => {
            if (!state.d) return null;
            const counted = placeCounts(state, year)[1];
            const level = shadeLevel(counted, max);
            const isSelected = state.id === selectedId;
            const isHover = state.id === hoveredId;
            return (
              <path
                key={state.id}
                d={state.d}
                fill={HEAT_FILL[level]}
                fillOpacity={isHover ? 1 : HEAT_OPACITY[level]}
                stroke={isSelected ? 'var(--cyan)' : isHover ? 'var(--text)' : 'var(--bg)'}
                strokeWidth={isSelected ? 2.2 : isHover ? 1.4 : 0.65}
                data-place-id={state.id}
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

        {/* Live floating glass readout for hovered or selected state */}
        <div className="pointer-events-none absolute right-3 bottom-3 left-3 flex items-end justify-between gap-2">
          {activeHover ? (
            <div className="border-line-strong/80 bg-panel/85 flex items-center gap-3 rounded-lg border px-3 py-2 shadow-lg backdrop-blur-md">
              <div className="flex flex-col">
                <span className="text-meta text-ink font-semibold">{activeHover.place.name}</span>
                <span className="text-micro text-ink-subtle font-mono">
                  {activeHover.place.parent} {'·'} {activeHover.share}% of region
                </span>
              </div>
              <span className="text-subhead text-ink font-mono font-semibold tabular-nums">
                {fmt(activeHover.count)}
              </span>
            </div>
          ) : (
            <span className="border-line/70 bg-panel/75 text-micro text-ink-subtle rounded-full border px-2.5 py-1 font-mono backdrop-blur-md">
              Hover or click any state to inspect
            </span>
          )}
        </div>
      </div>
    </Card>
  );
}
