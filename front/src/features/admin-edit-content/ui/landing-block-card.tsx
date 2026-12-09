'use client';

import { Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button, MoveButtons } from '@/shared/ui';
import type { Draft, DraftErrors } from '../model/draft';
import { LANDING_BLOCK_FIELDS } from '../model/landing-fields';
import { ContentFields } from './content-fields';

export type LandingBlockCardProps = {
  index: number;
  total: number;
  draft: Draft;
  errors: DraftErrors;
  disabled: boolean;
  onChange: (key: string, value: string) => void;
  onRemove: () => void;
  onMove: (direction: -1 | 1) => void;
};

export function LandingBlockCard({
  index,
  total,
  draft,
  errors,
  disabled,
  onChange,
  onRemove,
  onMove,
}: LandingBlockCardProps) {
  const t = useTranslations('admin.landingPages');
  const number = index + 1;

  return (
    <div className="grid gap-3 rounded-card border border-border bg-canvas p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-label-m text-foreground">{t('blockTitle', { number })}</h3>
        <div className="inline-flex items-center gap-1">
          <MoveButtons
            upLabel={t('moveBlockUp', { number })}
            downLabel={t('moveBlockDown', { number })}
            canMoveUp={index > 0}
            canMoveDown={index < total - 1}
            disabled={disabled}
            onMove={onMove}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t('removeBlock', { number })}
            disabled={disabled || total <= 1}
            onClick={onRemove}
          >
            <Trash2 className="size-4.5" aria-hidden="true" />
          </Button>
        </div>
      </div>
      <ContentFields
        fields={LANDING_BLOCK_FIELDS}
        draft={draft}
        errors={errors}
        namespace="admin.landingPages"
        labelSuffix={`(${number})`}
        onChange={onChange}
      />
    </div>
  );
}
