'use client';

import { Volume2 } from 'lucide-react';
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
import { Badge, Button, Card, CardContent, EmptyState, SearchInput } from '@/shared/ui';

export type LegalGlossaryProps = Readonly<{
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

export function LegalGlossary({ terms, className }: LegalGlossaryProps) {
  const locale = useLocale();
  const t = useTranslations('legalEnglish');
  const tCommon = useTranslations('common');
  const pathname = usePathname();

  const speechSupported = useSyncExternalStore(
    subscribeNoop,
    getSpeechSupportedSnapshot,
    getServerTrueSnapshot,
  );

  const [query, setQuery] = useState('');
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

  const normalizedQuery = query.trim().toLowerCase();
  const filteredTerms = normalizedQuery
    ? terms.filter(
        (term) =>
          term.en.toLowerCase().includes(normalizedQuery) ||
          pickI18nText(term.translation, locale).toLowerCase().includes(normalizedQuery) ||
          term.translation.uz.toLowerCase().includes(normalizedQuery) ||
          term.category.toLowerCase().includes(normalizedQuery),
      )
    : terms;

  return (
    <div className={cn('space-y-4', className)}>
      <SearchInput
        value={query}
        onValueChange={setQuery}
        placeholder={t('searchPlaceholder')}
        aria-label={t('searchLabel')}
        clearLabel={tCommon('close')}
        className="max-w-md"
      />

      {!speechSupported ? (
        <p className="text-body2-s text-muted-foreground">{t('speechUnsupported')}</p>
      ) : null}

      {filteredTerms.length === 0 ? (
        <EmptyState title={t('noMatch')} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filteredTerms.map((term) => (
            <Card key={term.id} id={term.id} className="scroll-mt-24">
              <CardContent className="flex items-start justify-between gap-3 p-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-subtitle-m text-foreground">{term.en}</span>
                    <Badge variant="neutral" size="sm">
                      {term.category}
                    </Badge>
                  </div>
                  <p className="text-body2-m text-primary">
                    {pickI18nText(term.translation, locale)}
                  </p>
                  {term.example ? (
                    <p className="text-body2-s text-muted-foreground">{term.example}</p>
                  ) : null}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  disabled={!speechSupported}
                  aria-label={`${t('pronounce')}: ${term.en}`}
                  onClick={() =>
                    controllerRef.current?.speakText(term.en, {
                      lang: 'en-US',
                      rate: LEGAL_EN_SPEECH_RATE,
                    })
                  }
                >
                  <Volume2 className="size-4" aria-hidden="true" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
