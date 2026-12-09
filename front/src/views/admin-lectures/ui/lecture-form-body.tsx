'use client';

import { useTranslations } from 'next-intl';
import {
  ADMIN_LECTURE_BODY_MAX,
  ADMIN_LECTURE_HEADING_MAX,
  type AdminLecture,
} from '@/entities/admin-lecture';
import { FORM_LOCALES } from '@/shared/lib';
import { Button, FormError, LocaleTabs, SheetFooter, TextAreaField, TextField } from '@/shared/ui';
import { useLectureForm } from '../model/use-lecture-form';

type LectureFormBodyProps = {
  topicId: string;
  lecture: AdminLecture | null;
  onDone: () => void;
  onCancel: () => void;
};

export function LectureFormBody({ topicId, lecture, onDone, onCancel }: LectureFormBodyProps) {
  const t = useTranslations('admin.lectures.form');
  const names = useTranslations('admin.localeNames');
  const form = useLectureForm({ topicId, lecture, onDone });
  const labels = { uz: names('uz'), ru: names('ru'), en: names('en') };

  return (
    <form
      onSubmit={(event) => void form.submit(event)}
      noValidate
      className="flex flex-1 flex-col gap-4"
    >
      <LocaleTabs
        locales={FORM_LOCALES}
        labels={labels}
        renderPanel={(locale) => (
          <>
            <TextField
              label={t('heading')}
              maxLength={ADMIN_LECTURE_HEADING_MAX}
              value={form.draft.heading[locale]}
              error={locale === 'uz' && form.errors.heading ? t('errors.heading') : undefined}
              onChange={(event) =>
                form.setField('heading', { ...form.draft.heading, [locale]: event.target.value })
              }
            />
            <TextAreaField
              label={t('body')}
              rows={16}
              maxLength={ADMIN_LECTURE_BODY_MAX}
              value={form.draft.body[locale]}
              helperText={t('bodyHelp')}
              error={locale === 'uz' && form.errors.body ? t('errors.body') : undefined}
              className="font-mono text-body2-s"
              onChange={(event) =>
                form.setField('body', { ...form.draft.body, [locale]: event.target.value })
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
