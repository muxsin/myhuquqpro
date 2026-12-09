'use client';

import { useTranslations } from 'next-intl';
import {
  QUESTION_DISPLAY_ANSWER_MAX,
  QUESTION_EXPLANATION_MAX,
  QUESTION_OPTION_MAX,
  QUESTION_SCENARIO_TEXT_MAX,
  QUESTION_TEXT_MAX,
} from '@/entities/admin-question';
import type { AppLocale } from '@/shared/i18n';
import { TextAreaField, TextField } from '@/shared/ui';
import type { QuestionDraft, QuestionFormErrors } from '../model/question-form';

type QuestionLocaleFieldsProps = {
  locale: AppLocale;
  draft: QuestionDraft;
  errors: QuestionFormErrors;
  onChange: (changes: Partial<QuestionDraft>) => void;
};

export function QuestionLocaleFields({
  locale,
  draft,
  errors,
  onChange,
}: QuestionLocaleFieldsProps) {
  const t = useTranslations('admin.questions.form');
  const isBase = locale === 'uz';

  return (
    <>
      {draft.bank === 'cert_y2' ? (
        <TextAreaField
          label={t('scenarioText')}
          rows={5}
          maxLength={QUESTION_SCENARIO_TEXT_MAX}
          value={draft.scenarioText[locale]}
          error={isBase && errors.scenarioText ? t('errors.scenarioText') : undefined}
          onChange={(event) =>
            onChange({ scenarioText: { ...draft.scenarioText, [locale]: event.target.value } })
          }
        />
      ) : null}
      <TextAreaField
        label={t('text')}
        rows={4}
        maxLength={QUESTION_TEXT_MAX}
        value={draft.text[locale]}
        error={isBase && errors.text ? t('errors.text') : undefined}
        onChange={(event) => onChange({ text: { ...draft.text, [locale]: event.target.value } })}
      />
      {draft.type === 'mcq' ? (
        draft.options.map((option, index) => (
          <TextField
            key={index}
            label={t('option', { number: index + 1 })}
            maxLength={QUESTION_OPTION_MAX}
            value={option[locale]}
            error={
              isBase && errors.options && option.uz.trim() === '' ? t('errors.options') : undefined
            }
            onChange={(event) =>
              onChange({
                options: draft.options.map((current, currentIndex) =>
                  currentIndex === index ? { ...current, [locale]: event.target.value } : current,
                ),
              })
            }
          />
        ))
      ) : (
        <TextAreaField
          label={t('displayAnswer')}
          rows={2}
          maxLength={QUESTION_DISPLAY_ANSWER_MAX}
          helperText={t('displayAnswerHelp')}
          value={draft.displayAnswer[locale]}
          error={isBase && errors.displayAnswer ? t('errors.displayAnswer') : undefined}
          onChange={(event) =>
            onChange({ displayAnswer: { ...draft.displayAnswer, [locale]: event.target.value } })
          }
        />
      )}
      <TextAreaField
        label={t('explanation')}
        rows={4}
        maxLength={QUESTION_EXPLANATION_MAX}
        value={draft.explanation[locale]}
        error={isBase && errors.explanation ? t('errors.explanation') : undefined}
        onChange={(event) =>
          onChange({ explanation: { ...draft.explanation, [locale]: event.target.value } })
        }
      />
    </>
  );
}
