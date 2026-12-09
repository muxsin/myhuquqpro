import { asc, eq, sql } from 'drizzle-orm';
import { lectures, questions, scenarioSets, topics } from '../../core/db/schema/content.js';
import type { Topic } from '../../core/db/schema/content.js';
import type { Executor } from '../../core/db/tx.js';
import type { I18nText } from '../../core/db/types.js';

export type AdminTopicRow = Topic & { questionCount: number; lectureCount: number };

const countedColumns = {
  id: topics.id,
  sort: topics.sort,
  icon: topics.icon,
  name: topics.name,
  description: topics.description,
  questionCount: sql<number>`(select count(*)::int from questions q where q.topic_id = topics.id and q.deleted_at is null)`,
  lectureCount: sql<number>`(select count(*)::int from lectures l where l.topic_id = topics.id)`,
};

export async function findAdminTopics(executor: Executor): Promise<AdminTopicRow[]> {
  return executor.select(countedColumns).from(topics).orderBy(asc(topics.sort), asc(topics.id));
}

export async function findAdminTopicById(
  executor: Executor,
  id: string,
): Promise<AdminTopicRow | undefined> {
  const [row] = await executor.select(countedColumns).from(topics).where(eq(topics.id, id));
  return row;
}

export async function findTopicRowById(executor: Executor, id: string): Promise<Topic | undefined> {
  const [row] = await executor.select().from(topics).where(eq(topics.id, id));
  return row;
}

export async function countTopicDependents(
  executor: Executor,
  id: string,
): Promise<{ questions: number; scenarioSets: number; lectures: number }> {
  const [q, s, l] = await Promise.all([
    executor
      .select({ n: sql<number>`count(*)::int` })
      .from(questions)
      .where(eq(questions.topicId, id)),
    executor
      .select({ n: sql<number>`count(*)::int` })
      .from(scenarioSets)
      .where(eq(scenarioSets.topicId, id)),
    executor
      .select({ n: sql<number>`count(*)::int` })
      .from(lectures)
      .where(eq(lectures.topicId, id)),
  ]);
  return { questions: q[0]?.n ?? 0, scenarioSets: s[0]?.n ?? 0, lectures: l[0]?.n ?? 0 };
}

export type TopicValues = {
  sort: number;
  icon: string;
  name: I18nText;
  description: I18nText;
};

export async function insertTopic(
  executor: Executor,
  id: string,
  values: TopicValues,
): Promise<Topic> {
  const [row] = await executor
    .insert(topics)
    .values({ id, ...values })
    .returning();
  if (!row) throw new Error('Failed to insert topic');
  return row;
}

export async function updateTopicById(
  executor: Executor,
  id: string,
  values: { [K in keyof TopicValues]?: TopicValues[K] | undefined },
): Promise<Topic | undefined> {
  const [row] = await executor.update(topics).set(values).where(eq(topics.id, id)).returning();
  return row;
}

export async function deleteTopicById(executor: Executor, id: string): Promise<boolean> {
  const rows = await executor.delete(topics).where(eq(topics.id, id)).returning({ id: topics.id });
  return rows.length > 0;
}
