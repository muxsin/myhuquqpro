'use client';

import { useArticles } from '@/entities/article';
import type { KnownTopic } from '../model/weak-topics';
import { WeakTopicRow } from './weak-topic-row';

export type WeakTopicListProps = Readonly<{
  topics: readonly KnownTopic[];
}>;

export function WeakTopicList({ topics }: WeakTopicListProps) {
  const { items } = useArticles();

  return (
    <ul className="divide-y divide-border">
      {topics.map((topic) => (
        <WeakTopicRow
          key={topic.topicId}
          topic={topic}
          articleSlug={items.find((article) => article.relatedTopicId === topic.topicId)?.slug}
        />
      ))}
    </ul>
  );
}
