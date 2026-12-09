'use client';

import { useTranslations } from 'next-intl';
import {
  QUESTION_ACCEPTED_ANSWERS_MAX,
  QUESTION_OPTIONS_COUNT,
  QUESTION_SCENARIO_SET_ID_MAX,
  QUESTION_TYPES,
  QUESTION_WRITABLE_BANKS,
  type AdminQuestion,
  type QuestionType,
  type WritableQuestionBank,
} from '@/entities/admin-question';
import { FORM_LOCALES } from '@/shared/lib';
import {
  Button,
  Checkbox,
  FormError,
  LocaleTabs,
  SelectField,
  SheetFooter,
  TextAreaField,
  TextField,
  type SelectOption,
} from '@/shared/ui';
import { useQuestionForm } from '../model/use-question-form';
import { QuestionLocaleFields } from './question-locale-fields';

type QuestionFormBodyProps = {
  question: AdminQuestion | null;
  topicOptions: readonly SelectOption[];
  defaultTopicId: string;
  onDone: () => void;
  onCancel: () => void;
};

export function QuestionFormBody({
  question,
  topicOptions,
  defaultTopicId,
  onDone,
  onCancel,
}: QuestionFormBodyProps) {
  const t = useTranslations('admin.questions.form');
  const list = useTranslations('admin.questions');
  const names = useTranslations('admin.localeNames');
  const form = useQuestionForm({ question, defaultTopicId, onDone });
  const labels = { uz: names('uz'), ru: names('ru'), en: names('en') };

  return (
    <form
      onSubmit={(event) => void form.submit(event)}
      noValidate
      className="flex flex-1 flex-col gap-4"
    >
      {question ? (
        <p
          role="note"
          className="rounded-control bg-warning-soft px-3.5 py-2.5 text-body2-m text-warning-soft-foreground"
        >
          {t('editWarning')}
        </p>
      ) : (
        <TextField
          label={t('id')}
          value={form.draft.id}
          helperText={t('idHelp')}
          error={form.errors.id ? t('errors.id') : undefined}
          onChange={(event) => form.patch({ id: event.target.value })}
        />
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <SelectField
          label={t('topic')}
          value={form.draft.topicId}
          error={form.errors.topicId ? t('errors.topic') : undefined}
          options={topicOptions}
          onValueChange={(value) => form.patch({ topicId: value })}
        />
        <SelectField
          label={t('bank')}
          value={form.draft.bank}
          options={QUESTION_WRITABLE_BANKS.map((bank) => ({
            value: bank,
            label: list(`banks.${bank}`),
          }))}
          onValueChange={(value) => form.patch({ bank: value as WritableQuestionBank })}
        />
        <SelectField
          label={t('type')}
          value={form.draft.type}
          options={QUESTION_TYPES.map((type) => ({ value: type, label: list(`types.${type}`) }))}
          onValueChange={(value) => form.patch({ type: value as QuestionType })}
        />
      </div>
      {form.draft.bank === 'cert_y2' ? (
        <TextField
          label={t('scenarioSetId')}
          maxLength={QUESTION_SCENARIO_SET_ID_MAX}
          value={form.draft.scenarioSetId}
          error={form.errors.scenarioSetId ? t('errors.scenarioSetId') : undefined}
          onChange={(event) => form.patch({ scenarioSetId: event.target.value })}
        />
      ) : null}
      <LocaleTabs
        locales={FORM_LOCALES}
        labels={labels}
        renderPanel={(locale) => (
          <QuestionLocaleFields
            locale={locale}
            draft={form.draft}
            errors={form.errors}
            onChange={form.patch}
          />
        )}
      />
      {form.draft.type === 'mcq' ? (
        <SelectField
          label={t('correct')}
          value={String(form.draft.correctIndex)}
          options={Array.from({ length: QUESTION_OPTIONS_COUNT }, (_, index) => ({
            value: String(index),
            label: t('option', { number: index + 1 }),
          }))}
          onValueChange={(value) => form.patch({ correctIndex: Number(value) })}
        />
      ) : (
        <TextAreaField
          label={t('acceptedAnswers')}
          rows={4}
          value={form.draft.acceptedAnswers}
          helperText={t('acceptedAnswersHelp', { max: QUESTION_ACCEPTED_ANSWERS_MAX })}
          error={form.errors.acceptedAnswers ? t('errors.acceptedAnswers') : undefined}
          onChange={(event) => form.patch({ acceptedAnswers: event.target.value })}
        />
      )}
      <Checkbox
        label={t('active')}
        checked={form.draft.isActive}
        onCheckedChange={(checked) => form.patch({ isActive: checked === true })}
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
