'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  attemptKeys,
  getAttempt,
  useAttemptPositionStore,
  type AttemptView,
} from '@/entities/attempt';
import { useDuel } from '@/entities/duel';
import { sessionKeys } from '@/entities/session';
import { useFinishAttempt } from '@/features/finish-attempt';
import { ROUTES } from '@/shared/config';
import { useRouter } from '@/shared/i18n';
import { Button, ErrorState, Skeleton } from '@/shared/ui';
import { ExamBar } from '@/widgets/exam-bar';
import { QuestionCard } from '@/widgets/question-card';

export type QuizViewProps = Readonly<{
  attemptId: string;
}>;

export function QuizView({ attemptId }: QuizViewProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const t = useTranslations('testsViews.quiz');
  const tPractice = useTranslations('practice');
  const tCommon = useTranslations('common');

  const storedPosition = useAttemptPositionStore((state) => state.positions[attemptId] ?? 0);
  const setPosition = useAttemptPositionStore((state) => state.setPosition);
  const [savedMap, setSavedMap] = useState<Readonly<Record<string, boolean>>>({});

  const {
    data: attempt,
    isLoading,
    isError,
    refetch,
  } = useQuery<AttemptView>({
    queryKey: attemptKeys.detail(attemptId),
    queryFn: ({ signal }) => getAttempt(attemptId, { signal }),
    retry: false,
  });

  const duelSlug = attempt?.kind === 'duel' ? (attempt.duel?.slug ?? '') : '';
  const { data: duel } = useDuel(duelSlug, {
    enabled: Boolean(duelSlug),
  });

  const { finish } = useFinishAttempt({ attemptId });

  useEffect(() => {
    if (attempt && (attempt.status === 'finished' || attempt.status === 'expired')) {
      void queryClient.invalidateQueries({ queryKey: sessionKeys.me() });
      router.replace(ROUTES.result(attempt.id));
    }
  }, [attempt, queryClient, router]);

  const isExamMode = attempt?.mode === 'exam';

  const handleTimeUp = useCallback(async () => {
    try {
      await finish();
      toast.info(isExamMode ? tPractice('examTimeUp') : tPractice('timeUp'));
      return true;
    } catch {
      return false;
    }
  }, [finish, isExamMode, tPractice]);

  if (isLoading) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={tCommon('loading')}
        className="mx-auto w-full max-w-3xl space-y-4"
      >
        <Skeleton className="h-16 w-full rounded-card" />
        <Skeleton className="h-80 w-full rounded-card" />
      </div>
    );
  }

  if (isError || !attempt) {
    return (
      <div className="mx-auto w-full max-w-3xl">
        <ErrorState
          titleAs="h1"
          title={t('loadError')}
          retryLabel={tCommon('retry')}
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  if (attempt.status === 'finished' || attempt.status === 'expired') {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={tCommon('loading')}
        className="mx-auto w-full max-w-3xl space-y-4"
      >
        <Skeleton className="h-16 w-full rounded-card" />
        <Skeleton className="h-80 w-full rounded-card" />
      </div>
    );
  }

  const totalCount = attempt.items.length;
  const maxPosition = Math.max(0, totalCount - 1);
  const currentPosition = Math.min(maxPosition, Math.max(0, storedPosition));
  const currentItem = attempt.items[currentPosition];

  if (!currentItem) {
    return (
      <div className="mx-auto w-full max-w-3xl">
        <ErrorState
          titleAs="h1"
          title={t('loadError')}
          retryLabel={tCommon('retry')}
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  const hasPrev = currentPosition > 0;
  const hasNext = currentPosition < maxPosition;

  const goToPosition = (nextPos: number) => {
    const clamped = Math.min(maxPosition, Math.max(0, nextPos));
    setPosition(attempt.id, clamped);
  };

  const seat1Name = duel?.seats.find((seat) => seat.seat === 1)?.name.trim();
  const seat2Name = duel?.seats.find((seat) => seat.seat === 2)?.name.trim();
  const duelTitle =
    attempt.kind === 'duel' && seat1Name
      ? t('duelTitle', {
          p1: seat1Name,
          p2: seat2Name || t('duelOpponentPending'),
        })
      : null;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 pb-20 md:pb-4">
      <h1 className={duelTitle ? 'text-subtitle-l text-foreground' : 'sr-only'}>
        {duelTitle ?? t('title')}
      </h1>

      <ExamBar
        attemptId={attempt.id}
        items={attempt.items}
        currentPosition={currentPosition}
        serverNow={attempt.serverNow}
        deadlineAt={attempt.deadlineAt}
        onSelectPosition={goToPosition}
        onTimeUp={handleTimeUp}
      />

      <QuestionCard
        attemptId={attempt.id}
        mode={attempt.mode}
        item={currentItem}
        totalCount={totalCount}
        isSaved={savedMap[currentItem.questionId] ?? currentItem.isSaved ?? false}
        onSavedChange={(questionId, saved) =>
          setSavedMap((prev) => ({ ...prev, [questionId]: saved }))
        }
        hasPrev={hasPrev}
        hasNext={hasNext}
        onPrev={() => goToPosition(currentPosition - 1)}
        onNext={() => goToPosition(currentPosition + 1)}
      />

      <div className="sticky bottom-18 z-20 flex items-center justify-between gap-2 rounded-card border border-border bg-card p-3 md:hidden">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!hasPrev}
          onClick={() => goToPosition(currentPosition - 1)}
          className="flex-1"
        >
          <ChevronLeft className="size-4 shrink-0" aria-hidden="true" />
          <span>{tPractice('previousShort')}</span>
        </Button>
        <Button
          type="button"
          variant="default"
          size="sm"
          disabled={!hasNext}
          onClick={() => goToPosition(currentPosition + 1)}
          className="flex-1"
        >
          <span>{tPractice('nextShort')}</span>
          <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
