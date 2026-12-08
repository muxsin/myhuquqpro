import { and, asc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { courseProgress, userQuestionState } from '../../core/db/schema/activity.js';
import type { CourseProgress } from '../../core/db/schema/activity.js';
import { lectures, questions, topics } from '../../core/db/schema/content.js';
import type { Question } from '../../core/db/schema/content.js';
import type { Executor, Tx } from '../../core/db/tx.js';
import type { CourseLecture, CourseTopic } from './course.schema.js';

export type CoursePoolQuestion = {
  id: string;
  type: Question['type'];
};

export async function findAllTopicsOrdered(executor: Executor): Promise<CourseTopic[]> {
  return executor
    .select({
      id: topics.id,
      sort: topics.sort,
      icon: topics.icon,
      name: topics.name,
      description: topics.description,
    })
    .from(topics)
    .orderBy(asc(topics.sort), asc(topics.id));
}

export async function findTopicById(
  executor: Executor,
  topicId: string,
): Promise<CourseTopic | undefined> {
  const [row] = await executor
    .select({
      id: topics.id,
      sort: topics.sort,
      icon: topics.icon,
      name: topics.name,
      description: topics.description,
    })
    .from(topics)
    .where(eq(topics.id, topicId));
  return row;
}

export async function findLecturesByTopicId(
  executor: Executor,
  topicId: string,
): Promise<CourseLecture[]> {
  return executor
    .select({
      id: lectures.id,
      position: lectures.position,
      heading: lectures.heading,
      body: lectures.body,
    })
    .from(lectures)
    .where(eq(lectures.topicId, topicId))
    .orderBy(asc(lectures.position), asc(lectures.id));
}

export async function findCourseProgressByUser(
  executor: Executor,
  userId: string,
): Promise<CourseProgress[]> {
  return executor.select().from(courseProgress).where(eq(courseProgress.userId, userId));
}

export async function findCourseProgressByUserAndTopic(
  executor: Executor,
  userId: string,
  topicId: string,
): Promise<CourseProgress | undefined> {
  const [row] = await executor
    .select()
    .from(courseProgress)
    .where(and(eq(courseProgress.userId, userId), eq(courseProgress.topicId, topicId)));
  return row;
}

export async function upsertCourseRead(
  executor: Executor,
  userId: string,
  topicId: string,
  now: Date,
): Promise<CourseProgress> {
  const [row] = await executor
    .insert(courseProgress)
    .values({
      userId,
      topicId,
      readAt: now,
    })
    .onConflictDoUpdate({
      target: [courseProgress.userId, courseProgress.topicId],
      set: {
        readAt: sql`coalesce(${courseProgress.readAt}, excluded.read_at)`,
      },
    })
    .returning();
  if (!row) {
    throw new Error('Failed to upsert course read progress');
  }
  return row;
}

export async function upsertStage2Progress(
  tx: Tx,
  userId: string,
  topicId: string,
  percent: number,
  passedAt: Date | null,
): Promise<CourseProgress> {
  const [row] = await tx
    .insert(courseProgress)
    .values({
      userId,
      topicId,
      s2Best: percent,
      s2PassedAt: passedAt,
    })
    .onConflictDoUpdate({
      target: [courseProgress.userId, courseProgress.topicId],
      set: {
        s2Best: sql`greatest(coalesce(${courseProgress.s2Best}, -1), excluded.s2_best)`,
        s2PassedAt: sql`coalesce(${courseProgress.s2PassedAt}, excluded.s2_passed_at)`,
      },
    })
    .returning();
  if (!row) {
    throw new Error('Failed to upsert stage 2 course progress');
  }
  return row;
}

export async function upsertStage3Progress(
  tx: Tx,
  userId: string,
  topicId: string,
  percent: number,
  passedAt: Date | null,
): Promise<CourseProgress> {
  const [row] = await tx
    .insert(courseProgress)
    .values({
      userId,
      topicId,
      s3Best: percent,
      s3PassedAt: passedAt,
    })
    .onConflictDoUpdate({
      target: [courseProgress.userId, courseProgress.topicId],
      set: {
        s3Best: sql`greatest(coalesce(${courseProgress.s3Best}, -1), excluded.s3_best)`,
        s3PassedAt: sql`coalesce(${courseProgress.s3PassedAt}, excluded.s3_passed_at)`,
      },
    })
    .returning();
  if (!row) {
    throw new Error('Failed to upsert stage 3 course progress');
  }
  return row;
}

export async function findCourseQuestionPool(
  executor: Executor,
  topicId: string,
): Promise<CoursePoolQuestion[]> {
  return executor
    .select({
      id: questions.id,
      type: questions.type,
    })
    .from(questions)
    .where(
      and(
        eq(questions.topicId, topicId),
        inArray(questions.bank, ['practice', 'cert_y1']),
        eq(questions.isActive, true),
        isNull(questions.deletedAt),
      ),
    )
    .orderBy(asc(questions.id));
}

export async function findSeenQuestionIdsInCoursePool(
  executor: Executor,
  userId: string,
  poolQuestionIds: readonly string[],
): Promise<string[]> {
  const uniqueIds = [...new Set(poolQuestionIds)];
  if (uniqueIds.length === 0) return [];

  const rows = await executor
    .select({ questionId: userQuestionState.questionId })
    .from(userQuestionState)
    .where(
      and(
        eq(userQuestionState.userId, userId),
        inArray(userQuestionState.questionId, uniqueIds),
        isNotNull(userQuestionState.seenAt),
      ),
    );
  return rows.map((row) => row.questionId);
}
