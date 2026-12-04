import { and, desc, eq, isNotNull, sql } from 'drizzle-orm';
import type { AttemptKind } from '../../core/attempts/policy.js';
import { attempts } from '../../core/db/schema/activity.js';
import { topics } from '../../core/db/schema/content.js';
import type { I18nText } from '../../core/db/types.js';
import type { Executor } from '../../core/db/tx.js';
import type { ResultsCursorPayload } from './results.schema.js';

export type FinishedAttemptRow = {
  id: string;
  kind: AttemptKind;
  topicId: string | null;
  topicName: I18nText | null;
  questionCount: number;
  correctCount: number;
  percent: number | null;
  grade: string | null;
  coinsAwarded: number;
  xpAwarded: number;
  startedAt: Date;
  finishedAt: Date | null;
  cursorFinishedAt: string;
};

export async function findFinishedResultsPage(
  executor: Executor,
  input: {
    userId: string;
    cursor: ResultsCursorPayload | null;
    limit: number;
  },
): Promise<FinishedAttemptRow[]> {
  const conditions = [
    eq(attempts.userId, input.userId),
    eq(attempts.status, 'finished'),
    isNotNull(attempts.finishedAt),
  ];

  if (input.cursor) {
    conditions.push(
      sql`(${attempts.finishedAt}, ${attempts.id}) < (${input.cursor.finishedAt}::timestamptz, ${input.cursor.id}::uuid)`,
    );
  }

  return executor
    .select({
      id: attempts.id,
      kind: attempts.kind,
      topicId: attempts.topicId,
      topicName: topics.name,
      questionCount: attempts.questionCount,
      correctCount: attempts.correctCount,
      percent: attempts.percent,
      grade: attempts.grade,
      coinsAwarded: attempts.coinsAwarded,
      xpAwarded: attempts.xpAwarded,
      startedAt: attempts.startedAt,
      finishedAt: attempts.finishedAt,
      cursorFinishedAt: sql<string>`to_char(${attempts.finishedAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
    })
    .from(attempts)
    .leftJoin(topics, eq(attempts.topicId, topics.id))
    .where(and(...conditions))
    .orderBy(desc(attempts.finishedAt), desc(attempts.id))
    .limit(input.limit + 1);
}
