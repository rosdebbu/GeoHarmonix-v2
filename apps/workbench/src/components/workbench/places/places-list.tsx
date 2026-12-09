'use client';

import { useCallback, type MouseEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Badge } from '@astryxdesign/core/Badge';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import type { MapPlace } from '@/lib/workbench/map-search';
import { shadeLevel, type RankedPlace } from '@/lib/workbench/places';
import { HEAT_FILL } from './places-map';

export function PlacesList({
  ranked,
  selectedId,
  showCountry,
  onSelect,
}: {
  ranked: readonly RankedPlace[];
  selectedId: string | null;
  showCountry: boolean;
  onSelect: (place: MapPlace) => void;
}) {
  const t = useTranslations('Places');
  const locale = useLocale();
  const fmt = (n: number) => new Intl.NumberFormat(locale).format(n);

  const visible = ranked.slice(0, 14);
  const topCount = Math.max(visible[0]?.counted ?? 0, 1);

  const handleClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const id = event.currentTarget.dataset.placeId;
      const hit = ranked.find((row) => row.place.id === id);
      if (hit) onSelect(hit.place);
    },
    [ranked, onSelect],
  );

  return (
    <Card padding={4} className="border-line/80 bg-panel flex flex-col gap-3 rounded-xl border">
      <div className="flex items-center justify-between gap-2">
        <Heading level={4} weight="semibold">
          {t('rankTitle')}
        </Heading>
        <Badge label={t('rankCount', { count: ranked.length })} />
      </div>
      {visible.length === 0 ? (
        <Text type="supporting" color="secondary">
          {t('noStates')}
        </Text>
      ) : (
        <ol className="flex max-h-96 flex-col gap-1.5 overflow-y-auto pr-0.5">
          {visible.map((row) => {
            const active = row.place.id === selectedId;
            const widthPct = row.counted > 0 ? Math.max((row.counted / topCount) * 100, 3) : 0;
            const level = shadeLevel(row.counted, topCount);
            return (
              <li key={row.place.id}>
                <button
                  type="button"
                  data-place-id={row.place.id}
                  aria-pressed={active}
                  onClick={handleClick}
                  className={`relative flex w-full items-center justify-between gap-2 overflow-hidden rounded-lg border px-2.5 py-2 text-left transition-all ${
                    active
                      ? 'border-cyan bg-seg text-ink shadow-xs'
                      : 'border-line/70 bg-canvas/80 text-ink-muted hover:border-line-strong hover:bg-chip hover:text-ink'
                  }`}
                >
                  <span className="flex min-w-0 items-baseline gap-2">
                    <span className="text-micro text-ink-subtle w-5 shrink-0 font-mono tabular-nums">
                      #{row.rank}
                    </span>
                    <span className="text-meta text-ink truncate font-medium">
                      {row.place.name}
                    </span>
                    {showCountry && row.place.parent && (
                      <span className="text-micro text-ink-subtle hidden truncate sm:inline">
                        {row.place.parent}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-2.5">
                    <span
                      className="bg-raised/80 hidden h-1.5 w-20 overflow-hidden rounded-full sm:block"
                      aria-hidden="true"
                    >
                      <svg
                        viewBox="0 0 100 6"
                        preserveAspectRatio="none"
                        className="block size-full"
                      >
                        <rect
                          x={0}
                          y={0}
                          width={widthPct}
                          height={6}
                          fill={active ? 'var(--cyan)' : HEAT_FILL[level]}
                          rx={3}
                        />
                      </svg>
                    </span>
                    <span className="text-meta text-ink min-w-12 text-right font-mono font-semibold tabular-nums">
                      {fmt(row.counted)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
