'use client';

import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { parseExamSection, type AttemptItemView } from '@/entities/attempt';
import { AnswerOption, type AnswerOptionState } from '@/entities/question';
import { useAnswerQuestion } from '@/features/answer-question';
import { ToggleFlagButton } from '@/features/toggle-flag';
import { ToggleSavedButton } from '@/features/toggle-saved';
import { cn, pickI18nText } from '@/shared/lib';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  FormError,
  TextField,
} from '@/shared/ui';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export type QuestionCardProps = Readonly<{
  attemptId: string;
  mode: 'practice' | 'exam';
  item: AttemptItemView;
  totalCount: number;
  isSaved?: boolean | undefined;
  onSavedChange?: ((questionId: string, saved: boolean) => void) | undefined;
  onPrev?: (() => void) | undefined;
  onNext?: (() => void) | undefined;
  hasPrev?: boolean | undefined;
  hasNext?: boolean | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
}>;

export function QuestionCard({
  attemptId,
  mode,
  item,
  totalCount,
  isSaved = false,
  onSavedChange,
  onPrev,
  onNext,
  hasPrev = false,
  hasNext = false,
  disabled = false,
  className,
}: QuestionCardProps) {
  const locale = useLocale();
  const t = useTranslations('practice');
  const tCommon = useTranslations('common');

  const {
    openText,
    setOpenText,
    selectedIndex,
    networkError,
    actionError,
    isLocked,
    isPending,
    selectMcqOption,
    clearAnswer,
    submitOpenAnswer,
    retry,
  } = useAnswerQuestion({
    attemptId,
    mode,
    item,
    disabled,
    onNext: hasNext ? onNext : undefined,
  });

  const isPracticeAnswered = mode === 'practice' && Boolean(item.answeredAt);
  const examSection = parseExamSection(item.section);
  const sectionLabel = examSection ? t(`examSections.${examSection}`) : item.section;
  const topicLabel = item.topicName ? pickI18nText(item.topicName, locale) : null;
  const scenarioLabel = item.scenarioText ? pickI18nText(item.scenarioText, locale) : null;
  const questionLabel = pickI18nText(item.text, locale);
  const explanationLabel = item.explanation ? pickI18nText(item.explanation, locale) : null;
  const displayAnswerLabel = item.displayAnswer ? pickI18nText(item.displayAnswer, locale) : null;

  const resolveOptionState = (index: number): AnswerOptionState => {
    if (isPracticeAnswered) {
      if (item.correctIndex === index) {
        return 'correct';
      }
      if (selectedIndex === index && item.isCorrect === false) {
        return 'wrong';
      }
      return 'disabled';
    }
    if (selectedIndex === index) {
      return 'selected';
    }
    if (disabled) {
      return 'disabled';
    }
    return 'idle';
  };

  return (
    <Card className={cn('w-full', className)}>
      <CardHeader className="gap-3 border-b border-border pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {topicLabel ? <Badge variant="info">{topicLabel}</Badge> : null}
            {sectionLabel ? <Badge variant="neutral">{sectionLabel}</Badge> : null}
            <span className="text-body2-m text-muted-foreground tabular-nums">
              {t('questionCounter', { current: item.position + 1, total: totalCount })}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <ToggleFlagButton
              attemptId={attemptId}
              position={item.position}
              flagged={item.flagged}
              disabled={disabled}
            />
            <ToggleSavedButton
              key={item.questionId}
              questionId={item.questionId}
              initialSaved={isSaved}
              onToggled={(saved) => onSavedChange?.(item.questionId, saved)}
              disabled={disabled}
            />
          </div>
        </div>

        {scenarioLabel ? (
          <div className="space-y-1 rounded-control border border-border bg-secondary px-4 py-3">
            <p className="text-label-m text-muted-foreground">{t('scenarioTitle')}</p>
            <p className="whitespace-pre-line text-body2-s text-foreground">{scenarioLabel}</p>
          </div>
        ) : null}

        <h2 className="text-subtitle-l text-foreground">{questionLabel}</h2>
      </CardHeader>

      <CardContent className="space-y-4 pt-5">
        {item.type === 'mcq' && item.options ? (
          <div className="space-y-2.5">
            {item.options.map((option, idx) => (
              <AnswerOption
                key={`${item.questionId}-opt-${idx}`}
                letter={OPTION_LETTERS[idx] ?? String(idx + 1)}
                text={pickI18nText(option, locale)}
                state={resolveOptionState(idx)}
                keyboardHint={String(idx + 1)}
                disabled={isLocked || isPending}
                onClick={() => selectMcqOption(idx)}
              />
            ))}
            {mode === 'exam' && selectedIndex !== null ? (
              <div className="flex justify-end pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isLocked || isPending}
                  onClick={clearAnswer}
                >
                  {t('clearAnswer')}
                </Button>
              </div>
            ) : null}
          </div>
        ) : (
          <form onSubmit={submitOpenAnswer} noValidate className="flex flex-col gap-3 sm:flex-row">
            <TextField
              name={`open-answer-${item.position}`}
              label={t('openPlaceholder')}
              value={openText}
              onChange={(event) => setOpenText(event.target.value)}
              disabled={isLocked || isPending}
              containerClassName="flex-1"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                type="submit"
                loading={isPending}
                disabled={isLocked || openText.trim().length === 0}
                className="flex-1 sm:h-12 sm:flex-none"
              >
                {mode === 'exam' && item.answer ? t('openUpdate') : t('openSubmit')}
              </Button>
              {mode === 'exam' && item.answer !== null ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={isLocked || isPending}
                  onClick={clearAnswer}
                  className="sm:h-12"
                >
                  {t('clearAnswer')}
                </Button>
              ) : null}
            </div>
          </form>
        )}

        {networkError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-warning/30 bg-warning-soft px-3.5 py-2.5 text-body2-s text-warning-soft-foreground"
          >
            <span>{networkError}</span>
            <Button type="button" variant="outline" size="sm" onClick={retry} loading={isPending}>
              <RotateCcw className="size-4" aria-hidden="true" />
              <span>{tCommon('retry')}</span>
            </Button>
          </div>
        ) : null}

        <FormError message={actionError} />

        {isPracticeAnswered ? (
          <div
            className={cn(
              'space-y-2 rounded-control border px-4 py-3',
              item.isCorrect
                ? 'border-success/30 bg-success-soft text-success-soft-foreground'
                : 'border-destructive/30 bg-destructive-soft text-destructive-soft-foreground',
            )}
          >
            <div className="flex items-center gap-2">
              <Badge variant={item.isCorrect ? 'success' : 'destructive'}>
                {item.isCorrect ? t('correctBadge') : t('wrongBadge')}
              </Badge>
            </div>
            {displayAnswerLabel ? (
              <p className="text-body2-m">
                {t('correctAnswer')}: {displayAnswerLabel}
              </p>
            ) : null}
            {explanationLabel ? (
              <div className="space-y-1 text-body2-s text-foreground">
                <p className="font-semibold">{t('explanationTitle')}</p>
                <p>{explanationLabel}</p>
              </div>
            ) : null}
          </div>
        ) : null}
      </CardContent>

      {onPrev || onNext ? (
        <CardFooter className="hidden justify-between border-t border-border pt-4 md:flex">
          <Button
            type="button"
            variant="outline"
            disabled={!hasPrev}
            onClick={onPrev}
            className={!onPrev ? 'invisible' : undefined}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
            <span>{t('previousQuestion')}</span>
          </Button>
          <Button
            type="button"
            variant="default"
            disabled={!hasNext}
            onClick={onNext}
            className={!onNext ? 'invisible' : undefined}
          >
            <span>{t('nextQuestion')}</span>
            <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
        </CardFooter>
      ) : null}
    </Card>
  );
}
