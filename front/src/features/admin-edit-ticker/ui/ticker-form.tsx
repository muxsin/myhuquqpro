'use client';

import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button, FormError } from '@/shared/ui';
import type { TickerLineInput } from '../api/ticker-api';
import { TICKER_MAX_LINES, type TickerLineDraft } from '../model/ticker-draft';
import { useTickerForm } from '../model/use-ticker-form';
import { ResetTickerButton } from './reset-ticker-button';
import { TickerLineCard } from './ticker-line-card';

export type TickerFormProps = {
  initial: TickerLineDraft[];
  save: (lines: TickerLineInput[]) => Promise<unknown>;
  reset: () => Promise<void>;
  resetting: boolean;
};

export function TickerForm({ initial, save, reset, resetting }: TickerFormProps) {
  const t = useTranslations('admin.ticker');
  const form = useTickerForm({ initial, save });
  const busy = form.isPending || resetting;

  return (
    <form onSubmit={(event) => void form.submit(event)} noValidate className="grid gap-4">
      {form.lines.map((line, index) => (
        <TickerLineCard
          key={line.key}
          index={index}
          total={form.lines.length}
          line={line}
          errors={form.errors[line.key] ?? {}}
          disabled={busy}
          onText={(locale, value) => form.setText(line.key, locale, value)}
          onUrl={(value) => form.setUrl(line.key, value)}
          onRemove={() => form.removeLine(line.key)}
          onMove={(direction) => form.moveLine(index, direction)}
        />
      ))}
      <Button
        type="button"
        variant="outline"
        className="justify-self-start"
        disabled={busy || form.lines.length >= TICKER_MAX_LINES}
        onClick={form.addLine}
      >
        <Plus className="size-4.5" aria-hidden="true" />
        <span>{t('addLine')}</span>
      </Button>
      <FormError message={form.formError} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={form.isPending} disabled={resetting}>
          {t('save')}
        </Button>
        <ResetTickerButton disabled={busy} onConfirm={reset} />
      </div>
    </form>
  );
}
