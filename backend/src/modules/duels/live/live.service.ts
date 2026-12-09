import type { AttemptRewardsHook } from '../../../core/attempts/policy.js';
import type { Duel, DuelParticipant } from '../../../core/db/schema/activity.js';
import { withTx } from '../../../core/db/tx.js';
import type { RootDatabase } from '../../../core/db/tx.js';
import { AppError } from '../../../core/http/app-error.js';
import type { Logger } from '../../../core/logger/logger.js';
import {
  createDuelAttemptInTx,
  finalizeDuelAttemptInTx,
  findDuelAnswersAtPosition,
  recordDuelAttemptAnswer,
} from '../../practice/attempts.service.js';
import { toLiveQuestionSnapshots, toSelectedDuelItems } from '../duels.kind-policy.js';
import { computeDuelDurationMs } from '../duels.outcome.js';
import type { DuelSeatResult } from '../duels.outcome.js';
import {
  expireAllPastWaitingLiveDuels,
  expireWaitingDuelIfPast,
  findDuelById,
  findDuelByIdForUpdate,
  findDuelBySlug,
  findDuelParticipantsForUpdate,
  findDuelParticipantsWithNames,
  findInProgressLiveDuels,
  findLiveQuestionsByIds,
  findWaitingLiveDuels,
  markDuelInProgress,
  setDuelParticipantAttemptId,
  setDuelParticipantSettlement,
  setDuelTerminalStatus,
} from '../duels.repository.js';
import type { DuelParticipantWithNameRow } from '../duels.repository.js';
import { formatDuelDisplayName } from '../duels.schema.js';
import { createInitialLiveState, reduceLiveEvent } from './live.engine.js';
import type { LiveDuelState } from './live.engine.js';
import type { DuelFinishedEvent, DuelFinishedSeat, LiveSeatNumber } from './live.events.js';
import type { LiveStateStore } from './live.state.js';

export type LiveDuelServiceDeps = {
  db: RootDatabase;
  liveStateStore: LiveStateStore;
  rewardsHook: AttemptRewardsHook;
  logger: Logger;
  now?: (() => Date) | undefined;
};

export type FinalizeLiveDuelSeatInput = {
  seat: LiveSeatNumber;
  userId: string;
  attemptId: string | null;
  correctCount: number;
  durationMs: number;
  result: DuelSeatResult | null;
};

export type FinalizeLiveDuelInput = {
  duelId: string;
  status: 'finished' | 'abandoned';
  winnerSeat: LiveSeatNumber | null;
  finishedAt: Date;
  seats: readonly FinalizeLiveDuelSeatInput[];
};

export type BootRecoveryResult = {
  abandonedCount: number;
  expiredCount: number;
  survivingWaiting: Duel[];
};

export type LiveDuelService = {
  createAttemptsForLiveDuel: (input: {
    duelId: string;
    now?: Date;
  }) => Promise<{ seat1AttemptId: string; seat2AttemptId: string }>;
  recordLiveAnswer: (input: {
    attemptId: string;
    position: number;
    choice: number;
    isCorrect: boolean;
    answeredAt: Date;
  }) => Promise<{ choice: number; answeredAt: Date } | null>;
  loadStoredLiveAnswers: (input: {
    attemptIds: readonly string[];
    position: number;
  }) => Promise<{ attemptId: string; choice: number; answeredAt: Date }[]>;
  finalizeLiveDuel: (
    input: FinalizeLiveDuelInput,
  ) => Promise<{ finalized: boolean; userIds: string[] }>;
  expireWaitingLiveDuel: (input: {
    duelId: string;
    now?: Date;
  }) => Promise<{ expired: boolean; userIds: string[] }>;
  abandonWaitingLiveDuel: (input: {
    duelId: string;
    finishedAt?: Date;
  }) => Promise<{ abandoned: boolean; userIds: string[] }>;
  loadDuelJoinContext: (slug: string) => Promise<{
    duel: Duel;
    participants: DuelParticipantWithNameRow[];
  } | null>;
  loadOrRebuildWaitingLiveState: (duelId: string) => Promise<LiveDuelState | null>;
  buildTerminalFinishedEvent: (duelId: string, userId: string) => Promise<DuelFinishedEvent | null>;
  recoverInProgressLiveDuelsOnBoot: (now?: Date) => Promise<BootRecoveryResult>;
};

export function createLiveDuelService({
  db,
  liveStateStore,
  rewardsHook,
  logger,
  now: getNow = () => new Date(),
}: LiveDuelServiceDeps): LiveDuelService {
  async function cleanupLiveKeys(duelId: string, userIds: readonly string[]): Promise<void> {
    if (!liveStateStore.isAvailable()) return;
    await liveStateStore.delete(duelId);
    for (const userId of userIds) {
      await liveStateStore.releaseUserActiveDuel(userId, duelId);
    }
  }

  async function runAfterCommits(callbacks: readonly (() => Promise<void>)[]): Promise<void> {
    for (const callback of callbacks) {
      try {
        await callback();
      } catch (error) {
        logger.warn({ err: error }, 'live duel afterCommit callback failed');
      }
    }
  }

  return {
    async createAttemptsForLiveDuel({ duelId, now = getNow() }) {
      return withTx(db, async (tx) => {
        const duel = await findDuelByIdForUpdate(tx, duelId);
        if (duel?.mode !== 'live') {
          throw new AppError('NOT_FOUND', 'Live duel not found');
        }

        const participants = await findDuelParticipantsForUpdate(tx, duel.id);
        const seat1 = participants.find((p) => p.seat === 1);
        const seat2 = participants.find((p) => p.seat === 2);
        if (!seat1 || !seat2) {
          throw new AppError('CONFLICT', 'Both players must be seated to start');
        }

        if (duel.status === 'in_progress' && seat1.attemptId !== null && seat2.attemptId !== null) {
          return {
            seat1AttemptId: seat1.attemptId,
            seat2AttemptId: seat2.attemptId,
          };
        }

        if (duel.status !== 'waiting') {
          throw new AppError('CONFLICT', 'Live duel is not in waiting status');
        }

        const items = toSelectedDuelItems(duel.questionIds, duel.optionOrders);
        let seat1AttemptId = seat1.attemptId;
        if (seat1AttemptId === null) {
          const attempt1 = await createDuelAttemptInTx(tx, {
            userId: seat1.userId,
            items,
            now,
          });
          seat1AttemptId = attempt1.id;
          await setDuelParticipantAttemptId(tx, duel.id, 1, seat1AttemptId);
        }

        let seat2AttemptId = seat2.attemptId;
        if (seat2AttemptId === null) {
          const attempt2 = await createDuelAttemptInTx(tx, {
            userId: seat2.userId,
            items,
            now,
          });
          seat2AttemptId = attempt2.id;
          await setDuelParticipantAttemptId(tx, duel.id, 2, seat2AttemptId);
        }

        await markDuelInProgress(tx, duel.id);

        return { seat1AttemptId, seat2AttemptId };
      });
    },

    recordLiveAnswer({ attemptId, position, choice, isCorrect, answeredAt }) {
      return recordDuelAttemptAnswer(db, {
        attemptId,
        position,
        choice,
        isCorrect,
        answeredAt,
      });
    },

    loadStoredLiveAnswers({ attemptIds, position }) {
      return findDuelAnswersAtPosition(db, attemptIds, position);
    },

    async finalizeLiveDuel(input) {
      const outcome = await withTx(db, async (tx) => {
        const duel = await findDuelByIdForUpdate(tx, input.duelId);
        if (!duel) {
          return { finalized: false as const, afterCommitCallbacks: [], userIds: [] as string[] };
        }

        const participants = await findDuelParticipantsForUpdate(tx, duel.id);
        const userIds = participants.map((p) => p.userId);
        if (
          duel.status === 'finished' ||
          duel.status === 'abandoned' ||
          duel.status === 'expired'
        ) {
          return { finalized: false as const, afterCommitCallbacks: [], userIds };
        }

        const afterCommitCallbacks: (() => Promise<void>)[] = [];
        for (const participant of participants) {
          const seatInput = input.seats.find((s) => s.seat === participant.seat);
          const attemptId = seatInput?.attemptId ?? participant.attemptId;

          if (attemptId !== null) {
            const finalizedAttempt = await finalizeDuelAttemptInTx(tx, {
              attemptId,
              now: input.finishedAt,
              rewardsHook,
            });
            if (finalizedAttempt.afterCommit) {
              afterCommitCallbacks.push(finalizedAttempt.afterCommit);
            }
            await setDuelParticipantSettlement(tx, {
              duelId: duel.id,
              seat: participant.seat,
              correctCount: finalizedAttempt.correctCount,
              durationMs: seatInput?.durationMs ?? 0,
              result: seatInput?.result ?? null,
            });
          } else if (input.status === 'finished') {
            await setDuelParticipantSettlement(tx, {
              duelId: duel.id,
              seat: participant.seat,
              correctCount: 0,
              durationMs: seatInput?.durationMs ?? 0,
              result: seatInput?.result ?? null,
            });
          } else {
            await setDuelParticipantSettlement(tx, {
              duelId: duel.id,
              seat: participant.seat,
              correctCount: null,
              durationMs: null,
              result: null,
            });
          }
        }

        const winnerId =
          input.status === 'finished' && input.winnerSeat !== null
            ? (participants.find((p) => p.seat === input.winnerSeat)?.userId ?? null)
            : null;

        await setDuelTerminalStatus(tx, {
          duelId: duel.id,
          status: input.status,
          winnerId,
          finishedAt: input.finishedAt,
        });

        return { finalized: true as const, afterCommitCallbacks, userIds };
      });

      if (outcome.finalized) {
        await runAfterCommits(outcome.afterCommitCallbacks);
        await cleanupLiveKeys(input.duelId, outcome.userIds);
      }

      return { finalized: outcome.finalized, userIds: outcome.userIds };
    },

    async expireWaitingLiveDuel({ duelId, now = getNow() }) {
      const expired = await expireWaitingDuelIfPast(db, duelId, now);
      const participants = await findDuelParticipantsWithNames(db, duelId);
      const userIds = participants.map((p) => p.participant.userId);
      if (expired) {
        await cleanupLiveKeys(duelId, userIds);
      }
      return { expired, userIds };
    },

    async abandonWaitingLiveDuel({ duelId, finishedAt = getNow() }) {
      const result = await withTx(db, async (tx) => {
        const duel = await findDuelByIdForUpdate(tx, duelId);
        const participants = await findDuelParticipantsForUpdate(tx, duelId);
        const userIds = participants.map((p) => p.userId);
        if (duel?.status !== 'waiting') {
          return { abandoned: false, userIds };
        }
        await setDuelTerminalStatus(tx, {
          duelId: duel.id,
          status: 'abandoned',
          winnerId: null,
          finishedAt,
        });
        return { abandoned: true, userIds };
      });

      if (result.abandoned) {
        await cleanupLiveKeys(duelId, result.userIds);
      }
      return result;
    },

    async loadDuelJoinContext(slug) {
      const duel = await findDuelBySlug(db, slug);
      if (!duel) return null;
      const participants = await findDuelParticipantsWithNames(db, duel.id);
      return { duel, participants };
    },

    async loadOrRebuildWaitingLiveState(duelId) {
      const existing = await liveStateStore.get(duelId);
      if (existing) return existing;

      const duel = await findDuelById(db, duelId);
      if (duel?.mode !== 'live' || duel.status !== 'waiting') {
        return null;
      }

      const participants = await findDuelParticipantsWithNames(db, duel.id);
      const seat1 = participants.find((p) => p.participant.seat === 1);
      if (!seat1) return null;

      const questionRows = await findLiveQuestionsByIds(db, duel.questionIds);
      const snapshots = toLiveQuestionSnapshots(questionRows, duel.questionIds, duel.optionOrders);

      let state = createInitialLiveState({
        duelId: duel.id,
        slug: duel.slug,
        creatorId: seat1.participant.userId,
        creatorName: seat1.userName,
        questions: snapshots,
        createdAtMs: duel.createdAt.getTime(),
        expiresAtMs: duel.expiresAt.getTime(),
      });

      const seat2 = participants.find((p) => p.participant.seat === 2);
      if (seat2) {
        const joined = reduceLiveEvent(state, {
          type: 'seat_joined',
          userId: seat2.participant.userId,
          name: seat2.userName,
          nowMs: getNow().getTime(),
        });
        if (!joined.error) {
          state = joined.state;
        }
      }

      await liveStateStore.set(state);
      return state;
    },

    async buildTerminalFinishedEvent(duelId, userId) {
      const duel = await findDuelById(db, duelId);
      if (!duel || (duel.status !== 'finished' && duel.status !== 'abandoned')) {
        return null;
      }
      const participants = await findDuelParticipantsWithNames(db, duel.id);
      const myRow = participants.find((p) => p.participant.userId === userId);
      if (!myRow) return null;

      const winnerRow =
        duel.winnerId !== null
          ? participants.find((p) => p.participant.userId === duel.winnerId)
          : undefined;
      const winnerSeat: LiveSeatNumber | null = winnerRow
        ? winnerRow.participant.seat === 1
          ? 1
          : 2
        : null;
      const forfeitRow =
        duel.status === 'finished' && winnerSeat !== null
          ? participants.find(
              (p) => p.participant.seat !== winnerSeat && p.participant.result === 'lose',
            )
          : undefined;

      const isForfeit =
        duel.status === 'finished' &&
        winnerRow !== undefined &&
        forfeitRow !== undefined &&
        ((forfeitRow.participant.correctCount ?? 0) > (winnerRow.participant.correctCount ?? 0) ||
          ((forfeitRow.participant.correctCount ?? 0) ===
            (winnerRow.participant.correctCount ?? 0) &&
            (forfeitRow.participant.durationMs ?? 0) <= (winnerRow.participant.durationMs ?? 0)));

      const seats: DuelFinishedSeat[] = participants.map((row) => ({
        seat: row.participant.seat === 1 ? 1 : 2,
        name: formatDuelDisplayName(row.userName),
        correctCount: row.participant.correctCount ?? 0,
        durationMs: row.participant.durationMs ?? 0,
        result: row.participant.result,
      }));

      return {
        slug: duel.slug,
        status: duel.status,
        reason: duel.status === 'abandoned' ? 'abandoned' : isForfeit ? 'forfeit' : 'completed',
        winnerSeat,
        forfeitSeat: isForfeit ? (forfeitRow.participant.seat === 1 ? 1 : 2) : null,
        finishedAt: (duel.finishedAt ?? duel.createdAt).toISOString(),
        myAttemptId: myRow.participant.attemptId,
        seats,
      };
    },

    async recoverInProgressLiveDuelsOnBoot(now = getNow()) {
      const inProgressDuels = await findInProgressLiveDuels(db);
      let abandonedCount = 0;

      for (const duel of inProgressDuels) {
        const recovered = await withTx(db, async (tx) => {
          const locked = await findDuelByIdForUpdate(tx, duel.id);
          if (locked?.status !== 'in_progress') {
            return { recovered: false as const, afterCommitCallbacks: [], userIds: [] as string[] };
          }

          const participants: DuelParticipant[] = await findDuelParticipantsForUpdate(
            tx,
            locked.id,
          );
          const afterCommitCallbacks: (() => Promise<void>)[] = [];
          const userIds = participants.map((p) => p.userId);

          for (const participant of participants) {
            if (participant.attemptId !== null) {
              const finalized = await finalizeDuelAttemptInTx(tx, {
                attemptId: participant.attemptId,
                now,
                rewardsHook,
              });
              if (finalized.afterCommit) {
                afterCommitCallbacks.push(finalized.afterCommit);
              }
              await setDuelParticipantSettlement(tx, {
                duelId: locked.id,
                seat: participant.seat,
                correctCount: finalized.correctCount,
                durationMs: computeDuelDurationMs(finalized.attempt.startedAt, now),
                result: null,
              });
              continue;
            }
            await setDuelParticipantSettlement(tx, {
              duelId: locked.id,
              seat: participant.seat,
              correctCount: null,
              durationMs: null,
              result: null,
            });
          }

          await setDuelTerminalStatus(tx, {
            duelId: locked.id,
            status: 'abandoned',
            winnerId: null,
            finishedAt: now,
          });

          return { recovered: true as const, afterCommitCallbacks, userIds };
        });

        if (recovered.recovered) {
          abandonedCount += 1;
          await runAfterCommits(recovered.afterCommitCallbacks);
          await cleanupLiveKeys(duel.id, recovered.userIds);
        }
      }

      const expiredWaitingIds = await expireAllPastWaitingLiveDuels(db, now);
      for (const duelId of expiredWaitingIds) {
        const participants = await findDuelParticipantsWithNames(db, duelId);
        await cleanupLiveKeys(
          duelId,
          participants.map((p) => p.participant.userId),
        );
      }

      const survivingWaiting = await findWaitingLiveDuels(db);

      if (abandonedCount > 0 || expiredWaitingIds.length > 0) {
        logger.info(
          { abandonedCount, expiredCount: expiredWaitingIds.length },
          'recovered live duels on boot',
        );
      }

      return {
        abandonedCount,
        expiredCount: expiredWaitingIds.length,
        survivingWaiting,
      };
    },
  };
}
