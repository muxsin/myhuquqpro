import type { TopicBreakdownItem } from '@/entities/attempt';
import { WEAK_TOPIC_LIMIT, WEAK_TOPIC_PERCENT } from '@/shared/config';
import type { I18nText } from '@/shared/lib';

export type KnownTopic = TopicBreakdownItem & { topicId: string; topicName: I18nText };

export function getKnownTopics(breakdown: readonly TopicBreakdownItem[]): KnownTopic[] {
  return breakdown.filter(
    (item): item is KnownTopic => item.topicId !== null && item.topicName !== null,
  );
}

export function getWeakTopics(topics: readonly KnownTopic[]): KnownTopic[] {
  return topics
    .filter((item) => item.percent < WEAK_TOPIC_PERCENT)
    .sort((left, right) => left.percent - right.percent)
    .slice(0, WEAK_TOPIC_LIMIT);
}
