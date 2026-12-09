'use client';

import { useCallback, useMemo, useState, type MouseEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Badge } from '@astryxdesign/core/Badge';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { shadeLevel, type PlaceYearRow } from '@/lib/workbench/places';
import { HEAT_FILL } from './places-map';

export function YearSquares({
  rows,
  year,
  onYear,
}: {
  rows: readonly PlaceYearRow[];
  year: number;
  onYear: (year: number) => void;
}) {
  const t = useTranslations('Places');
  const locale = useLocale();
  const fmt = useCallback((n: number) => new Intl.NumberFormat(locale).format(n), [locale]);
  const [hoverYear, setHoverYear] = useState<number | null>(null);

  const max = useMemo(() => Math.max(...rows.map((r) => r.counted), 1), [rows]);
  const activeCount = useMemo(() => rows.filter((r) => r.counted > 0).length, [rows]);
  const focused = useMemo(
    () => rows.find((r) => r.year === (hoverYear ?? year)) ?? rows.at(-1) ?? null,
    [rows, hoverYear, year],
  );

  const handleClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const value = Number(event.currentTarget.dataset.year);
      if (Number.isFinite(value)) onYear(value);
    },
    [onYear],
  );

  const handleEnter = useCallback((event: MouseEvent<HTMLButtonElement>) => {
    const value = Number(event.currentTarget.dataset.year);
    if (Number.isFinite(value)) setHoverYear(value);
  }, []);

  const handleLeave = useCallback(() => setHoverYear(null), []);

  return (
    <Card padding={4} className="border-line/80 bg-panel flex flex-col gap-3 rounded-xl border">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Heading level={4} weight="semibold">
            {t('yearsLabel')}
          </Heading>
          {focused && <Badge label={`${focused.year} · ${fmt(focused.counted)}`} />}
        </div>
        <Text type="supporting" size="2xs" color="secondary" hasTabularNumbers>
          {t('yearsActive', { active: activeCount, total: rows.length })}
        </Text>
      </div>

      <div
        role="group"
        aria-label={t('yearsLabel')}
        className="border-line/70 bg-canvas/70 flex h-32 items-end gap-1 overflow-x-auto rounded-lg border px-3 pt-4 pb-2"
      >
        {rows.map((row) => {
          const level = shadeLevel(row.counted, max);
          const active = row.year === year;
          const pct = row.counted > 0 ? Math.max(10, Math.round((row.counted / max) * 100)) : 4;
          const barFill = active ? 'var(--cyan)' : HEAT_FILL[level];
          return (
            <button
              key={row.year}
              type="button"
              data-year={row.year}
              aria-pressed={active}
              title={`${row.year}: ${fmt(row.counted)}`}
              onClick={handleClick}
              onMouseEnter={handleEnter}
              onMouseLeave={handleLeave}
              className={`group flex h-full min-w-7 flex-1 flex-col items-center justify-end gap-1.5 rounded-md px-0.5 py-0.5 transition-colors ${
                active ? 'bg-seg/80' : 'hover:bg-chip/70'
              }`}
            >
              <span className="flex w-full flex-1 items-end justify-center">
                <svg
                  viewBox="0 0 12 100"
                  preserveAspectRatio="none"
                  className="block h-full w-full max-w-4 overflow-visible"
                  aria-hidden="true"
                >
                  <rect
                    x={1}
                    y={100 - pct}
                    width={10}
                    height={pct}
                    rx={3}
                    fill={barFill}
                    opacity={row.counted > 0 ? (active ? 1 : 0.9) : 0.35}
                  />
                </svg>
              </span>
              <span
                className={`text-micro font-mono tabular-nums ${
                  active ? 'text-cyan font-semibold' : 'text-ink-subtle group-hover:text-ink'
                }`}
              >
                {String(row.year).slice(-2)}
              </span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
