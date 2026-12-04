import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { questions, topics } from '../../core/db/schema/content.js';
import type { I18nText } from '../../core/db/types.js';
import type { Executor } from '../../core/db/tx.js';

export type TopicSummaryRow = {
  id: string;
  sort: number;
  icon: string;
  name: I18nText;
  description: I18nText;
  practiceCount: number;
};

export async function findTopicsWithPracticeCount(executor: Executor): Promise<TopicSummaryRow[]> {
  return executor
    .select({
      id: topics.id,
      sort: topics.sort,
      icon: topics.icon,
      name: topics.name,
      description: topics.description,
      practiceCount: sql<number>`count(${questions.id})::int`,
    })
    .from(topics)
    .leftJoin(
      questions,
      and(
        eq(questions.topicId, topics.id),
        eq(questions.bank, 'practice'),
        eq(questions.isActive, true),
        isNull(questions.deletedAt),
      ),
    )
    .groupBy(topics.id)
    .orderBy(asc(topics.sort), asc(topics.id));
}
