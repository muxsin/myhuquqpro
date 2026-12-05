'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { parseExamSection, type AttemptItemView } from '@/entities/attempt';
import { cn, pickI18nText } from '@/shared/lib';
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  SegmentedControl,
  type SegmentedControlOption,
} from '@/shared/ui';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

type ReviewFilter = 'all' | 'wrong';

function formatUserAnswer(item: AttemptItemView, locale: string, unansweredLabel: string): string {
  if (!item.answer) {
    return unansweredLabel;
  }
  if ('text' in item.answer) {
    return item.answer.text;
  }
  const idx = item.answer.selectedIndex;
  const optionText = item.options?.[idx] ? pickI18nText(item.options[idx], locale) : '';
  const letter = OPTION_LETTERS[idx] ?? String(idx + 1);
  return optionText ? `${letter}. ${optionText}` : letter;
}

function formatCorrectAnswer(item: AttemptItemView, locale: string): string | null {
  if (item.displayAnswer) {
    return pickI18nText(item.displayAnswer, locale);
  }
  if (
    item.correctIndex !== undefined &&
    item.correctIndex !== null &&
    item.options?.[item.correctIndex]
  ) {
    const letter = OPTION_LETTERS[item.correctIndex] ?? String(item.correctIndex + 1);
    return `${letter}. ${pickI18nText(item.options[item.correctIndex]!, locale)}`;
  }
  return null;
}

export type AttemptReviewProps = Readonly<{
  items: readonly AttemptItemView[];
  className?: string | undefined;
}>;

export function AttemptReview({ items, className }: AttemptReviewProps) {
  const locale = useLocale();
  const t = useTranslations('practice');
  const [filter, setFilter] = useState<ReviewFilter>('all');

  const filterOptions: readonly SegmentedControlOption<ReviewFilter>[] = [
    { value: 'all', label: t('filterAll') },
    { value: 'wrong', label: t('filterWrong') },
  ];

  const filteredItems =
    filter === 'wrong' ? items.filter((item) => item.isCorrect !== true) : items;

  return (
    <section className={cn('space-y-4', className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-subtitle-l text-foreground">{t('reviewTitle')}</h2>
        <SegmentedControl
          size="sm"
          aria-label={t('reviewTitle')}
          options={filterOptions}
          value={filter}
          onValueChange={setFilter}
        />
      </div>

      {filteredItems.length === 0 ? (
        <EmptyState title={t('noWrongAnswers')} />
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item) => {
            const examSection = parseExamSection(item.section);
            const topicLabel = item.topicName ? pickI18nText(item.topicName, locale) : null;
            const scenarioLabel = item.scenarioText
              ? pickI18nText(item.scenarioText, locale)
              : null;
            const userAnswer = formatUserAnswer(item, locale, t('unanswered'));
            const correctAnswer = formatCorrectAnswer(item, locale);
            const explanation = item.explanation ? pickI18nText(item.explanation, locale) : null;

            return (
              <Card key={item.questionId}>
                <CardHeader className="gap-2 pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-label-m text-muted-foreground tabular-nums">
                        #{item.position + 1}
                      </span>
                      {examSection ? (
                        <Badge variant="neutral" size="sm">
                          {t(`examSections.${examSection}`)}
                        </Badge>
                      ) : null}
                      {topicLabel ? (
                        <Badge variant="info" size="sm">
                          {topicLabel}
                        </Badge>
                      ) : null}
                    </div>
                    <Badge
                      variant={
                        item.isCorrect === true
                          ? 'success'
                          : item.answeredAt
                            ? 'destructive'
                            : 'neutral'
                      }
                      size="sm"
                    >
                      {item.isCorrect === true
                        ? t('correctBadge')
                        : item.answeredAt
                          ? t('wrongBadge')
                          : t('unanswered')}
                    </Badge>
                  </div>
                  <CardTitle className="text-body-l leading-snug">
                    {pickI18nText(item.text, locale)}
                  </CardTitle>
                </CardHeader>

                <CardContent className="space-y-2 text-body2-s">
                  {scenarioLabel ? (
                    <div className="rounded-control border border-border bg-secondary px-3 py-2 text-foreground">
                      {scenarioLabel}
                    </div>
                  ) : null}
                  <p className="text-muted-foreground">
                    <span className="font-medium text-foreground">{t('yourAnswer')}: </span>
                    <span>{userAnswer}</span>
                  </p>
                  {correctAnswer && item.isCorrect !== true ? (
                    <p className="text-success-soft-foreground">
                      <span className="font-medium">{t('correctAnswer')}: </span>
                      <span>{correctAnswer}</span>
                    </p>
                  ) : null}
                  {explanation ? (
                    <div className="rounded-control border border-border bg-secondary px-3 py-2 text-foreground">
                      <span className="font-medium">{t('explanationTitle')}: </span>
                      <span>{explanation}</span>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
