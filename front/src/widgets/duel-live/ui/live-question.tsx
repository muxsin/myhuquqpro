'use client';

import { Clock } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { formatDuration, type DuelQuestionEvent } from '@/entities/duel';
import { AnswerOption, type AnswerOptionState } from '@/entities/question';
import { cn, pickI18nText } from '@/shared/lib';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  ConfirmDialog,
} from '@/shared/ui';
import { useCountdown } from '../model/use-countdown';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

const KEYBOARD_CHOICE_MAP: Readonly<Record<string, number>> = {
  '1': 0,
  '2': 1,
  '3': 2,
  '4': 3,
  a: 0,
  b: 1,
  c: 2,
  d: 3,
};

export type LiveQuestionProps = Readonly<{
  question: DuelQuestionEvent;
  myChoice: number | null;
  roundClosed: boolean;
  answerPending: boolean;
  clockOffsetMs: number;
  leavePending: boolean;
  onAnswer: (choice: number) => void;
  onLeave: () => void;
  className?: string | undefined;
}>;

export function LiveQuestion({
  question,
  myChoice,
  roundClosed,
  answerPending,
  clockOffsetMs,
  leavePending,
  onAnswer,
  onLeave,
  className,
}: LiveQuestionProps) {
  const locale = useLocale();
  const t = useTranslations('duel');
  const tPractice = useTranslations('practice');
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);

  const remainingSeconds = useCountdown(question.endsAt, clockOffsetMs);
  const isLocked = myChoice !== null || roundClosed || answerPending || remainingSeconds <= 0;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isLocked || leaveDialogOpen) {
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const choice = KEYBOARD_CHOICE_MAP[event.key.toLowerCase()];
      if (choice !== undefined) {
        event.preventDefault();
        onAnswer(choice);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isLocked, leaveDialogOpen, onAnswer]);

  const topicLabel = question.topicName ? pickI18nText(question.topicName, locale) : null;
  const scenarioLabel = question.scenarioText ? pickI18nText(question.scenarioText, locale) : null;
  const questionLabel = pickI18nText(question.text, locale);

  const timerVariant =
    remainingSeconds <= 5 ? 'destructive' : remainingSeconds <= 10 ? 'warning' : 'neutral';

  const resolveOptionState = (index: number): AnswerOptionState => {
    if (myChoice === index) {
      return 'selected';
    }
    if (isLocked) {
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
            <span className="text-body2-m text-muted-foreground tabular-nums">
              {tPractice('questionCounter', {
                current: question.index + 1,
                total: question.total,
              })}
            </span>
          </div>

          <Badge variant={timerVariant} role="timer" aria-live="off" className="tabular-nums">
            <Clock className="size-3.5" aria-hidden="true" />
            <span>{formatDuration(remainingSeconds * 1_000)}</span>
          </Badge>
        </div>

        {scenarioLabel ? (
          <div className="space-y-1 rounded-control border border-border bg-secondary px-4 py-3">
            <p className="text-label-m text-muted-foreground">{tPractice('scenarioTitle')}</p>
            <p className="whitespace-pre-line text-body2-s text-foreground">{scenarioLabel}</p>
          </div>
        ) : null}

        <h2 className="text-subtitle-l text-foreground">{questionLabel}</h2>
      </CardHeader>

      <CardContent className="space-y-2.5 pt-5">
        {question.options.map((option, idx) => (
          <AnswerOption
            key={`${question.index}-opt-${idx}`}
            letter={OPTION_LETTERS[idx] ?? String(idx + 1)}
            text={pickI18nText(option, locale)}
            state={resolveOptionState(idx)}
            keyboardHint={String(idx + 1)}
            disabled={isLocked}
            onClick={() => onAnswer(idx)}
          />
        ))}
      </CardContent>

      <CardFooter className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-body2-s text-muted-foreground">
          {roundClosed ? t('nextQuestionSoon') : myChoice !== null ? t('answerLocked') : ''}
        </p>

        <ConfirmDialog
          open={leaveDialogOpen}
          onOpenChange={setLeaveDialogOpen}
          title={t('leaveConfirmTitle')}
          description={t('leaveConfirmDescription')}
          confirmLabel={t('leaveButton')}
          cancelLabel={t('cancelButton')}
          variant="destructive"
          loading={leavePending}
          onConfirm={onLeave}
          trigger={
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={leavePending}
              className="w-full sm:w-auto"
            >
              {t('leaveButton')}
            </Button>
          }
        />
      </CardFooter>
    </Card>
  );
}
