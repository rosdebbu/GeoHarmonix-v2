'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { BrandMark } from '@/components/ui/brand-mark';
import { useService } from '@/components/service/service-provider';
import { LocaleToggle } from '@/components/ui/locale-toggle';
import { ThemeToggle } from '@/components/ui/theme-toggle';

export function LandingHeader({ years }: { years: number }) {
  const t = useTranslations('Globe');
  const header = useTranslations('Header');
  const service = useService();
  const connected = service.connection === 'connected';

  return (
    <header className="from-canvas/85 via-canvas/35 pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center gap-3 bg-gradient-to-b to-transparent px-4 py-3 xl:px-12 xl:py-4">
      <div className="pointer-events-auto">
        <BrandMark large subtitle={t('subtitle', { years })} />
      </div>

      <nav className="border-line/70 bg-panel/60 pointer-events-auto ml-3 hidden items-center gap-1 rounded-full border px-1.5 py-1 backdrop-blur-md xl:flex">
        <Link
          href="/about"
          className="text-meta text-ink-muted hover:bg-chip/80 hover:text-ink rounded-full px-3 py-1 transition-colors"
        >
          {header('about')}
        </Link>
        <Link
          href="/faq"
          className="text-meta text-ink-muted hover:bg-chip/80 hover:text-ink rounded-full px-3 py-1 transition-colors"
        >
          {header('faq')}
        </Link>
      </nav>

      <div className="pointer-events-auto ml-auto flex items-center gap-2">
        <span className="border-line/80 bg-panel/75 text-meta text-ink-muted tablet:inline-flex hidden h-8 items-center gap-2 rounded-full border px-3 backdrop-blur-md">
          <span
            aria-hidden="true"
            className={`size-2 rounded-full ${connected ? 'bg-ok shadow-[0_0_8px_var(--ok)]' : 'bg-amber'}`}
          />
          {connected ? header('connected') : header('notConnected')}
        </span>
        <LocaleToggle />
        <ThemeToggle />
      </div>
    </header>
  );
}
