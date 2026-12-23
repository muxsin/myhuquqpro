'use client';

import { useState } from 'react';
import type { TimerChoice } from '@/entities/attempt';
import { useTopics, type TopicSummary } from '@/entities/topic';
import { HomeTestEntry } from '@/widgets/home-test-entry';
import { QuickStats } from '@/widgets/quick-stats';
import { TopicGrid } from '@/widgets/topic-grid';

export type HomePracticeSectionProps = Readonly<{
  initialTopics?: readonly TopicSummary[] | undefined;
}>;

export function HomePracticeSection({ initialTopics }: HomePracticeSectionProps) {
  const [timerMinutes, setTimerMinutes] = useState<TimerChoice>(30);
  const { topics } = useTopics(
    initialTopics !== undefined ? { initialData: { topics: [...initialTopics] } } : undefined,
  );

  return (
    <div className="space-y-8">
      <HomeTestEntry />
      <QuickStats topicsCount={topics.length} />
      <TopicGrid
        initialTopics={initialTopics}
        timerMinutes={timerMinutes}
        onTimerChange={setTimerMinutes}
      />
    </div>
  );
}
