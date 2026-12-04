'use client';

import type { ChangeEvent, MouseEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { SectionHeading } from '@/components/ui/section-heading';
import { pentadDates } from '@/lib/calendar/pentad';
import type { RegionId } from '@/lib/calendar/types';
import type { IndiaDistrict, SpotStateMeta } from '@/lib/workbench/fire-spots';

const MONTH_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

export function FireSpotsControls({
  region,
  unsupportedState,
  supportedStates,
  currentStateMeta,
  stateDistricts,
  selectedDistrictId,
  selectedMonth,
  activePentads,
  selectedPentad,
  onStateClick,
  onDistrictChange,
  onMonthChange,
  onPentadChange,
}: {
  region: RegionId;
  unsupportedState: boolean;
  supportedStates: readonly SpotStateMeta[];
  currentStateMeta: SpotStateMeta;
  stateDistricts: readonly IndiaDistrict[];
  selectedDistrictId: string;
  selectedMonth: number;
  activePentads: readonly number[];
  selectedPentad: number | null;
  onStateClick: (event: MouseEvent<HTMLButtonElement>) => void;
  onDistrictChange: (event: ChangeEvent<HTMLSelectElement>) => void;
  onMonthChange: (event: ChangeEvent<HTMLSelectElement>) => void;
  onPentadChange: (event: ChangeEvent<HTMLSelectElement>) => void;
}) {
  const t = useTranslations('Spots');
  const locale = useLocale();
  const monthFmt = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });

  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <SectionHeading id="spots-title" icon="F" title={t('title')} subtitle={t('question')} />
      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label={t('statePicker')}
          className="border-line-strong inline-flex gap-0.5 rounded-md border p-0.5"
        >
          {supportedStates.map((st) => {
            const pressed =
              region === 'india' && !unsupportedState && currentStateMeta.slug === st.slug;
            return (
              <button
                key={st.slug}
                type="button"
                data-slug={st.slug}
                data-name={st.name}
                aria-pressed={pressed}
                onClick={onStateClick}
                className={`text-meta h-6 rounded-sm px-2.5 font-medium ${
                  pressed ? 'bg-seg text-ink' : 'text-ink-subtle hover:text-ink'
                }`}
              >
                {st.name}
              </button>
            );
          })}
        </div>

        {stateDistricts.length > 0 && (
          <label className="text-micro text-ink-muted inline-flex items-center gap-1.5">
            <span>{t('districtLabel')}</span>
            <select
              aria-label={t('districtLabel')}
              value={selectedDistrictId}
              onChange={onDistrictChange}
              className="border-line-strong bg-panel text-meta text-ink rounded-md border px-2 py-1"
            >
              <option value="">{t('allDistricts')}</option>
              {stateDistricts.map((dist) => (
                <option key={dist.id} value={dist.id}>
                  {dist.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="text-micro text-ink-muted inline-flex items-center gap-1.5">
          <span>{t('monthLabel')}</span>
          <select
            aria-label={t('monthLabel')}
            value={selectedMonth}
            onChange={onMonthChange}
            className="border-line-strong bg-panel text-meta text-ink rounded-md border px-2 py-1"
          >
            {MONTH_NUMBERS.map((m) => (
              <option key={m} value={m}>
                {monthFmt.format(new Date(Date.UTC(2023, m - 1, 1)))}
              </option>
            ))}
          </select>
        </label>

        {activePentads.length > 0 && (
          <label className="text-micro text-ink-muted inline-flex items-center gap-1.5">
            <span>{t('pentadLabel')}</span>
            <select
              aria-label={t('pentadLabel')}
              value={selectedPentad ?? ''}
              onChange={onPentadChange}
              className="border-line-strong bg-panel text-meta text-ink rounded-md border px-2 py-1 font-mono"
            >
              <option value="">{t('allMonth')}</option>
              {activePentads.map((pt) => (
                <option key={pt} value={pt}>
                  {pentadDates(pt, locale)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </header>
  );
}
