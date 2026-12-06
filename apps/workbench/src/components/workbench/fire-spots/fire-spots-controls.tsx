'use client';

import type { ChangeEvent, MouseEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { SectionHeading } from '@/components/ui/section-heading';
import { pentadDates } from '@/lib/calendar/pentad';
import type { IndiaDistrict } from '@/lib/workbench/fire-spots';

const MONTH_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

/** One button in the place picker: an Indian state, or a country of the open region. */
export type PickerItem = { slug: string; name: string; pressed: boolean };

export function FireSpotsControls({
  pickerLabel,
  pickerItems,
  showFilters,
  stateDistricts,
  selectedDistrictId,
  selectedMonth,
  activePentads,
  selectedPentad,
  onPick,
  onDistrictChange,
  onMonthChange,
  onPentadChange,
}: {
  pickerLabel: string;
  pickerItems: readonly PickerItem[];
  /** Month, 5-day and district filters only apply where forecast data exists. */
  showFilters: boolean;
  stateDistricts: readonly IndiaDistrict[];
  selectedDistrictId: string;
  selectedMonth: number;
  activePentads: readonly number[];
  selectedPentad: number | null;
  onPick: (event: MouseEvent<HTMLButtonElement>) => void;
  onDistrictChange: (event: ChangeEvent<HTMLSelectElement>) => void;
  onMonthChange: (event: ChangeEvent<HTMLSelectElement>) => void;
  onPentadChange: (event: ChangeEvent<HTMLSelectElement>) => void;
}) {
  const t = useTranslations('Spots');
  const locale = useLocale();
  const monthFmt = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });

  return (
    <header className="flex flex-col gap-3">
      <SectionHeading id="spots-title" icon="F" title={t('title')} subtitle={t('question')} large />
      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label={pickerLabel}
          className="border-line-strong inline-flex flex-wrap gap-0.5 rounded-md border p-0.5"
        >
          {pickerItems.map((item) => (
            <button
              key={item.slug}
              type="button"
              data-slug={item.slug}
              data-name={item.name}
              aria-pressed={item.pressed}
              onClick={onPick}
              className={`text-meta h-6 rounded-sm px-2.5 font-medium ${
                item.pressed ? 'bg-seg text-ink' : 'text-ink-subtle hover:text-ink'
              }`}
            >
              {item.name}
            </button>
          ))}
        </div>

        {showFilters && stateDistricts.length > 0 && (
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

        {showFilters && (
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
        )}

        {showFilters && activePentads.length > 0 && (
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
