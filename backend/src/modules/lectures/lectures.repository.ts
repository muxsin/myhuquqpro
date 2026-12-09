import { and, asc, eq, sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import { lectures, topics } from '../../core/db/schema/content.js';
import type { Lecture } from '../../core/db/schema/content.js';
import type { Executor } from '../../core/db/tx.js';
import type { I18nText } from '../../core/db/types.js';

export type LectureRow = Lecture;
export type LectureListRow = Pick<Lecture, 'id' | 'topicId' | 'position' | 'heading'>;

export async function findAdminLectures(
  executor: Executor,
  params: { topic?: string | undefined; page: number; size: number },
): Promise<{ rows: LectureListRow[]; total: number }> {
  const conditions: SQL[] = [];
  if (params.topic) conditions.push(eq(lectures.topicId, params.topic));
  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const [rows, totals] = await Promise.all([
    executor
      .select({
        id: lectures.id,
        topicId: lectures.topicId,
        position: lectures.position,
        heading: lectures.heading,
      })
      .from(lectures)
      .where(where)
      .orderBy(asc(lectures.topicId), asc(lectures.position), asc(lectures.id))
      .limit(params.size)
      .offset((params.page - 1) * params.size),
    executor
      .select({ total: sql<number>`count(*)::int` })
      .from(lectures)
      .where(where),
  ]);
  return { rows, total: totals[0]?.total ?? 0 };
}

export async function findLectureById(
  executor: Executor,
  id: string,
): Promise<LectureRow | undefined> {
  const [row] = await executor.select().from(lectures).where(eq(lectures.id, id));
  return row;
}

export async function findLecturesByTopic(
  executor: Executor,
  topicId: string,
): Promise<LectureListRow[]> {
  return executor
    .select({
      id: lectures.id,
      topicId: lectures.topicId,
      position: lectures.position,
      heading: lectures.heading,
    })
    .from(lectures)
    .where(eq(lectures.topicId, topicId))
    .orderBy(asc(lectures.position), asc(lectures.id));
}

export async function lockTopic(executor: Executor, topicId: string): Promise<boolean> {
  const rows = await executor
    .select({ id: topics.id })
    .from(topics)
    .where(eq(topics.id, topicId))
    .for('update');
  return rows.length > 0;
}

export async function nextLecturePosition(executor: Executor, topicId: string): Promise<number> {
  const [row] = await executor
    .select({ max: sql<number>`coalesce(max(${lectures.position}), 0)::int` })
    .from(lectures)
    .where(eq(lectures.topicId, topicId));
  return (row?.max ?? 0) + 1;
}

export async function insertLecture(
  executor: Executor,
  values: { topicId: string; position: number; heading: I18nText; body: I18nText },
): Promise<LectureRow> {
  const [row] = await executor.insert(lectures).values(values).returning();
  if (!row) throw new Error('Failed to insert lecture');
  return row;
}

export async function updateLectureById(
  executor: Executor,
  id: string,
  values: { heading?: I18nText | undefined; body?: I18nText | undefined },
): Promise<LectureRow | undefined> {
  const [row] = await executor.update(lectures).set(values).where(eq(lectures.id, id)).returning();
  return row;
}

export async function deleteLectureById(executor: Executor, id: string): Promise<boolean> {
  const rows = await executor
    .delete(lectures)
    .where(eq(lectures.id, id))
    .returning({ id: lectures.id });
  return rows.length > 0;
}

export async function setLecturePosition(
  executor: Executor,
  id: string,
  position: number,
): Promise<void> {
  await executor.update(lectures).set({ position }).where(eq(lectures.id, id));
}
