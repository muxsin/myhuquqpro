'use client';

import { useTranslations } from 'next-intl';
import type { TimerChoice } from '@/entities/attempt';
import { useStartAttempt } from '@/features/start-attempt';
import { Button } from '@/shared/ui';

export type TopicPracticeButtonProps = Readonly<{
  topicId: string;
  timerMinutes: TimerChoice;
}>;

export function TopicPracticeButton({ topicId, timerMinutes }: TopicPracticeButtonProps) {
  const t = useTranslations('topicGrid');
  const { start, isPending } = useStartAttempt({
    kind: 'practice',
    topicId,
    fixedTimerMinutes: timerMinutes,
    includeTimer: true,
  });

  return (
    <Button type="button" size="sm" loading={isPending} onClick={start} className="flex-1">
      {t('practiceButton')}
    </Button>
  );
}
