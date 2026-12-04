'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Icon, ICON } from '@/components/ui/icon';
import { formatSigma } from '@/lib/calendar/format';
import type { TourFigures } from '@/lib/workbench/tour-figures';
import { cardCorner, firstSized, type Corner } from '@/lib/workbench/tour-place';

const STEPS = 6;
const TARGETS = ['map', 'kpi', 'cmp', 'clock', 'cal', 'brief'] as const;
const PROGRESS = [1, 2, 3, 4, 5, 6];

export type TourTarget = (typeof TARGETS)[number];

// inset-x plus max-width keeps the card on a narrow screen; the auto margin picks the side.
const PLACES: Record<Corner, string> = {
  'bottom-left': 'bottom-3 max-tablet:bottom-18 mr-auto',
  'bottom-right': 'bottom-3 max-tablet:bottom-18 ml-auto',
  'top-left': 'top-3 mr-auto',
  'top-right': 'top-3 ml-auto',
};

export function TourOverlay({
  onClose,
  onStep,
  figures,
}: {
  onClose: () => void;
  /** Lets the page show the tab or side panel that holds the next target. Must be stable. */
  onStep: (target: TourTarget) => void;
  figures: TourFigures;
}) {
  const t = useTranslations('Tour');
  const locale = useLocale();
  const values = { ...figures, peak: formatSigma(figures.peakSfai, locale) };
  const [step, setStep] = useState(0);
  const spot = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [waiting, setWaiting] = useState(true);
  const [corner, setCorner] = useState<Corner>('bottom-left');
  const last = step === STEPS - 1;

  const handleBack = useCallback(() => setStep((value) => Math.max(0, value - 1)), []);

  const handleNext = useCallback(() => {
    if (last) onClose();
    else setStep((value) => value + 1);
  }, [last, onClose]);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    card.current?.focus({ preventScroll: true });
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      before?.focus({ preventScroll: true });
    };
  }, [onClose]);

  useEffect(() => {
    const name = TARGETS[step]!;
    onStep(name);
    const element = spot.current;
    if (!element) return;

    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = 'hidden';
    const revealed = { current: undefined as HTMLElement | undefined };
    // Scroll only the page body: scrollIntoView also drags the fixed shell sideways and up.
    // The briefing rail is outside <main>, so it never scrolls. No animation (DESIGN.md motion).
    const reveal = (node: HTMLElement | undefined) => {
      const main = node?.closest('main');
      if (node && main)
        main.scrollTop += node.getBoundingClientRect().top - main.getBoundingClientRect().top;
    };

    const update = () => {
      const found = firstSized(document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`));
      setWaiting(!found);
      if (!found) {
        element.style.opacity = '0';
        return;
      }
      if (found !== revealed.current) {
        revealed.current = found;
        reveal(found);
      }
      const rect = found.getBoundingClientRect();
      const left = Math.max(4, rect.left - 6);
      const top = Math.max(4, rect.top - 6);
      element.style.left = `${left}px`;
      element.style.top = `${top}px`;
      element.style.width = `${Math.max(0, Math.min(window.innerWidth - 4, rect.right + 6) - left)}px`;
      element.style.height = `${Math.max(0, Math.min(window.innerHeight - 4, rect.bottom + 6) - top)}px`;
      element.style.opacity = '1';
      const box = card.current;
      if (box) {
        const view = { width: window.innerWidth, height: window.innerHeight };
        const bottomGap = view.width < 720 ? 72 : 12; // phones have the tab bar underneath
        setCorner(
          cardCorner(rect, { width: box.offsetWidth, height: box.offsetHeight }, view, bottomGap),
        );
      }
    };

    update();
    // Panels load late, get replaced and sit behind tabs; looking again covers all three.
    const poll = window.setInterval(update, 150);
    const settle = window.setTimeout(() => reveal(revealed.current), 400); // once more after tabs and the rail have settled
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);

    return () => {
      window.clearInterval(poll);
      window.clearTimeout(settle);
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
      root.style.overflow = previous;
      window.scrollTo(0, 0);
    };
  }, [step, onStep]);

  return (
    <>
      <div
        ref={spot}
        aria-hidden="true"
        className="fc-tour-spot border-cyan pointer-events-none fixed z-40 rounded-md border-2 opacity-0 transition-opacity duration-150"
      />
      <div
        ref={card}
        role="region"
        aria-label={t('title')}
        tabIndex={-1}
        className={`border-line bg-panel fixed inset-x-3 z-50 flex max-w-sm flex-col gap-2 rounded-lg border p-3 shadow-lg ${PLACES[corner]}`}
      >
        <div className="flex items-center gap-2">
          <span className="text-micro text-ink-subtle font-mono tracking-widest uppercase">
            {t('step', { current: step + 1, total: STEPS })}
          </span>
          <span className="ml-1 flex flex-1 gap-0.5">
            {PROGRESS.map((value) => (
              <span
                key={value}
                className={`h-0.5 flex-1 rounded-full ${value <= step + 1 ? 'bg-cyan' : 'bg-line'}`}
              />
            ))}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="text-meta text-ink-subtle hover:text-ink"
          >
            {t('exit')}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="text-ink-muted hover:bg-chip hover:text-ink inline-flex size-6 items-center justify-center rounded-sm"
          >
            <Icon icon={ICON.close} size="sm" />
          </button>
        </div>

        <h2 className="text-subhead font-semibold">{t(`step${step + 1}.title`)}</h2>
        {/* The sign-off step has no figure: nothing has been verified until a run happens. */}
        {t.has(`step${step + 1}.figure`) && (
          <div className="flex items-baseline gap-2">
            <span className="text-metric font-mono font-semibold">
              {t(`step${step + 1}.figure`, values)}
            </span>
            <span className="text-meta text-ink-subtle">
              {t(`step${step + 1}.figureLabel`, values)}
            </span>
          </div>
        )}
        {waiting && (
          <p className="text-micro text-ink-subtle font-mono" role="status">
            {t('loading')}
          </p>
        )}
        <p className="text-body text-ink-muted leading-relaxed">
          {t(`step${step + 1}.body`, values)}
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleBack}
            disabled={step === 0}
            className="border-line-strong text-meta text-ink h-7 rounded-md border px-2.5 disabled:opacity-40"
          >
            {t('back')}
          </button>
          <button
            type="button"
            onClick={handleNext}
            className="border-line-strong bg-seg text-meta text-ink h-7 rounded-md border px-2.5 font-medium"
          >
            {last ? t('done') : t('next')}
          </button>
        </div>
      </div>
    </>
  );
}
