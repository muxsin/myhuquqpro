'use client';

import { useTranslations } from 'next-intl';
import type { AdminTopic } from '@/entities/admin-topic';
import {
  ADMIN_TOPIC_DESCRIPTION_MAX,
  ADMIN_TOPIC_ICON_MAX,
  ADMIN_TOPIC_NAME_MAX,
} from '@/entities/admin-topic';
import { FORM_LOCALES } from '@/shared/lib';
import { Button, FormError, LocaleTabs, SheetFooter, TextAreaField, TextField } from '@/shared/ui';
import { useTopicForm } from '../model/use-topic-form';

type TopicFormBodyProps = {
  topic: AdminTopic | null;
  nextSort: number;
  onDone: () => void;
  onCancel: () => void;
};

export function TopicFormBody({ topic, nextSort, onDone, onCancel }: TopicFormBodyProps) {
  const t = useTranslations('admin.topics.form');
  const names = useTranslations('admin.localeNames');
  const form = useTopicForm({ topic, nextSort, onDone });
  const labels = { uz: names('uz'), ru: names('ru'), en: names('en') };

  return (
    <form
      onSubmit={(event) => void form.submit(event)}
      noValidate
      className="flex flex-1 flex-col gap-4"
    >
      {topic ? null : (
        <TextField
          label={t('id')}
          value={form.draft.id}
          helperText={t('idHelp')}
          error={form.errors.id ? t('errors.id') : undefined}
          onChange={(event) => form.setField('id', event.target.value)}
        />
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField
          label={t('sort')}
          type="number"
          inputMode="numeric"
          min={1}
          value={form.draft.sort}
          error={form.errors.sort ? t('errors.sort') : undefined}
          onChange={(event) => form.setField('sort', event.target.value)}
        />
        <TextField
          label={t('icon')}
          maxLength={ADMIN_TOPIC_ICON_MAX}
          value={form.draft.icon}
          helperText={t('iconHelp')}
          error={form.errors.icon ? t('errors.icon') : undefined}
          onChange={(event) => form.setField('icon', event.target.value)}
        />
      </div>
      <LocaleTabs
        locales={FORM_LOCALES}
        labels={labels}
        renderPanel={(locale) => (
          <>
            <TextField
              label={t('name')}
              maxLength={ADMIN_TOPIC_NAME_MAX}
              value={form.draft.name[locale]}
              error={locale === 'uz' && form.errors.name ? t('errors.name') : undefined}
              onChange={(event) =>
                form.setField('name', { ...form.draft.name, [locale]: event.target.value })
              }
            />
            <TextAreaField
              label={t('description')}
              rows={4}
              maxLength={ADMIN_TOPIC_DESCRIPTION_MAX}
              value={form.draft.description[locale]}
              error={
                locale === 'uz' && form.errors.description ? t('errors.description') : undefined
              }
              onChange={(event) =>
                form.setField('description', {
                  ...form.draft.description,
                  [locale]: event.target.value,
                })
              }
            />
          </>
        )}
      />
      <FormError message={form.formError} />
      <SheetFooter>
        <Button type="button" variant="ghost" disabled={form.isPending} onClick={onCancel}>
          {t('cancel')}
        </Button>
        <Button type="submit" loading={form.isPending}>
          {t('submit')}
        </Button>
      </SheetFooter>
    </form>
  );
}
