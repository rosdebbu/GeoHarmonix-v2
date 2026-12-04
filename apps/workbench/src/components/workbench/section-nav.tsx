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
          top: Math.max(0, target.offsetTop - 44),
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
      className="border-line bg-glass tablet:-mx-3 tablet:px-3 sticky top-0 z-10 -mx-2.5 mb-2.5 flex items-center gap-1 overflow-x-auto border-b px-2.5 py-1.5 backdrop-blur-md"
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
            className={`text-meta shrink-0 rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-colors ${
              isCurrent ? 'bg-seg text-ink' : 'text-ink-subtle hover:bg-chip hover:text-ink'
            }`}
          >
            {t(id)}
          </a>
        );
      })}
    </nav>
  );
}
