import type { LeaderboardResponse } from '@/entities/attempt';
import type { TopicSummary } from '@/entities/topic';
import { DtmCalculator } from '@/features/dtm-calculator';
import { GlobalSearch } from '@/features/global-search';
import { LegacyHashRedirect } from '@/features/legacy-hash-redirect';
import { HomeFaq } from '@/widgets/home-faq';
import { LeaderboardList } from '@/widgets/leaderboard';
import { SectionsHub } from '@/widgets/sections-hub';
import { HomePracticeSection } from './home-practice-section';

export type HomeViewProps = Readonly<{
  initialTopics?: readonly TopicSummary[] | undefined;
  initialLeaderboard?: LeaderboardResponse | undefined;
  initialQuery?: string | undefined;
}>;

export function HomeView({ initialTopics, initialLeaderboard, initialQuery }: HomeViewProps) {
  return (
    <div className="space-y-10">
      <LegacyHashRedirect />
      <HomePracticeSection initialTopics={initialTopics} />

      <GlobalSearch initialQuery={initialQuery} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
        <DtmCalculator />
        <LeaderboardList initialData={initialLeaderboard} />
      </div>

      <SectionsHub />

      <HomeFaq />
    </div>
  );
}
