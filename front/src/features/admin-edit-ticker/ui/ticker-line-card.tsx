'use client';

import { Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button, MoveButtons, TextField } from '@/shared/ui';
import { TICKER_TEXT_MAX, TICKER_URL_MAX } from '../api/ticker-api';
import {
  TICKER_LOCALES,
  type TickerLineDraft,
  type TickerLineErrors,
  type TickerLocale,
} from '../model/ticker-draft';

export type TickerLineCardProps = {
  index: number;
  total: number;
  line: TickerLineDraft;
  errors: TickerLineErrors;
  disabled: boolean;
  onText: (locale: TickerLocale, value: string) => void;
  onUrl: (value: string) => void;
  onRemove: () => void;
  onMove: (direction: -1 | 1) => void;
};

export function TickerLineCard({
  index,
  total,
  line,
  errors,
  disabled,
  onText,
  onUrl,
  onRemove,
  onMove,
}: TickerLineCardProps) {
  const t = useTranslations('admin.ticker');
  const number = index + 1;

  const errorText = (field: TickerLocale | 'url') => {
    const code = errors[field];
    return code ? t(`fieldErrors.${code}`) : undefined;
  };

  return (
    <div className="grid gap-3 rounded-card border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-label-m text-foreground">{t('lineTitle', { number })}</h2>
        <div className="inline-flex items-center gap-1">
          <MoveButtons
            upLabel={t('moveUp', { number })}
            downLabel={t('moveDown', { number })}
            canMoveUp={index > 0}
            canMoveDown={index < total - 1}
            disabled={disabled}
            onMove={onMove}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t('removeLine', { number })}
            disabled={disabled || total <= 1}
            onClick={onRemove}
          >
            <Trash2 className="size-4.5" aria-hidden="true" />
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {TICKER_LOCALES.map((locale) => (
          <TextField
            key={locale}
            label={t('text', { locale: locale.toUpperCase(), number })}
            value={line.text[locale]}
            maxLength={TICKER_TEXT_MAX}
            error={errorText(locale)}
            onChange={(event) => onText(locale, event.target.value)}
          />
        ))}
      </div>
      <TextField
        label={t('url', { number })}
        type="url"
        value={line.url}
        maxLength={TICKER_URL_MAX}
        helperText={t('urlHelp')}
        error={errorText('url')}
        onChange={(event) => onUrl(event.target.value)}
      />
    </div>
  );
}
