'use client';

import { useCallback, type MouseEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { MapPlace } from '@/lib/workbench/map-search';
import type { RankedPlace } from '@/lib/workbench/places';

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
    <div className="border-line bg-panel flex flex-col gap-2 rounded-lg border p-3">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-body font-semibold">{t('rankTitle')}</h3>
        <span className="text-micro text-ink-subtle font-mono">
          {t('rankCount', { count: ranked.length })}
        </span>
      </div>
      {visible.length === 0 ? (
        <p className="text-meta text-ink-subtle py-4">{t('noStates')}</p>
      ) : (
        <ol className="flex max-h-80 flex-col gap-1 overflow-y-auto pr-0.5">
          {visible.map((row) => {
            const active = row.place.id === selectedId;
            const widthPct = row.counted > 0 ? Math.max((row.counted / topCount) * 100, 2) : 0;
            return (
              <li key={row.place.id}>
                <button
                  type="button"
                  data-place-id={row.place.id}
                  aria-pressed={active}
                  onClick={handleClick}
                  className={`relative flex w-full items-center justify-between gap-2 overflow-hidden rounded-md border px-2.5 py-1.5 text-left transition-colors ${
                    active
                      ? 'border-cyan bg-seg text-ink'
                      : 'border-line bg-canvas text-ink-muted hover:bg-chip hover:text-ink'
                  }`}
                >
                  <span className="flex min-w-0 items-baseline gap-2">
                    <span className="text-micro text-ink-subtle w-5 shrink-0 font-mono tabular-nums">
                      {row.rank}
                    </span>
                    <span className="text-meta truncate font-medium">{row.place.name}</span>
                    {showCountry && row.place.parent && (
                      <span className="text-micro text-ink-subtle hidden truncate sm:inline">
                        {row.place.parent}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span
                      className="bg-raised hidden h-1.5 w-16 overflow-hidden rounded-full sm:block"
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
                          fill={active ? 'var(--cyan)' : 'var(--fire)'}
                          rx={3}
                        />
                      </svg>
                    </span>
                    <span className="text-meta min-w-12 text-right font-mono font-semibold tabular-nums">
                      {fmt(row.counted)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
