'use client';

import { ChevronLeft, ChevronRight, Volume2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { LegalTerm } from '@/entities/legal-term';
import { LEGAL_EN_SPEECH_RATE } from '@/shared/config';
import { usePathname } from '@/shared/i18n';
import {
  cn,
  createSpeechController,
  isSpeechSupported,
  pickI18nText,
  type SpeechController,
} from '@/shared/lib';
import { Badge, Button } from '@/shared/ui';

export type LegalFlashcardsProps = Readonly<{
  terms: readonly LegalTerm[];
  className?: string | undefined;
}>;

function subscribeNoop(): () => void {
  return () => undefined;
}

function getSpeechSupportedSnapshot(): boolean {
  return isSpeechSupported();
}

function getServerTrueSnapshot(): boolean {
  return true;
}

export function LegalFlashcards({ terms, className }: LegalFlashcardsProps) {
  const locale = useLocale();
  const t = useTranslations('legalEnglish');
  const pathname = usePathname();

  const speechSupported = useSyncExternalStore(
    subscribeNoop,
    getSpeechSupportedSnapshot,
    getServerTrueSnapshot,
  );

  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const controllerRef = useRef<SpeechController | null>(null);
  const prevPathnameRef = useRef(pathname);

  useEffect(() => {
    const controller = createSpeechController();
    controllerRef.current = controller;

    return () => {
      controller.stop();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (prevPathnameRef.current !== pathname) {
      prevPathnameRef.current = pathname;
      controllerRef.current?.stop();
    }
  }, [pathname]);

  if (terms.length === 0) {
    return null;
  }

  const safeIndex = ((index % terms.length) + terms.length) % terms.length;
  const term = terms[safeIndex]!;
  const translation = pickI18nText(term.translation, locale);

  const handlePrev = () => {
    controllerRef.current?.stop();
    setIndex((prev) => (prev - 1 + terms.length) % terms.length);
    setFlipped(false);
  };

  const handleNext = () => {
    controllerRef.current?.stop();
    setIndex((prev) => (prev + 1) % terms.length);
    setFlipped(false);
  };

  const handlePronounce = () => {
    controllerRef.current?.speakText(term.en, {
      lang: 'en-US',
      rate: LEGAL_EN_SPEECH_RATE,
    });
  };

  return (
    <div className={cn('space-y-4', className)}>
      <button
        type="button"
        aria-pressed={flipped}
        onClick={() => setFlipped((prev) => !prev)}
        className={cn(
          'flex min-h-56 w-full flex-col items-center justify-center gap-3 rounded-card border p-6 text-center transition-colors duration-300 ease-out',
          'focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring',
          flipped
            ? 'border-accent/50 bg-accent-soft/30'
            : 'border-border bg-card hover:border-primary/40',
        )}
      >
        <Badge variant={flipped ? 'accent' : 'info'} size="sm">
          {term.category}
        </Badge>

        {flipped ? (
          <>
            <span className="text-h3 text-foreground">{translation}</span>
            <span className="text-body2-m text-muted-foreground">{term.en}</span>
          </>
        ) : (
          <span className="text-h3 text-foreground">{term.en}</span>
        )}

        {term.example ? (
          <span className="max-w-xl text-body2-s text-muted-foreground">{term.example}</span>
        ) : null}

        <span className="text-label-s text-muted-foreground">{t('flipHint')}</span>
      </button>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handlePrev}>
            <ChevronLeft className="size-4" aria-hidden="true" />
            <span>{t('prevCard')}</span>
          </Button>
          <span className="px-2 text-body2-m text-muted-foreground tabular-nums">
            {t('counter', { current: safeIndex + 1, total: terms.length })}
          </span>
          <Button type="button" variant="outline" size="sm" onClick={handleNext}>
            <span>{t('nextCard')}</span>
            <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <Button
          type="button"
          variant="soft"
          size="sm"
          disabled={!speechSupported}
          onClick={handlePronounce}
        >
          <Volume2 className="size-4" aria-hidden="true" />
          <span>{t('pronounce')}</span>
        </Button>
      </div>

      {!speechSupported ? (
        <p className="text-body2-s text-muted-foreground">{t('speechUnsupported')}</p>
      ) : null}
    </div>
  );
}
