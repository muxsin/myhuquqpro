'use client';

import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button, FormError, SheetFooter } from '@/shared/ui';
import { LANDING_BLOCKS_MAX, LANDING_FIELDS, type LandingPage } from '../model/landing-fields';
import { useLandingForm } from '../model/use-landing-form';
import { ContentFields } from './content-fields';
import { LandingBlockCard } from './landing-block-card';

export type LandingPageFormProps = {
  page: LandingPage;
  save: (payload: Record<string, unknown>) => Promise<unknown>;
  onSaved: () => void;
  onCancel: () => void;
};

export function LandingPageForm({ page, save, onSaved, onCancel }: LandingPageFormProps) {
  const t = useTranslations('admin.landingPages');
  const tc = useTranslations('admin.content');
  const form = useLandingForm({ page, save, onSaved });

  return (
    <form
      onSubmit={(event) => void form.submit(event)}
      noValidate
      className="flex flex-1 flex-col gap-4"
    >
      <p className="text-body2-s text-muted-foreground">{tc('i18nHint')}</p>
      <ContentFields
        fields={LANDING_FIELDS}
        draft={form.draft}
        errors={form.errors}
        namespace="admin.landingPages"
        onChange={form.setValue}
      />
      <h3 className="text-subtitle-m text-foreground">{t('blocks')}</h3>
      {form.blocks.map((block, index) => (
        <LandingBlockCard
          key={block.key}
          index={index}
          total={form.blocks.length}
          draft={block.draft}
          errors={form.blockErrors[block.key] ?? {}}
          disabled={form.isPending}
          onChange={(key, value) => form.setBlockValue(block.key, key, value)}
          onRemove={() => form.removeBlock(block.key)}
          onMove={(direction) => form.moveBlock(index, direction)}
        />
      ))}
      <Button
        type="button"
        variant="outline"
        className="self-start"
        disabled={form.isPending || form.blocks.length >= LANDING_BLOCKS_MAX}
        onClick={form.addBlock}
      >
        <Plus className="size-4.5" aria-hidden="true" />
        <span>{t('addBlock')}</span>
      </Button>
      <FormError message={form.formError} />
      <SheetFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={form.isPending}>
          {tc('cancel')}
        </Button>
        <Button type="submit" loading={form.isPending}>
          {tc('save')}
        </Button>
      </SheetFooter>
    </form>
  );
}
