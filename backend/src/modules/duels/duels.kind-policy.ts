import type { AttemptPolicy, SelectedAttemptItem } from '../../core/attempts/policy.js';
import { AppError } from '../../core/http/app-error.js';
import { computeDuelDurationMs, resolveDuelOutcome } from './duels.outcome.js';
import {
  findDuelByIdForUpdate,
  findDuelParticipantByAttemptId,
  findDuelParticipantsForUpdate,
  findLatestPendingDuelSeatForUser,
  markDuelFinished,
  setDuelParticipantResult,
  updateDuelParticipantScore,
} from './duels.repository.js';
import type { LiveQuestionContentRow } from './duels.repository.js';
import { duelOptionOrdersSchema } from './duels.schema.js';
import type { LiveQuestionSnapshot } from './live/live.engine.js';

export function toSelectedDuelItems(
  questionIds: readonly string[],
  rawOptionOrders: unknown,
): SelectedAttemptItem[] {
  const parsed = duelOptionOrdersSchema.safeParse(rawOptionOrders);
  if (!parsed.success || parsed.data.length !== questionIds.length) {
    throw new AppError('INTERNAL', 'Invalid duel option orders');
  }
  const orders = parsed.data;
  return questionIds.map((questionId, index) => ({
    questionId,
    optionOrder: orders[index] ?? null,
  }));
}

export function toLiveQuestionSnapshots(
  rows: readonly LiveQuestionContentRow[],
  questionIds: readonly string[],
  rawOptionOrders: unknown,
): LiveQuestionSnapshot[] {
  const parsed = duelOptionOrdersSchema.safeParse(rawOptionOrders);
  if (!parsed.success || parsed.data.length !== questionIds.length) {
    throw new AppError('INTERNAL', 'Invalid duel option orders');
  }
  const byId = new Map(rows.map((row) => [row.id, row]));
  return questionIds.map((questionId, index) => {
    const row = byId.get(questionId);
    const order = parsed.data[index];
    if (!row?.options || row.correctIndex === null || !order) {
      throw new AppError('INTERNAL', 'Invalid live duel question snapshot');
    }
    const [i0, i1, i2, i3] = order;
    const o0 = i0 !== undefined ? row.options[i0] : undefined;
    const o1 = i1 !== undefined ? row.options[i1] : undefined;
    const o2 = i2 !== undefined ? row.options[i2] : undefined;
    const o3 = i3 !== undefined ? row.options[i3] : undefined;
    if (!o0 || !o1 || !o2 || !o3) {
      throw new AppError('INTERNAL', 'Invalid live duel question options');
    }
    const displayedCorrectIndex = order.indexOf(row.correctIndex);
    if (displayedCorrectIndex < 0) {
      throw new AppError('INTERNAL', 'Invalid live duel question correctIndex');
    }
    return {
      questionId: row.id,
      topicName: row.topicName,
      scenarioText: row.scenarioText,
      text: row.text,
      options: [o0, o1, o2, o3],
      correctIndex: displayedCorrectIndex,
    };
  });
}

export function createDuelPolicy(): AttemptPolicy {
  return {
    kind: 'duel',
    mode: 'exam',
    async gate(ctx) {
      if (!ctx.user) {
        throw new AppError('UNAUTHORIZED', 'Authentication required for duels');
      }
      const pending = await findLatestPendingDuelSeatForUser(ctx.tx, ctx.user.id);
      if (!pending) {
        throw new AppError('FORBIDDEN', 'Only seated duel participants may start a duel attempt');
      }
    },
    durationSeconds() {
      return null;
    },
    async select(ctx) {
      if (!ctx.user) {
        throw new AppError('UNAUTHORIZED', 'Authentication required for duels');
      }
      const pending = await findLatestPendingDuelSeatForUser(ctx.tx, ctx.user.id);
      if (!pending) {
        throw new AppError('FORBIDDEN', 'Only seated duel participants may start a duel attempt');
      }
      return toSelectedDuelItems(pending.duel.questionIds, pending.duel.optionOrders);
    },
    async onFinish(tx, ctx) {
      if (!ctx.userId) return undefined;
      const currentSeat = await findDuelParticipantByAttemptId(tx, ctx.attemptId);
      if (!currentSeat) return undefined;

      const duel = await findDuelByIdForUpdate(tx, currentSeat.duelId);
      if (!duel || duel.mode === 'live') return undefined;

      const durationMs = computeDuelDurationMs(ctx.startedAt, ctx.finishedAt);

      await updateDuelParticipantScore(tx, {
        duelId: duel.id,
        seat: currentSeat.seat,
        attemptId: ctx.attemptId,
        correctCount: ctx.correctCount,
        durationMs,
      });

      const participants = await findDuelParticipantsForUpdate(tx, duel.id);
      const seat1 = participants.find((p) => p.seat === 1);
      const seat2 = participants.find((p) => p.seat === 2);

      if (
        seat1 &&
        seat2 &&
        seat1.correctCount !== null &&
        seat1.durationMs !== null &&
        seat2.correctCount !== null &&
        seat2.durationMs !== null
      ) {
        const outcome = resolveDuelOutcome(
          { userId: seat1.userId, correctCount: seat1.correctCount, durationMs: seat1.durationMs },
          { userId: seat2.userId, correctCount: seat2.correctCount, durationMs: seat2.durationMs },
        );
        await setDuelParticipantResult(tx, duel.id, 1, outcome.seat1Result);
        await setDuelParticipantResult(tx, duel.id, 2, outcome.seat2Result);
        await markDuelFinished(tx, {
          duelId: duel.id,
          winnerId: outcome.winnerId,
          finishedAt: ctx.finishedAt,
        });
      }

      return undefined;
    },
  };
}
