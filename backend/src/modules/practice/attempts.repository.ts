import { and, asc, desc, eq, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import type { AttemptGrade, SelectedAttemptItem } from '../../core/attempts/policy.js';
import {
  attempts,
  attemptItems,
  certificates,
  duelParticipants,
  duels,
  userQuestionState,
} from '../../core/db/schema/activity.js';
import type { Attempt, AttemptItem, NewAttempt } from '../../core/db/schema/activity.js';
import { questions, topics } from '../../core/db/schema/content.js';
import type { Question, Topic } from '../../core/db/schema/content.js';
import type { Executor, Tx } from '../../core/db/tx.js';
import type { AttemptAnswer } from './attempts.schema.js';

export type AttemptOwnerRef =
  { userId: string; guestTokenHash?: never } | { userId?: never; guestTokenHash: string };

export type AttemptItemJoinedRow = {
  item: AttemptItem;
  question: Question;
  topic: Pick<Topic, 'id' | 'name' | 'sort'> | null;
  isSaved: boolean;
};

export type RetryQuestionRow = {
  questionId: string;
  type: Question['type'];
  bank: Question['bank'];
};

function ownerPredicate(owner: AttemptOwnerRef) {
  return owner.userId !== undefined
    ? eq(attempts.userId, owner.userId)
    : eq(attempts.guestTokenHash, owner.guestTokenHash);
}

export async function acquireOwnerAttemptLock(tx: Tx, lockKey: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${lockKey}))`);
}

export async function findAttemptById(
  executor: Executor,
  attemptId: string,
): Promise<Attempt | undefined> {
  const [row] = await executor.select().from(attempts).where(eq(attempts.id, attemptId));
  return row;
}

export async function findAttemptByIdForUpdate(
  tx: Tx,
  attemptId: string,
): Promise<Attempt | undefined> {
  const [row] = await tx.select().from(attempts).where(eq(attempts.id, attemptId)).for('update');
  return row;
}

export async function findLatestActiveAttemptByOwner(
  executor: Executor,
  owner: AttemptOwnerRef,
): Promise<Attempt | undefined> {
  const [row] = await executor
    .select()
    .from(attempts)
    .where(and(ownerPredicate(owner), eq(attempts.status, 'active'), ne(attempts.kind, 'duel')))
    .orderBy(desc(attempts.startedAt))
    .limit(1);
  return row;
}

export async function expireActiveAttemptsForOwner(tx: Tx, owner: AttemptOwnerRef): Promise<void> {
  await tx
    .update(attempts)
    .set({ status: 'expired' })
    .where(and(ownerPredicate(owner), eq(attempts.status, 'active'), ne(attempts.kind, 'duel')));
}

export async function insertAttemptWithItems(
  tx: Tx,
  attemptValues: NewAttempt,
  selectedItems: readonly SelectedAttemptItem[],
): Promise<Attempt> {
  const [created] = await tx.insert(attempts).values(attemptValues).returning();
  if (!created) {
    throw new Error('Failed to insert attempt row');
  }
  if (selectedItems.length > 0) {
    await tx.insert(attemptItems).values(
      selectedItems.map((item, position) => ({
        attemptId: created.id,
        position,
        questionId: item.questionId,
        optionOrder: item.optionOrder,
      })),
    );
  }
  return created;
}

export async function markQuestionsSeen(
  tx: Tx,
  userId: string,
  questionIds: readonly string[],
  now: Date,
): Promise<void> {
  const uniqueIds = [...new Set(questionIds)];
  if (uniqueIds.length === 0) return;

  await tx
    .insert(userQuestionState)
    .values(
      uniqueIds.map((questionId) => ({
        userId,
        questionId,
        seenAt: now,
      })),
    )
    .onConflictDoUpdate({
      target: [userQuestionState.userId, userQuestionState.questionId],
      set: {
        seenAt: sql`coalesce(${userQuestionState.seenAt}, excluded.seen_at)`,
      },
    });
}

export async function findActiveRetryQuestions(
  tx: Tx,
  originalAttemptId: string,
): Promise<RetryQuestionRow[]> {
  return tx
    .select({
      questionId: attemptItems.questionId,
      type: questions.type,
      bank: questions.bank,
    })
    .from(attemptItems)
    .innerJoin(questions, eq(attemptItems.questionId, questions.id))
    .where(
      and(
        eq(attemptItems.attemptId, originalAttemptId),
        eq(questions.isActive, true),
        isNull(questions.deletedAt),
      ),
    )
    .orderBy(asc(attemptItems.position));
}

export async function findAttemptItemsWithQuestions(
  executor: Executor,
  attemptId: string,
  userId: string | null = null,
): Promise<AttemptItemJoinedRow[]> {
  const rows = await executor
    .select({
      item: attemptItems,
      question: questions,
      topic: {
        id: topics.id,
        name: topics.name,
        sort: topics.sort,
      },
      savedAt: userQuestionState.savedAt,
    })
    .from(attemptItems)
    .innerJoin(questions, eq(attemptItems.questionId, questions.id))
    .leftJoin(topics, eq(questions.topicId, topics.id))
    .leftJoin(
      userQuestionState,
      and(
        eq(userQuestionState.questionId, attemptItems.questionId),
        userId !== null ? eq(userQuestionState.userId, userId) : sql`false`,
      ),
    )
    .where(eq(attemptItems.attemptId, attemptId))
    .orderBy(asc(attemptItems.position));

  return rows.map((row) => ({
    item: row.item,
    question: row.question,
    topic: row.topic?.id ? row.topic : null,
    isSaved: row.savedAt !== null,
  }));
}

export async function findAttemptItemWithQuestion(
  tx: Tx,
  attemptId: string,
  position: number,
): Promise<{ item: AttemptItem; question: Question } | undefined> {
  const [row] = await tx
    .select({
      item: attemptItems,
      question: questions,
    })
    .from(attemptItems)
    .innerJoin(questions, eq(attemptItems.questionId, questions.id))
    .where(and(eq(attemptItems.attemptId, attemptId), eq(attemptItems.position, position)));
  return row;
}

export async function savePracticeAnswerIfUnanswered(
  executor: Executor,
  attemptId: string,
  position: number,
  answer: AttemptAnswer,
  isCorrect: boolean,
  now: Date,
): Promise<boolean> {
  const updated = await executor
    .update(attemptItems)
    .set({
      answer,
      isCorrect,
      answeredAt: now,
    })
    .where(
      and(
        eq(attemptItems.attemptId, attemptId),
        eq(attemptItems.position, position),
        isNull(attemptItems.answeredAt),
      ),
    )
    .returning({ position: attemptItems.position });
  return updated.length > 0;
}

export async function findAnsweredItem(
  executor: Executor,
  attemptId: string,
  position: number,
): Promise<{ answer: unknown; answeredAt: Date } | undefined> {
  const [row] = await executor
    .select({ answer: attemptItems.answer, answeredAt: attemptItems.answeredAt })
    .from(attemptItems)
    .where(and(eq(attemptItems.attemptId, attemptId), eq(attemptItems.position, position)));
  if (!row?.answeredAt) return undefined;
  return { answer: row.answer, answeredAt: row.answeredAt };
}

export async function findAnsweredItemsAtPosition(
  executor: Executor,
  attemptIds: readonly string[],
  position: number,
): Promise<{ attemptId: string; answer: unknown; answeredAt: Date }[]> {
  if (attemptIds.length === 0) return [];
  const rows = await executor
    .select({
      attemptId: attemptItems.attemptId,
      answer: attemptItems.answer,
      answeredAt: attemptItems.answeredAt,
    })
    .from(attemptItems)
    .where(
      and(
        inArray(attemptItems.attemptId, [...attemptIds]),
        eq(attemptItems.position, position),
        isNotNull(attemptItems.answeredAt),
      ),
    );
  return rows.flatMap((row) =>
    row.answeredAt
      ? [{ attemptId: row.attemptId, answer: row.answer, answeredAt: row.answeredAt }]
      : [],
  );
}

export async function saveExamAnswer(
  tx: Tx,
  attemptId: string,
  position: number,
  answer: AttemptAnswer | null,
  now: Date,
): Promise<boolean> {
  const updated = await tx
    .update(attemptItems)
    .set({
      answer,
      isCorrect: null,
      answeredAt: answer === null ? null : now,
    })
    .where(and(eq(attemptItems.attemptId, attemptId), eq(attemptItems.position, position)))
    .returning({ position: attemptItems.position });
  return updated.length > 0;
}

export async function toggleAttemptItemFlag(
  tx: Tx,
  attemptId: string,
  position: number,
): Promise<{ position: number; flagged: boolean } | undefined> {
  const [updated] = await tx
    .update(attemptItems)
    .set({ flagged: sql`not ${attemptItems.flagged}` })
    .where(and(eq(attemptItems.attemptId, attemptId), eq(attemptItems.position, position)))
    .returning({ position: attemptItems.position, flagged: attemptItems.flagged });
  return updated;
}

export async function updateAttemptItemsCorrectness(
  tx: Tx,
  attemptId: string,
  positions: readonly number[],
  isCorrect: boolean,
): Promise<void> {
  if (positions.length === 0) return;
  await tx
    .update(attemptItems)
    .set({ isCorrect })
    .where(
      and(eq(attemptItems.attemptId, attemptId), inArray(attemptItems.position, [...positions])),
    );
}

export async function claimFirstTimeSolvedQuestions(
  tx: Tx,
  userId: string,
  correctQuestionIds: readonly string[],
  now: Date,
): Promise<number> {
  const uniqueIds = [...new Set(correctQuestionIds)];
  if (uniqueIds.length === 0) return 0;

  await tx
    .insert(userQuestionState)
    .values(uniqueIds.map((questionId) => ({ userId, questionId })))
    .onConflictDoNothing({
      target: [userQuestionState.userId, userQuestionState.questionId],
    });

  const locked = await tx
    .select({
      questionId: userQuestionState.questionId,
      solvedAt: userQuestionState.solvedAt,
    })
    .from(userQuestionState)
    .where(
      and(eq(userQuestionState.userId, userId), inArray(userQuestionState.questionId, uniqueIds)),
    )
    .for('update');

  const newlySolvedIds = locked.filter((row) => row.solvedAt === null).map((row) => row.questionId);

  if (newlySolvedIds.length === 0) return 0;

  await tx
    .update(userQuestionState)
    .set({ solvedAt: now })
    .where(
      and(
        eq(userQuestionState.userId, userId),
        inArray(userQuestionState.questionId, newlySolvedIds),
        isNull(userQuestionState.solvedAt),
      ),
    );

  return newlySolvedIds.length;
}

export async function upsertWrongQuestions(
  tx: Tx,
  userId: string,
  wrongQuestionIds: readonly string[],
  now: Date,
): Promise<void> {
  const uniqueIds = [...new Set(wrongQuestionIds)];
  if (uniqueIds.length === 0) return;

  await tx
    .insert(userQuestionState)
    .values(
      uniqueIds.map((questionId) => ({
        userId,
        questionId,
        wrongAt: now,
      })),
    )
    .onConflictDoUpdate({
      target: [userQuestionState.userId, userQuestionState.questionId],
      set: { wrongAt: sql`excluded.wrong_at` },
    });
}

export async function markAttemptFinished(
  tx: Tx,
  attemptId: string,
  summary: {
    finishedAt: Date;
    correctCount: number;
    percent: number;
    grade: AttemptGrade;
    coinsAwarded: number;
    xpAwarded: number;
  },
): Promise<void> {
  await tx
    .update(attempts)
    .set({
      status: 'finished',
      finishedAt: summary.finishedAt,
      correctCount: summary.correctCount,
      percent: summary.percent,
      grade: summary.grade,
      coinsAwarded: summary.coinsAwarded,
      xpAwarded: summary.xpAwarded,
    })
    .where(eq(attempts.id, attemptId));
}

export async function findCertificatePublicCodeByUserTopic(
  executor: Executor,
  userId: string,
  topicId: string,
): Promise<string | null> {
  const [row] = await executor
    .select({ publicCode: certificates.publicCode })
    .from(certificates)
    .where(and(eq(certificates.userId, userId), eq(certificates.topicId, topicId)));
  return row?.publicCode ?? null;
}

export async function findDuelSlugByAttemptId(
  executor: Executor,
  attemptId: string,
): Promise<{ slug: string } | null> {
  const [row] = await executor
    .select({ slug: duels.slug })
    .from(duelParticipants)
    .innerJoin(duels, eq(duelParticipants.duelId, duels.id))
    .where(eq(duelParticipants.attemptId, attemptId))
    .limit(1);
  return row ? { slug: row.slug } : null;
}

export async function isActiveLiveDuelAttempt(
  executor: Executor,
  attemptId: string,
): Promise<boolean> {
  const [row] = await executor
    .select({ id: duels.id })
    .from(duelParticipants)
    .innerJoin(duels, eq(duelParticipants.duelId, duels.id))
    .where(
      and(
        eq(duelParticipants.attemptId, attemptId),
        eq(duels.mode, 'live'),
        inArray(duels.status, ['waiting', 'in_progress']),
      ),
    )
    .limit(1);
  return row !== undefined;
}
