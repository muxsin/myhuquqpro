import type {
  AttemptCreateInput,
  AttemptGrade,
  AttemptKind,
  AttemptMode,
  AttemptPolicy,
  AttemptRewardsHook,
  AttemptSource,
  SelectedAttemptItem,
} from '../../core/attempts/policy.js';
import { computeGrade, computePercent } from '../../core/attempts/policy.js';
import type { AuthUser } from '../../core/auth/active-user.js';
import { generateOpaqueToken, hashToken } from '../../core/auth/tokens.js';
import {
  ATTEMPT_DEADLINE_GRACE_SECONDS,
  COURSE_S3_PASS_PERCENT,
} from '../../core/config/constants.js';
import type { Attempt } from '../../core/db/schema/activity.js';
import type { Question } from '../../core/db/schema/content.js';
import { withTx } from '../../core/db/tx.js';
import type { Executor, RootDatabase, Tx } from '../../core/db/tx.js';
import type { I18nText } from '../../core/db/types.js';
import { AppError } from '../../core/http/app-error.js';
import { isOpenAnswerMatch } from './lib/normalize-answer.js';
import { shuffleOptionOrder } from './lib/shuffle.js';
import {
  acquireOwnerAttemptLock,
  claimFirstTimeSolvedQuestions,
  expireActiveAttemptsForOwner,
  findActiveRetryQuestions,
  findAnsweredItem,
  findAnsweredItemsAtPosition,
  findAttemptById,
  findAttemptByIdForUpdate,
  findAttemptItemWithQuestion,
  findAttemptItemsWithQuestions,
  findCertificatePublicCodeByUserTopic,
  findDuelSlugByAttemptId,
  findLatestActiveAttemptByOwner,
  insertAttemptWithItems,
  isActiveLiveDuelAttempt,
  markAttemptFinished,
  markQuestionsSeen,
  saveExamAnswer,
  savePracticeAnswerIfUnanswered,
  toggleAttemptItemFlag,
  updateAttemptItemsCorrectness,
  upsertWrongQuestions,
} from './attempts.repository.js';
import type { AttemptItemJoinedRow, AttemptOwnerRef } from './attempts.repository.js';
import { attemptAnswerSchema, mcqAnswerSchema, openAnswerSchema } from './attempts.schema.js';
import type {
  AttemptAnswer,
  AttemptDuelMeta,
  AttemptItemView,
  AttemptView,
  CreateAttemptBody,
  SubmitAnswerBody,
  SubmitAnswerResponse,
  ToggleFlagResponse,
  TopicBreakdownItem,
} from './attempts.schema.js';

export type AttemptActor = {
  user: AuthUser | null;
  guestToken: string | null;
};

export type CreateAttemptResult = {
  attempt: AttemptView;
  guestTokenToSet: string | null;
};

export type AttemptsServiceDeps = {
  db: RootDatabase;
  policies: readonly AttemptPolicy[];
  rewardsHook: AttemptRewardsHook;
  now?: (() => Date) | undefined;
};

export type AttemptsService = {
  createAttempt: (actor: AttemptActor, input: CreateAttemptBody) => Promise<CreateAttemptResult>;
  getActiveAttempt: (actor: AttemptActor) => Promise<AttemptView | null>;
  getAttempt: (actor: AttemptActor, attemptId: string) => Promise<AttemptView>;
  submitAnswer: (
    actor: AttemptActor,
    attemptId: string,
    input: SubmitAnswerBody,
  ) => Promise<SubmitAnswerResponse>;
  toggleFlag: (
    actor: AttemptActor,
    attemptId: string,
    position: number,
  ) => Promise<ToggleFlagResponse>;
  finishAttempt: (actor: AttemptActor, attemptId: string) => Promise<AttemptView>;
};

const GUEST_TOKEN_FORMAT_RE = /^[A-Za-z0-9_-]{43,128}$/;

function ignoresTopicAndSource(kind: AttemptKind): boolean {
  return kind === 'exam' || kind === 'demo' || kind === 'legal_en' || kind === 'duel';
}

async function persistNewAttemptInTx(
  tx: Tx,
  input: {
    owner: AttemptOwnerRef;
    kind: AttemptKind;
    source: AttemptSource | null;
    retryOf: string | null;
    timerMinutes: number;
    topicId: string | null;
    startedAt: Date;
    deadlineAt: Date | null;
    selectedItems: readonly SelectedAttemptItem[];
    userIdForSeen: string | null;
    expirePreviousActive?: boolean;
  },
): Promise<Attempt> {
  if (input.expirePreviousActive ?? true) {
    await expireActiveAttemptsForOwner(tx, input.owner);
  }

  const created = await insertAttemptWithItems(
    tx,
    {
      userId: input.owner.userId ?? null,
      guestTokenHash: input.owner.guestTokenHash ?? null,
      kind: input.kind,
      source: input.source,
      retryOf: input.retryOf,
      timerMinutes: input.timerMinutes,
      topicId: input.topicId,
      status: 'active',
      startedAt: input.startedAt,
      deadlineAt: input.deadlineAt,
      questionCount: input.selectedItems.length,
    },
    input.selectedItems,
  );

  if (input.userIdForSeen !== null) {
    await markQuestionsSeen(
      tx,
      input.userIdForSeen,
      input.selectedItems.map((item) => item.questionId),
      input.startedAt,
    );
  }

  return created;
}

export async function createDuelAttemptInTx(
  tx: Tx,
  input: {
    userId: string;
    items: readonly SelectedAttemptItem[];
    now: Date;
  },
): Promise<Attempt> {
  if (input.items.length === 0) {
    throw new AppError('VALIDATION_ERROR', 'No questions available for attempt');
  }
  await acquireOwnerAttemptLock(tx, `attempt:owner:user:${input.userId}`);
  return persistNewAttemptInTx(tx, {
    owner: { userId: input.userId },
    kind: 'duel',
    source: null,
    retryOf: null,
    timerMinutes: 0,
    topicId: null,
    startedAt: input.now,
    deadlineAt: null,
    selectedItems: input.items,
    userIdForSeen: input.userId,
    expirePreviousActive: false,
  });
}

export async function recordDuelAttemptAnswer(
  executor: Executor,
  input: {
    attemptId: string;
    position: number;
    choice: number;
    isCorrect: boolean;
    answeredAt: Date;
  },
): Promise<{ choice: number; answeredAt: Date } | null> {
  const inserted = await savePracticeAnswerIfUnanswered(
    executor,
    input.attemptId,
    input.position,
    { selectedIndex: input.choice },
    input.isCorrect,
    input.answeredAt,
  );
  if (inserted) return { choice: input.choice, answeredAt: input.answeredAt };
  const stored = await findAnsweredItem(executor, input.attemptId, input.position);
  const parsed = mcqAnswerSchema.safeParse(stored?.answer);
  if (!stored || !parsed.success) return null;
  return { choice: parsed.data.selectedIndex, answeredAt: stored.answeredAt };
}

export async function findDuelAnswersAtPosition(
  executor: Executor,
  attemptIds: readonly string[],
  position: number,
): Promise<{ attemptId: string; choice: number; answeredAt: Date }[]> {
  const rows = await findAnsweredItemsAtPosition(executor, attemptIds, position);
  return rows.flatMap((row) => {
    const parsed = mcqAnswerSchema.safeParse(row.answer);
    return parsed.success
      ? [
          {
            attemptId: row.attemptId,
            choice: parsed.data.selectedIndex,
            answeredAt: row.answeredAt,
          },
        ]
      : [];
  });
}

function resolveGuestTokenHash(guestToken: string | null): string | null {
  if (!guestToken || !GUEST_TOKEN_FORMAT_RE.test(guestToken)) {
    return null;
  }
  return hashToken(guestToken);
}

function resolveDisplayedCorrectIndex(
  question: Pick<Question, 'type' | 'correctIndex'>,
  optionOrder: readonly number[] | null,
): number | null {
  if (question.type !== 'mcq' || question.correctIndex === null) return null;
  const order = optionOrder ?? [0, 1, 2, 3];
  const displayed = order.indexOf(question.correctIndex);
  return displayed >= 0 ? displayed : null;
}

function resolveDisplayAnswer(
  question: Pick<Question, 'type' | 'displayAnswer' | 'acceptedAnswers'>,
): I18nText | null {
  if (question.type !== 'open') return null;
  if (question.displayAnswer) return question.displayAnswer;
  const firstAccepted = question.acceptedAnswers?.[0];
  return firstAccepted ? { uz: firstAccepted } : null;
}

function evaluateAnswer(
  question: Pick<Question, 'type' | 'correctIndex' | 'acceptedAnswers'>,
  optionOrder: readonly number[] | null,
  answer: AttemptAnswer | null,
): boolean {
  if (!answer) return false;
  if (question.type === 'mcq') {
    if (!('selectedIndex' in answer)) return false;
    const order = optionOrder ?? [0, 1, 2, 3];
    const originalIndex = order[answer.selectedIndex];
    return originalIndex !== undefined && originalIndex === question.correctIndex;
  }
  if (!('text' in answer)) return false;
  return isOpenAnswerMatch(answer.text, question.acceptedAnswers ?? []);
}

function parseStoredAnswer(raw: unknown): AttemptAnswer | null {
  if (raw === null || raw === undefined) return null;
  const parsed = attemptAnswerSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

function validateAnswerForQuestion(
  questionType: Question['type'],
  answer: AttemptAnswer,
): AttemptAnswer {
  if (questionType === 'mcq') {
    if ('text' in answer) {
      throw new AppError('VALIDATION_ERROR', 'MCQ question requires selectedIndex');
    }
    const parsed = mcqAnswerSchema.safeParse(answer);
    if (!parsed.success) {
      throw new AppError('VALIDATION_ERROR', 'Invalid MCQ answer');
    }
    return parsed.data;
  }
  if ('selectedIndex' in answer) {
    throw new AppError('VALIDATION_ERROR', 'Open question requires text answer');
  }
  const parsed = openAnswerSchema.safeParse(answer);
  if (!parsed.success) {
    throw new AppError('VALIDATION_ERROR', 'Invalid open answer');
  }
  return parsed.data;
}

function isPastDeadline(attempt: Pick<Attempt, 'deadlineAt'>, now: Date): boolean {
  if (!attempt.deadlineAt) return false;
  const cutoffMs = attempt.deadlineAt.getTime() + ATTEMPT_DEADLINE_GRACE_SECONDS * 1000;
  return now.getTime() > cutoffMs;
}

function resolveSection(kind: AttemptKind, bank: Question['bank']): string | null {
  if (kind !== 'exam') return null;
  if (bank === 'cert_y2') return 'y2';
  if (bank === 'cert_open') return 'open';
  return 'y1';
}

function buildTopicBreakdown(rows: readonly AttemptItemJoinedRow[]): TopicBreakdownItem[] {
  const groups = new Map<
    string,
    {
      topicId: string | null;
      topicName: I18nText | null;
      sort: number;
      correctCount: number;
      totalCount: number;
    }
  >();

  for (const row of rows) {
    const key = row.question.topicId ?? '__none__';
    const existing = groups.get(key);
    const isCorrect = row.item.isCorrect === true;
    if (existing) {
      existing.totalCount += 1;
      if (isCorrect) existing.correctCount += 1;
    } else {
      groups.set(key, {
        topicId: row.question.topicId,
        topicName: row.topic?.name ?? null,
        sort: row.topic?.sort ?? Number.MAX_SAFE_INTEGER,
        correctCount: isCorrect ? 1 : 0,
        totalCount: 1,
      });
    }
  }

  return [...groups.values()]
    .sort((a, b) => a.sort - b.sort)
    .map((group) => ({
      topicId: group.topicId,
      topicName: group.topicName,
      correctCount: group.correctCount,
      totalCount: group.totalCount,
      percent: computePercent(group.correctCount, group.totalCount),
    }));
}

function toAttemptItemView(
  row: AttemptItemJoinedRow,
  attempt: Attempt,
  mode: AttemptMode,
): AttemptItemView {
  const { item, question, topic } = row;
  const order = item.optionOrder ?? [0, 1, 2, 3];
  const options =
    question.type === 'mcq' && question.options
      ? order
          .map((idx) => question.options?.[idx])
          .filter((value): value is I18nText => value !== undefined)
      : null;

  const base: AttemptItemView = {
    position: item.position,
    questionId: item.questionId,
    topicId: question.topicId,
    topicName: topic?.name ?? null,
    type: question.type,
    section: resolveSection(attempt.kind, question.bank),
    scenarioText: question.scenarioText,
    text: question.text,
    options,
    answer: parseStoredAnswer(item.answer),
    flagged: item.flagged,
    isSaved: row.isSaved,
    answeredAt: item.answeredAt ? item.answeredAt.toISOString() : null,
  };

  const shouldReveal =
    attempt.status === 'finished' || (mode === 'practice' && item.answeredAt !== null);

  if (!shouldReveal) {
    return base;
  }

  return {
    ...base,
    isCorrect: item.isCorrect === true,
    correctIndex: resolveDisplayedCorrectIndex(question, item.optionOrder),
    displayAnswer: resolveDisplayAnswer(question),
    explanation: question.explanation,
  };
}

function assertAttemptOwnership(attempt: Attempt, actor: AttemptActor): void {
  if (attempt.userId !== null) {
    if (!actor.user) {
      throw new AppError('UNAUTHORIZED', 'Authentication required');
    }
    if (actor.user.id !== attempt.userId) {
      throw new AppError('FORBIDDEN', 'Attempt belongs to another user');
    }
    return;
  }

  if (actor.user !== null) {
    throw new AppError('FORBIDDEN', 'Attempt belongs to a guest session');
  }
  const guestHash = resolveGuestTokenHash(actor.guestToken);
  if (!guestHash || guestHash !== attempt.guestTokenHash) {
    throw new AppError('FORBIDDEN', 'Invalid or missing guest session');
  }
}

async function assertNotActiveLiveDuelAttempt(
  executor: Executor,
  attempt: Pick<Attempt, 'id' | 'kind' | 'status'>,
): Promise<void> {
  if (attempt.kind === 'duel' && attempt.status === 'active') {
    if (await isActiveLiveDuelAttempt(executor, attempt.id)) {
      throw new AppError('FORBIDDEN', 'Live duel attempts cannot be modified outside the match');
    }
  }
}

async function runAfterCommitCallbacks(
  callbacks: readonly ((() => Promise<void>) | undefined)[],
): Promise<void> {
  for (const cb of callbacks) {
    if (cb) await cb();
  }
}

async function finalizeAttemptCoreInTx(
  tx: Tx,
  input: {
    attempt: Attempt;
    now: Date;
    rewardsHook: AttemptRewardsHook;
    policy?: AttemptPolicy | undefined;
  },
): Promise<{
  correctCount: number;
  afterCommit?: (() => Promise<void>) | undefined;
  certificateCode?: string | null | undefined;
}> {
  const { attempt, now, rewardsHook, policy } = input;
  const rows = await findAttemptItemsWithQuestions(tx, attempt.id);
  const setTruePositions: number[] = [];
  const setFalsePositions: number[] = [];
  const correctQuestionIds: string[] = [];
  const wrongQuestionIds: string[] = [];

  for (const row of rows) {
    const storedAnswer = parseStoredAnswer(row.item.answer);
    let isCorrect: boolean;
    if (row.item.answeredAt === null || storedAnswer === null) {
      isCorrect = false;
    } else if (row.item.isCorrect !== null) {
      isCorrect = row.item.isCorrect;
    } else {
      isCorrect = evaluateAnswer(row.question, row.item.optionOrder, storedAnswer);
    }

    if (isCorrect !== row.item.isCorrect) {
      if (isCorrect) {
        setTruePositions.push(row.item.position);
      } else {
        setFalsePositions.push(row.item.position);
      }
    }

    if (isCorrect) {
      correctQuestionIds.push(row.question.id);
    } else {
      wrongQuestionIds.push(row.question.id);
    }
  }

  await updateAttemptItemsCorrectness(tx, attempt.id, setTruePositions, true);
  await updateAttemptItemsCorrectness(tx, attempt.id, setFalsePositions, false);

  const questionCount = rows.length;
  const correctCount = correctQuestionIds.length;
  const percent = computePercent(correctCount, questionCount);
  const grade = computeGrade(percent);

  let coinsAwarded = 0;
  let xpAwarded = 0;
  let certificateCode: string | null | undefined;
  const afterCommitCallbacks: ((() => Promise<void>) | undefined)[] = [];
  let newCorrectCount = 0;

  if (attempt.userId !== null) {
    newCorrectCount = await claimFirstTimeSolvedQuestions(
      tx,
      attempt.userId,
      correctQuestionIds,
      now,
    );
    await upsertWrongQuestions(tx, attempt.userId, wrongQuestionIds, now);

    const rewards = await rewardsHook.awardAttemptRewards(tx, {
      attemptId: attempt.id,
      userId: attempt.userId,
      kind: attempt.kind,
      newCorrectCount,
      percent,
    });
    coinsAwarded = rewards.coinsAwarded;
    xpAwarded = rewards.xpAwarded;
    afterCommitCallbacks.push(rewards.afterCommit);
  }

  if (policy?.onFinish) {
    const effects = await policy.onFinish(tx, {
      attemptId: attempt.id,
      userId: attempt.userId,
      kind: attempt.kind,
      source: attempt.source,
      topicId: attempt.topicId,
      questionCount,
      correctCount,
      newCorrectCount,
      percent,
      grade,
      startedAt: attempt.startedAt,
      finishedAt: now,
    });
    if (effects?.certificateCode !== undefined) {
      certificateCode = effects.certificateCode;
    }
    if (effects?.afterCommit) {
      afterCommitCallbacks.push(effects.afterCommit);
    }
  }

  await markAttemptFinished(tx, attempt.id, {
    finishedAt: now,
    correctCount,
    percent,
    grade,
    coinsAwarded,
    xpAwarded,
  });

  const activeCallbacks = afterCommitCallbacks.filter(
    (cb): cb is () => Promise<void> => cb !== undefined,
  );
  return {
    correctCount,
    ...(activeCallbacks.length > 0
      ? { afterCommit: () => runAfterCommitCallbacks(activeCallbacks) }
      : {}),
    ...(certificateCode !== undefined ? { certificateCode } : {}),
  };
}

export async function finalizeDuelAttemptInTx(
  tx: Tx,
  input: {
    attemptId: string;
    now: Date;
    rewardsHook: AttemptRewardsHook;
  },
): Promise<{
  attempt: Attempt;
  correctCount: number;
  afterCommit?: (() => Promise<void>) | undefined;
}> {
  const attempt = await findAttemptByIdForUpdate(tx, input.attemptId);
  if (!attempt) {
    throw new AppError('NOT_FOUND', 'Attempt not found');
  }
  if (attempt.status === 'finished') {
    return { attempt, correctCount: attempt.correctCount };
  }
  if (attempt.status === 'expired') {
    throw new AppError('CONFLICT', 'Expired attempt cannot be finished');
  }
  const result = await finalizeAttemptCoreInTx(tx, {
    attempt,
    now: input.now,
    rewardsHook: input.rewardsHook,
  });
  return {
    attempt,
    correctCount: result.correctCount,
    ...(result.afterCommit !== undefined ? { afterCommit: result.afterCommit } : {}),
  };
}

export function createAttemptsService({
  db,
  policies,
  rewardsHook,
  now: getNow = () => new Date(),
}: AttemptsServiceDeps): AttemptsService {
  const policyMap = new Map<AttemptKind, AttemptPolicy>();
  for (const policy of policies) {
    policyMap.set(policy.kind, policy);
  }

  function getPolicy(kind: AttemptKind): AttemptPolicy {
    const policy = policyMap.get(kind);
    if (!policy) {
      throw new AppError('VALIDATION_ERROR', `Unsupported attempt kind: ${kind}`);
    }
    return policy;
  }

  function getMode(kind: AttemptKind): AttemptMode {
    return (
      policyMap.get(kind)?.mode ??
      (kind === 'exam' || kind === 'course_s3' || kind === 'duel' ? 'exam' : 'practice')
    );
  }

  function buildAttemptView(
    attempt: Attempt,
    rows: readonly AttemptItemJoinedRow[],
    serverNow: Date,
    certificateCode?: string | null,
    duel?: AttemptDuelMeta | null,
  ): AttemptView {
    const mode = getMode(attempt.kind);
    const items = rows.map((row) => toAttemptItemView(row, attempt, mode));
    const base: AttemptView = {
      id: attempt.id,
      kind: attempt.kind,
      mode,
      source: attempt.source,
      retryOf: attempt.retryOf,
      topicId: attempt.topicId,
      timerMinutes: attempt.timerMinutes,
      status: attempt.status,
      serverNow: serverNow.toISOString(),
      startedAt: attempt.startedAt.toISOString(),
      deadlineAt: attempt.deadlineAt ? attempt.deadlineAt.toISOString() : null,
      finishedAt: attempt.finishedAt ? attempt.finishedAt.toISOString() : null,
      questionCount: attempt.questionCount,
      correctCount: attempt.correctCount,
      percent: attempt.percent,
      grade: attempt.grade as AttemptGrade | null,
      coinsAwarded: attempt.coinsAwarded,
      xpAwarded: attempt.xpAwarded,
      items,
      ...(duel !== undefined ? { duel } : {}),
    };

    if (attempt.status === 'finished') {
      return {
        ...base,
        topicBreakdown: buildTopicBreakdown(rows),
        ...(certificateCode !== undefined ? { certificateCode } : {}),
      };
    }

    return base;
  }

  async function finalizeAttemptInTx(
    tx: Tx,
    attempt: Attempt,
    now: Date,
  ): Promise<{
    afterCommit?: (() => Promise<void>) | undefined;
    certificateCode?: string | null | undefined;
  }> {
    const result = await finalizeAttemptCoreInTx(tx, {
      attempt,
      now,
      rewardsHook,
      policy: policyMap.get(attempt.kind),
    });
    return {
      ...(result.afterCommit !== undefined ? { afterCommit: result.afterCommit } : {}),
      ...(result.certificateCode !== undefined ? { certificateCode: result.certificateCode } : {}),
    };
  }

  async function lazyFinalizeIfExpired(attempt: Attempt, now: Date): Promise<boolean> {
    if (attempt.status !== 'active' || !isPastDeadline(attempt, now)) {
      return false;
    }
    const afterCommit = await withTx(db, async (tx) => {
      const locked = await findAttemptByIdForUpdate(tx, attempt.id);
      if (locked?.status !== 'active' || !isPastDeadline(locked, now)) {
        return undefined;
      }
      const finalized = await finalizeAttemptInTx(tx, locked, now);
      return finalized.afterCommit;
    });
    await afterCommit?.();
    return true;
  }

  async function loadAttemptViewById(
    attemptId: string,
    now: Date,
    certificateCode?: string | null,
  ): Promise<AttemptView> {
    const attempt = await findAttemptById(db, attemptId);
    if (!attempt) {
      throw new AppError('NOT_FOUND', 'Attempt not found');
    }
    const items = await findAttemptItemsWithQuestions(db, attempt.id, attempt.userId);
    let resolvedCertificateCode = certificateCode;
    if (
      resolvedCertificateCode === undefined &&
      attempt.status === 'finished' &&
      attempt.kind === 'course_s3'
    ) {
      if (
        (attempt.percent ?? 0) >= COURSE_S3_PASS_PERCENT &&
        attempt.userId !== null &&
        attempt.topicId !== null
      ) {
        resolvedCertificateCode = await findCertificatePublicCodeByUserTopic(
          db,
          attempt.userId,
          attempt.topicId,
        );
      } else {
        resolvedCertificateCode = null;
      }
    }
    let duel: AttemptDuelMeta | null | undefined;
    if (attempt.kind === 'duel') {
      duel = await findDuelSlugByAttemptId(db, attempt.id);
    }
    return buildAttemptView(attempt, items, now, resolvedCertificateCode, duel);
  }

  return {
    async createAttempt(actor, input) {
      if (input.kind === 'duel') {
        throw new AppError('VALIDATION_ERROR', 'Duel attempts must be created through /api/duels');
      }
      const policy = getPolicy(input.kind);
      const now = getNow();

      let guestTokenToSet: string | null = null;
      let owner: AttemptOwnerRef;
      if (actor.user) {
        owner = { userId: actor.user.id };
      } else {
        const existingHash = resolveGuestTokenHash(actor.guestToken);
        if (existingHash) {
          owner = { guestTokenHash: existingHash };
        } else {
          const freshToken = generateOpaqueToken();
          guestTokenToSet = freshToken;
          owner = { guestTokenHash: hashToken(freshToken) };
        }
      }

      const lockKey =
        owner.userId !== undefined
          ? `attempt:owner:user:${owner.userId}`
          : `attempt:owner:guest:${owner.guestTokenHash}`;

      const createdId = await withTx(db, async (tx) => {
        await acquireOwnerAttemptLock(tx, lockKey);

        let effectiveInput: AttemptCreateInput = ignoresTopicAndSource(input.kind)
          ? { kind: input.kind, timerMinutes: input.timerMinutes, retryOf: input.retryOf }
          : input;
        let retryItems: SelectedAttemptItem[] | null = null;

        if (input.retryOf !== undefined) {
          const original = await findAttemptById(tx, input.retryOf);
          if (!original) {
            throw new AppError('NOT_FOUND', 'Original attempt not found');
          }
          assertAttemptOwnership(original, actor);
          if (original.kind === 'duel') {
            throw new AppError('VALIDATION_ERROR', 'Duel attempts cannot be retried');
          }
          if (original.kind !== input.kind) {
            throw new AppError('VALIDATION_ERROR', 'Retry kind does not match original attempt');
          }
          effectiveInput = ignoresTopicAndSource(input.kind)
            ? {
                kind: input.kind,
                timerMinutes: original.timerMinutes ?? input.timerMinutes,
                retryOf: original.id,
              }
            : {
                kind: input.kind,
                topicId: original.topicId ?? input.topicId,
                source: original.source ?? input.source,
                timerMinutes: original.timerMinutes ?? input.timerMinutes,
                retryOf: original.id,
              };
          const rows = await findActiveRetryQuestions(tx, original.id);
          if (rows.length === 0) {
            throw new AppError('VALIDATION_ERROR', 'No active questions remain for retry');
          }
          retryItems = rows.map((row) => ({
            questionId: row.questionId,
            optionOrder: row.type === 'mcq' ? shuffleOptionOrder() : null,
          }));
        }

        await policy.gate({ tx, user: actor.user, now, input: effectiveInput });

        const selectedItems =
          retryItems ?? (await policy.select({ tx, user: actor.user, now, input: effectiveInput }));

        if (selectedItems.length === 0) {
          throw new AppError('VALIDATION_ERROR', 'No questions available for attempt');
        }

        const durationSeconds = policy.durationSeconds(effectiveInput);
        const deadlineAt =
          durationSeconds !== null ? new Date(now.getTime() + durationSeconds * 1000) : null;
        const timerMinutes = durationSeconds === null ? 0 : Math.round(durationSeconds / 60);
        const ignoreTopicAndSource = ignoresTopicAndSource(effectiveInput.kind);

        const created = await persistNewAttemptInTx(tx, {
          owner,
          kind: effectiveInput.kind,
          source: effectiveInput.kind === 'notebook' ? (effectiveInput.source ?? null) : null,
          retryOf: effectiveInput.retryOf ?? null,
          timerMinutes,
          topicId: ignoreTopicAndSource ? null : (effectiveInput.topicId ?? null),
          startedAt: now,
          deadlineAt,
          selectedItems,
          userIdForSeen: actor.user?.id ?? null,
        });

        return created.id;
      });

      const attempt = await loadAttemptViewById(createdId, now);
      return { attempt, guestTokenToSet };
    },

    async getActiveAttempt(actor) {
      const now = getNow();
      let owner: AttemptOwnerRef | null = null;
      if (actor.user) {
        owner = { userId: actor.user.id };
      } else {
        const guestHash = resolveGuestTokenHash(actor.guestToken);
        if (guestHash) owner = { guestTokenHash: guestHash };
      }

      if (!owner) return null;

      const active = await findLatestActiveAttemptByOwner(db, owner);
      if (!active) return null;

      const expiredAndFinalized = await lazyFinalizeIfExpired(active, now);
      if (expiredAndFinalized) return null;

      return loadAttemptViewById(active.id, now);
    },

    async getAttempt(actor, attemptId) {
      const now = getNow();
      const attempt = await findAttemptById(db, attemptId);
      if (!attempt) {
        throw new AppError('NOT_FOUND', 'Attempt not found');
      }
      assertAttemptOwnership(attempt, actor);
      await assertNotActiveLiveDuelAttempt(db, attempt);

      await lazyFinalizeIfExpired(attempt, now);
      return loadAttemptViewById(attempt.id, now);
    },

    async submitAnswer(actor, attemptId, input) {
      const now = getNow();

      const outcome = await withTx(db, async (tx) => {
        const attempt = await findAttemptByIdForUpdate(tx, attemptId);
        if (!attempt) {
          throw new AppError('NOT_FOUND', 'Attempt not found');
        }
        assertAttemptOwnership(attempt, actor);
        await assertNotActiveLiveDuelAttempt(tx, attempt);

        if (attempt.status !== 'active') {
          return { outcome: 'not_active' as const };
        }

        if (isPastDeadline(attempt, now)) {
          const finalized = await finalizeAttemptInTx(tx, attempt, now);
          return { outcome: 'expired_finalized' as const, afterCommit: finalized.afterCommit };
        }

        const mode = getMode(attempt.kind);
        const itemRow = await findAttemptItemWithQuestion(tx, attempt.id, input.position);
        if (!itemRow) {
          throw new AppError('NOT_FOUND', 'Attempt question not found');
        }

        if (mode === 'practice') {
          if (itemRow.item.answeredAt !== null) {
            return { outcome: 'already_answered' as const };
          }
          if (input.answer === null) {
            throw new AppError('VALIDATION_ERROR', 'Practice answer cannot be null');
          }
          const validatedAnswer = validateAnswerForQuestion(itemRow.question.type, input.answer);
          const isCorrect = evaluateAnswer(
            itemRow.question,
            itemRow.item.optionOrder,
            validatedAnswer,
          );
          const saved = await savePracticeAnswerIfUnanswered(
            tx,
            attempt.id,
            input.position,
            validatedAnswer,
            isCorrect,
            now,
          );
          if (!saved) {
            return { outcome: 'already_answered' as const };
          }
          return {
            outcome: 'practice_answered' as const,
            response: {
              position: input.position,
              answeredAt: now.toISOString(),
              isCorrect,
              correctIndex: resolveDisplayedCorrectIndex(
                itemRow.question,
                itemRow.item.optionOrder,
              ),
              displayAnswer: resolveDisplayAnswer(itemRow.question),
              explanation: itemRow.question.explanation,
            },
          };
        }

        const validatedExamAnswer =
          input.answer === null
            ? null
            : validateAnswerForQuestion(itemRow.question.type, input.answer);
        await saveExamAnswer(tx, attempt.id, input.position, validatedExamAnswer, now);

        return {
          outcome: 'exam_saved' as const,
          response: {
            saved: true as const,
            position: input.position,
            answeredAt: validatedExamAnswer === null ? null : now.toISOString(),
          },
        };
      });

      if (outcome.outcome === 'not_active') {
        throw new AppError('CONFLICT', 'Attempt is no longer active');
      }
      if (outcome.outcome === 'expired_finalized') {
        await outcome.afterCommit?.();
        throw new AppError('CONFLICT', 'Attempt deadline has passed');
      }
      if (outcome.outcome === 'already_answered') {
        throw new AppError('CONFLICT', 'Question has already been answered');
      }

      return outcome.response;
    },

    async toggleFlag(actor, attemptId, position) {
      const now = getNow();
      const outcome = await withTx(db, async (tx) => {
        const attempt = await findAttemptByIdForUpdate(tx, attemptId);
        if (!attempt) {
          throw new AppError('NOT_FOUND', 'Attempt not found');
        }
        assertAttemptOwnership(attempt, actor);
        await assertNotActiveLiveDuelAttempt(tx, attempt);

        if (attempt.status !== 'active') {
          return { outcome: 'not_active' as const };
        }

        if (isPastDeadline(attempt, now)) {
          const finalized = await finalizeAttemptInTx(tx, attempt, now);
          return { outcome: 'expired_finalized' as const, afterCommit: finalized.afterCommit };
        }

        const toggled = await toggleAttemptItemFlag(tx, attempt.id, position);
        if (!toggled) {
          throw new AppError('NOT_FOUND', 'Attempt question not found');
        }

        return { outcome: 'toggled' as const, response: toggled };
      });

      if (outcome.outcome === 'not_active') {
        throw new AppError('CONFLICT', 'Attempt is no longer active');
      }
      if (outcome.outcome === 'expired_finalized') {
        await outcome.afterCommit?.();
        throw new AppError('CONFLICT', 'Attempt deadline has passed');
      }

      return outcome.response;
    },

    async finishAttempt(actor, attemptId) {
      const now = getNow();
      const outcome = await withTx(db, async (tx) => {
        const attempt = await findAttemptByIdForUpdate(tx, attemptId);
        if (!attempt) {
          throw new AppError('NOT_FOUND', 'Attempt not found');
        }
        assertAttemptOwnership(attempt, actor);
        await assertNotActiveLiveDuelAttempt(tx, attempt);

        if (attempt.status === 'finished') {
          return { afterCommit: undefined, certificateCode: undefined };
        }
        if (attempt.status === 'expired') {
          throw new AppError('CONFLICT', 'Expired attempt cannot be finished');
        }

        return finalizeAttemptInTx(tx, attempt, now);
      });

      await outcome.afterCommit?.();
      return loadAttemptViewById(attemptId, now, outcome.certificateCode);
    },
  };
}
