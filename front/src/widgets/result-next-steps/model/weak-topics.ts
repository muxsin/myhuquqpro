import type { TopicBreakdownItem } from '@/entities/attempt';
import type { I18nText } from '@/shared/lib';

const WEAK_TOPIC_PERCENT = 70;
const WEAK_TOPIC_LIMIT = 3;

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
