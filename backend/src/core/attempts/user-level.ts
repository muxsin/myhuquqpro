import { and, eq, inArray, isNull, max } from 'drizzle-orm';
import { LEVEL_KINDS } from '../config/constants.js';
import { attempts } from '../db/schema/activity.js';
import type { Executor } from '../db/tx.js';
import { computeGrade } from './policy.js';
import type { AttemptGrade } from './policy.js';

export type UserLevel = {
  percent: number;
  grade: AttemptGrade;
};

export async function findUserLevel(executor: Executor, userId: string): Promise<UserLevel | null> {
  const [row] = await executor
    .select({ percent: max(attempts.percent) })
    .from(attempts)
    .where(
      and(
        eq(attempts.userId, userId),
        eq(attempts.status, 'finished'),
        inArray(attempts.kind, [...LEVEL_KINDS]),
        isNull(attempts.retryOf),
      ),
    );
  const percent = row?.percent ?? null;
  return percent === null ? null : { percent, grade: computeGrade(percent) };
}
