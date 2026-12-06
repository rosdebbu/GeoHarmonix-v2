'use client';

import { useTranslations } from 'next-intl';

/** Shown for a region whose full-year fire history is not built yet. Honest, no India fallback. */
export function FireSpotsNotBuilt({ place, region }: { place: string; region: string }) {
  const t = useTranslations('Spots');
  return (
    <div role="status" className="border-line bg-panel flex flex-col gap-1 rounded-lg border p-4">
      <p className="text-title text-ink font-semibold">{t('notBuiltTitle', { place })}</p>
      <p className="text-body text-ink-muted max-w-3xl">{t('notBuiltBody', { region, place })}</p>
    </div>
  );
}
