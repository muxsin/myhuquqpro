import { and, asc, count, desc, eq, inArray, isNull, lte, sql } from 'drizzle-orm';
import { users } from '../../core/db/schema/accounts.js';
import { duelParticipants, duels } from '../../core/db/schema/activity.js';
import type {
  Duel,
  DuelParticipant,
  NewDuel,
  NewDuelParticipant,
} from '../../core/db/schema/activity.js';
import { questions, topics } from '../../core/db/schema/content.js';
import type { I18nOptions, I18nText } from '../../core/db/types.js';
import type { Executor, Tx } from '../../core/db/tx.js';
import type { DuelSeatResult } from './duels.outcome.js';

export type DuelParticipantWithNameRow = {
  participant: DuelParticipant;
  userName: string;
};

export type UserDuelPageRow = {
  duel: Duel;
  mySeat: DuelParticipant;
};

export async function acquireLiveUserLock(tx: Tx, userId: string): Promise<void> {
  const lockKey = `duel:live:user:${userId}`;
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${lockKey}))`);
}

export async function insertDuelInSavepoint(tx: Tx, values: NewDuel): Promise<Duel> {
  return tx.transaction(async (sp) => {
    const [row] = await sp.insert(duels).values(values).returning();
    if (!row) {
      throw new Error('Failed to insert duel row');
    }
    return row;
  });
}

export async function insertDuelParticipant(
  tx: Tx,
  values: NewDuelParticipant,
): Promise<DuelParticipant> {
  const [row] = await tx.insert(duelParticipants).values(values).returning();
  if (!row) {
    throw new Error('Failed to insert duel participant row');
  }
  return row;
}

export async function findDuelBySlug(executor: Executor, slug: string): Promise<Duel | undefined> {
  const [row] = await executor.select().from(duels).where(eq(duels.slug, slug));
  return row;
}

export async function findDuelBySlugForUpdate(tx: Tx, slug: string): Promise<Duel | undefined> {
  const [row] = await tx.select().from(duels).where(eq(duels.slug, slug)).for('update');
  return row;
}

export async function findDuelById(executor: Executor, duelId: string): Promise<Duel | undefined> {
  const [row] = await executor.select().from(duels).where(eq(duels.id, duelId));
  return row;
}

export async function findDuelByIdForUpdate(tx: Tx, duelId: string): Promise<Duel | undefined> {
  const [row] = await tx.select().from(duels).where(eq(duels.id, duelId)).for('update');
  return row;
}

export async function expireWaitingDuelIfPast(
  executor: Executor,
  duelId: string,
  now: Date,
): Promise<boolean> {
  const updated = await executor
    .update(duels)
    .set({ status: 'expired' })
    .where(and(eq(duels.id, duelId), eq(duels.status, 'waiting'), lte(duels.expiresAt, now)))
    .returning({ id: duels.id });
  return updated.length > 0;
}

export async function expireWaitingDuelsByIds(
  executor: Executor,
  duelIds: readonly string[],
  now: Date,
): Promise<string[]> {
  if (duelIds.length === 0) return [];
  const updated = await executor
    .update(duels)
    .set({ status: 'expired' })
    .where(
      and(inArray(duels.id, [...duelIds]), eq(duels.status, 'waiting'), lte(duels.expiresAt, now)),
    )
    .returning({ id: duels.id });
  return updated.map((row) => row.id);
}

export async function findDuelParticipantsWithNames(
  executor: Executor,
  duelId: string,
): Promise<DuelParticipantWithNameRow[]> {
  return executor
    .select({
      participant: duelParticipants,
      userName: users.name,
    })
    .from(duelParticipants)
    .innerJoin(users, eq(duelParticipants.userId, users.id))
    .where(eq(duelParticipants.duelId, duelId))
    .orderBy(asc(duelParticipants.seat));
}

export async function findDuelParticipantsForUpdate(
  tx: Tx,
  duelId: string,
): Promise<DuelParticipant[]> {
  return tx
    .select()
    .from(duelParticipants)
    .where(eq(duelParticipants.duelId, duelId))
    .orderBy(asc(duelParticipants.seat))
    .for('update');
}

export async function findDuelParticipantByAttemptId(
  executor: Executor,
  attemptId: string,
): Promise<DuelParticipant | undefined> {
  const [row] = await executor
    .select()
    .from(duelParticipants)
    .where(eq(duelParticipants.attemptId, attemptId));
  return row;
}

export async function findLatestPendingDuelSeatForUser(
  executor: Executor,
  userId: string,
): Promise<{ duel: Duel; participant: DuelParticipant } | undefined> {
  const [row] = await executor
    .select({
      duel: duels,
      participant: duelParticipants,
    })
    .from(duelParticipants)
    .innerJoin(duels, eq(duelParticipants.duelId, duels.id))
    .where(
      and(
        eq(duelParticipants.userId, userId),
        eq(duels.mode, 'link'),
        isNull(duelParticipants.attemptId),
        inArray(duels.status, ['waiting', 'in_progress']),
      ),
    )
    .orderBy(desc(duels.createdAt))
    .limit(1);
  return row;
}

export async function findUserActiveLiveDuels(executor: Executor, userId: string): Promise<Duel[]> {
  const rows = await executor
    .select({ duel: duels })
    .from(duelParticipants)
    .innerJoin(duels, eq(duelParticipants.duelId, duels.id))
    .where(
      and(
        eq(duelParticipants.userId, userId),
        eq(duels.mode, 'live'),
        inArray(duels.status, ['waiting', 'in_progress']),
      ),
    )
    .orderBy(desc(duels.createdAt));
  return rows.map((row) => row.duel);
}

export async function findUserNameById(executor: Executor, userId: string): Promise<string> {
  const [row] = await executor
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return row?.name ?? '';
}

export type LiveQuestionContentRow = {
  id: string;
  topicName: I18nText | null;
  scenarioText: I18nText | null;
  text: I18nText;
  options: I18nOptions | null;
  correctIndex: number | null;
};

export async function findLiveQuestionsByIds(
  executor: Executor,
  questionIds: readonly string[],
): Promise<LiveQuestionContentRow[]> {
  if (questionIds.length === 0) return [];
  const rows = await executor
    .select({
      id: questions.id,
      topicName: topics.name,
      scenarioText: questions.scenarioText,
      text: questions.text,
      options: questions.options,
      correctIndex: questions.correctIndex,
    })
    .from(questions)
    .leftJoin(topics, eq(questions.topicId, topics.id))
    .where(inArray(questions.id, [...questionIds]));

  return rows.map((row) => ({
    ...row,
    topicName: row.topicName ?? null,
  }));
}

export async function setDuelParticipantAttemptId(
  tx: Tx,
  duelId: string,
  seat: number,
  attemptId: string,
): Promise<void> {
  await tx
    .update(duelParticipants)
    .set({ attemptId })
    .where(and(eq(duelParticipants.duelId, duelId), eq(duelParticipants.seat, seat)));
}

export async function setDuelParticipantSettlement(
  tx: Tx,
  input: {
    duelId: string;
    seat: number;
    correctCount: number | null;
    durationMs: number | null;
    result: DuelSeatResult | null;
  },
): Promise<void> {
  await tx
    .update(duelParticipants)
    .set({
      correctCount: input.correctCount,
      durationMs: input.durationMs,
      result: input.result,
    })
    .where(and(eq(duelParticipants.duelId, input.duelId), eq(duelParticipants.seat, input.seat)));
}

export async function setDuelTerminalStatus(
  executor: Executor,
  input: {
    duelId: string;
    status: 'finished' | 'abandoned' | 'expired';
    winnerId: string | null;
    finishedAt: Date;
  },
): Promise<void> {
  await executor
    .update(duels)
    .set({
      status: input.status,
      winnerId: input.winnerId,
      finishedAt: input.finishedAt,
    })
    .where(eq(duels.id, input.duelId));
}

export async function findInProgressLiveDuels(executor: Executor): Promise<Duel[]> {
  return executor
    .select()
    .from(duels)
    .where(and(eq(duels.mode, 'live'), eq(duels.status, 'in_progress')));
}

export async function findWaitingLiveDuels(executor: Executor): Promise<Duel[]> {
  return executor
    .select()
    .from(duels)
    .where(and(eq(duels.mode, 'live'), eq(duels.status, 'waiting')));
}

export async function expireAllPastWaitingLiveDuels(
  executor: Executor,
  now: Date,
): Promise<string[]> {
  const updated = await executor
    .update(duels)
    .set({ status: 'expired' })
    .where(and(eq(duels.mode, 'live'), eq(duels.status, 'waiting'), lte(duels.expiresAt, now)))
    .returning({ id: duels.id });
  return updated.map((row) => row.id);
}

export async function markDuelInProgress(tx: Tx, duelId: string): Promise<void> {
  await tx.update(duels).set({ status: 'in_progress' }).where(eq(duels.id, duelId));
}

export async function updateDuelParticipantScore(
  tx: Tx,
  input: {
    duelId: string;
    seat: number;
    attemptId: string;
    correctCount: number;
    durationMs: number;
  },
): Promise<void> {
  await tx
    .update(duelParticipants)
    .set({
      attemptId: input.attemptId,
      correctCount: input.correctCount,
      durationMs: input.durationMs,
    })
    .where(and(eq(duelParticipants.duelId, input.duelId), eq(duelParticipants.seat, input.seat)));
}

export async function setDuelParticipantResult(
  tx: Tx,
  duelId: string,
  seat: number,
  result: DuelSeatResult,
): Promise<void> {
  await tx
    .update(duelParticipants)
    .set({ result })
    .where(and(eq(duelParticipants.duelId, duelId), eq(duelParticipants.seat, seat)));
}

export async function markDuelFinished(
  tx: Tx,
  input: { duelId: string; winnerId: string | null; finishedAt: Date },
): Promise<void> {
  await tx
    .update(duels)
    .set({
      status: 'finished',
      winnerId: input.winnerId,
      finishedAt: input.finishedAt,
    })
    .where(eq(duels.id, input.duelId));
}

export async function countUserDuels(executor: Executor, userId: string): Promise<number> {
  const [row] = await executor
    .select({ total: count() })
    .from(duelParticipants)
    .where(eq(duelParticipants.userId, userId));
  return row?.total ?? 0;
}

export async function findUserDuelsPage(
  executor: Executor,
  input: { userId: string; limit: number; offset: number },
): Promise<UserDuelPageRow[]> {
  return executor
    .select({
      duel: duels,
      mySeat: duelParticipants,
    })
    .from(duelParticipants)
    .innerJoin(duels, eq(duelParticipants.duelId, duels.id))
    .where(eq(duelParticipants.userId, input.userId))
    .orderBy(desc(duels.createdAt), desc(duels.id))
    .limit(input.limit)
    .offset(input.offset);
}

export async function findParticipantsWithNamesForDuels(
  executor: Executor,
  duelIds: readonly string[],
): Promise<DuelParticipantWithNameRow[]> {
  if (duelIds.length === 0) return [];
  return executor
    .select({
      participant: duelParticipants,
      userName: users.name,
    })
    .from(duelParticipants)
    .innerJoin(users, eq(duelParticipants.userId, users.id))
    .where(inArray(duelParticipants.duelId, [...duelIds]))
    .orderBy(asc(duelParticipants.seat));
}
