'use client';

import { useTranslations } from 'next-intl';
import { Button, FormError, SheetFooter } from '@/shared/ui';
import { useContentForm } from '../model/use-content-form';
import type { ContentField } from '../model/types';
import { ContentFields } from './content-fields';

export type ContentItemFormProps = {
  fields: readonly ContentField[];
  namespace: string;
  source: Record<string, unknown> | null;
  save: (payload: Record<string, unknown>) => Promise<unknown>;
  onSaved: () => void;
  onCancel: () => void;
};

export function ContentItemForm({
  fields,
  namespace,
  source,
  save,
  onSaved,
  onCancel,
}: ContentItemFormProps) {
  const t = useTranslations('admin.content');
  const form = useContentForm({ fields, source, save, onSaved });
  const hasI18n = fields.some((field) => field.kind === 'i18n' || field.kind === 'i18nArea');

  return (
    <form
      onSubmit={(event) => void form.submit(event)}
      noValidate
      className="flex flex-1 flex-col gap-4"
    >
      {hasI18n ? <p className="text-body2-s text-muted-foreground">{t('i18nHint')}</p> : null}
      <ContentFields
        fields={fields}
        draft={form.draft}
        errors={form.errors}
        namespace={namespace}
        onChange={form.setValue}
      />
      <FormError message={form.formError} />
      <SheetFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={form.isPending}>
          {t('cancel')}
        </Button>
        <Button type="submit" loading={form.isPending}>
          {t('save')}
        </Button>
      </SheetFooter>
    </form>
  );
}
