import type { ArticleCardDto } from '@/entities/article';
import type { LeaderboardResponse } from '@/entities/attempt';
import type { ShopItem } from '@/entities/shop-item';
import type { TopicSummary } from '@/entities/topic';
import { DtmCalculator } from '@/features/dtm-calculator';
import { GlobalSearch } from '@/features/global-search';
import { LegacyHashRedirect } from '@/features/legacy-hash-redirect';
import { HomeArticles } from '@/widgets/home-articles';
import { HomeFaq } from '@/widgets/home-faq';
import { LeaderboardList } from '@/widgets/leaderboard';
import { SectionsHub } from '@/widgets/sections-hub';
import { ShopPicks } from '@/widgets/shop-picks';
import { HomePracticeSection } from './home-practice-section';

export type HomeViewProps = Readonly<{
  initialTopics?: readonly TopicSummary[] | undefined;
  initialLeaderboard?: LeaderboardResponse | undefined;
  initialQuery?: string | undefined;
  materials?: readonly ShopItem[] | undefined;
  articles?: readonly ArticleCardDto[] | undefined;
}>;

export function HomeView({
  initialTopics,
  initialLeaderboard,
  initialQuery,
  materials = [],
  articles = [],
}: HomeViewProps) {
  return (
    <div className="space-y-10">
      <LegacyHashRedirect />
      <HomePracticeSection
        initialTopics={initialTopics}
        materials={<ShopPicks items={materials} limit={4} />}
      />

      <HomeArticles articles={articles} />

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
