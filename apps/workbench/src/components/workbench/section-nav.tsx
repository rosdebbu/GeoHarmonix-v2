'use client';

import { useCallback, type MouseEvent } from 'react';
import { useTranslations } from 'next-intl';

export type SectionId = 'overview' | 'places' | 'sensor-lab' | 'fire-spots' | 'live';

export function SectionNav({
  sections,
  active,
  onSelect,
}: {
  sections: readonly SectionId[];
  active: SectionId;
  onSelect: (id: SectionId) => void;
}) {
  const t = useTranslations('Sections');

  const handleClick = useCallback(
    (event: MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
      const id = event.currentTarget.dataset.section as SectionId | undefined;
      if (!id) return;
      onSelect(id);
      const target = document.getElementById(`section-${id}`);
      const main = target?.closest('main');
      if (target && main) {
        main.scrollTo({
          top: Math.max(0, target.offsetTop - 48),
          behavior: 'smooth',
        });
      } else {
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [onSelect],
  );

  return (
    <nav
      aria-label={t('label')}
      className="border-line/80 bg-glass tablet:-mx-3 tablet:px-3 sticky top-0 z-20 -mx-2.5 mb-2.5 flex items-center gap-1.5 overflow-x-auto border-b px-2.5 py-2 backdrop-blur-md"
    >
      {sections.map((id) => {
        const isCurrent = active === id;
        return (
          <a
            key={id}
            href={`#section-${id}`}
            data-section={id}
            onClick={handleClick}
            aria-current={isCurrent ? 'location' : undefined}
            className={`text-meta inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 font-medium whitespace-nowrap transition-all ${
              isCurrent
                ? 'border-line-strong/90 bg-seg/90 text-ink shadow-xs'
                : 'border-transparent text-ink-subtle hover:border-line/70 hover:bg-chip/70 hover:text-ink'
            }`}
          >
            {isCurrent && (
              <span
                aria-hidden="true"
                className="bg-cyan size-1.5 rounded-full shadow-[0_0_6px_var(--cyan)]"
              />
            )}
            {t(id)}
          </a>
        );
      })}
    </nav>
  );
}
