'use client';

import { useState } from 'react';
import type { TimerChoice } from '@/entities/attempt';
import type { TopicSummary } from '@/entities/topic';
import { HomeTestEntry } from '@/widgets/home-test-entry';
import { QuickStats } from '@/widgets/quick-stats';
import { TopicGrid } from '@/widgets/topic-grid';

export type HomePracticeSectionProps = Readonly<{
  initialTopics?: readonly TopicSummary[] | undefined;
}>;

export function HomePracticeSection({ initialTopics }: HomePracticeSectionProps) {
  const [timerMinutes, setTimerMinutes] = useState<TimerChoice>(30);
  const topicsCount = initialTopics?.length ?? 0;

  return (
    <div className="space-y-8">
      <HomeTestEntry timerMinutes={timerMinutes} onTimerChange={setTimerMinutes} />
      <QuickStats topicsCount={topicsCount} />
      <TopicGrid initialTopics={initialTopics} timerMinutes={timerMinutes} />
    </div>
  );
}
