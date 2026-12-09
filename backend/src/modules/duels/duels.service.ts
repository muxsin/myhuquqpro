import { randomInt, randomUUID } from 'node:crypto';
import {
  DUEL_LINK_SECONDS_PER_QUESTION,
  DUEL_LINK_TTL_MS,
  DUEL_LIVE_SECONDS_PER_QUESTION,
  DUEL_LIVE_WAITING_TTL_MS,
  DUEL_SLUG_ALPHABET,
  DUEL_SLUG_LENGTH,
} from '../../core/config/duels.js';
import { PG_ERROR, isPgError } from '../../core/db/errors.js';
import type { Duel } from '../../core/db/schema/activity.js';
import { withTx } from '../../core/db/tx.js';
import type { Executor, RootDatabase, Tx } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import type { Logger } from '../../core/logger/logger.js';
import { createDuelAttemptInTx } from '../practice/attempts.service.js';
import { toLiveQuestionSnapshots, toSelectedDuelItems } from './duels.kind-policy.js';
import { pickDuelQuestions } from './duels.picker.js';
import {
  acquireLiveUserLock,
  countUserDuels,
  expireWaitingDuelIfPast,
  expireWaitingDuelsByIds,
  findDuelById,
  findDuelBySlug,
  findDuelBySlugForUpdate,
  findDuelParticipantsForUpdate,
  findDuelParticipantsWithNames,
  findLiveQuestionsByIds,
  findParticipantsWithNamesForDuels,
  findUserActiveLiveDuels,
  findUserDuelsPage,
  findUserNameById,
  insertDuelInSavepoint,
  insertDuelParticipant,
  markDuelInProgress,
} from './duels.repository.js';
import type { DuelParticipantWithNameRow } from './duels.repository.js';
import { formatDuelDisplayName } from './duels.schema.js';
import type {
  CreateDuelBody,
  CreateDuelResponse,
  DuelMode,
  DuelSeatView,
  DuelStatus,
  DuelViewResponse,
  JoinDuelResponse,
  MyDuelItem,
  MyDuelsQuery,
  MyDuelsResponse,
} from './duels.schema.js';
import { createInitialLiveState, reduceLiveEvent } from './live/live.engine.js';
import type { LiveDuelState, LiveQuestionSnapshot } from './live/live.engine.js';
import type { LiveStateStore } from './live/live.state.js';

export { formatDuelDisplayName } from './duels.schema.js';

const MAX_SLUG_RETRIES = 5;
const DUEL_SLUG_UNIQUE_CONSTRAINT = 'duels_slug_unique';

export type DuelsServiceDeps = {
  db: RootDatabase;
  logger?: Logger | undefined;
  now?: (() => Date) | undefined;
  liveStateStore?: LiveStateStore | undefined;
  onLiveDuelCreated?: ((state: LiveDuelState) => void | Promise<void>) | undefined;
  onLiveSeatJoined?: ((state: LiveDuelState) => void | Promise<void>) | undefined;
  onLiveDuelExpired?:
    ((duelId: string, userIds: readonly string[]) => void | Promise<void>) | undefined;
};

export type DuelsService = {
  createDuel: (userId: string, input: CreateDuelBody) => Promise<CreateDuelResponse>;
  getDuel: (userId: string, slug: string) => Promise<DuelViewResponse>;
  joinDuel: (userId: string, slug: string) => Promise<JoinDuelResponse>;
  listMyDuels: (userId: string, query: MyDuelsQuery) => Promise<MyDuelsResponse>;
};

export function generateDuelSlug(): string {
  let slug = '';
  for (let i = 0; i < DUEL_SLUG_LENGTH; i += 1) {
    const index = randomInt(DUEL_SLUG_ALPHABET.length);
    slug += DUEL_SLUG_ALPHABET[index] ?? '2';
  }
  return slug;
}

function toSeatNumber(seat: number): 1 | 2 {
  return seat === 1 ? 1 : 2;
}

function isSeatFinished(
  correctCount: number | null,
  durationMs: number | null,
): correctCount is number {
  return correctCount !== null && durationMs !== null;
}

function toDuelSeatView(row: DuelParticipantWithNameRow): DuelSeatView {
  const p = row.participant;
  const finished = isSeatFinished(p.correctCount, p.durationMs);
  return {
    seat: toSeatNumber(p.seat),
    name: formatDuelDisplayName(row.userName),
    finished,
    correctCount: finished ? p.correctCount : null,
    durationMs: finished ? p.durationMs : null,
    result: finished ? p.result : null,
  };
}

async function insertUniqueDuel(
  tx: Tx,
  values: {
    id?: string;
    mode: DuelMode;
    creatorId: string;
    questionIds: string[];
    optionOrders: number[][];
    secondsPerQuestion: number;
    expiresAt: Date;
  },
): Promise<Duel> {
  for (let attempt = 0; ; attempt += 1) {
    const slug = generateDuelSlug();
    try {
      return await insertDuelInSavepoint(tx, {
        ...(values.id !== undefined ? { id: values.id } : {}),
        slug,
        mode: values.mode,
        status: 'waiting',
        creatorId: values.creatorId,
        questionIds: values.questionIds,
        optionOrders: values.optionOrders,
        secondsPerQuestion: values.secondsPerQuestion,
        expiresAt: values.expiresAt,
      });
    } catch (error) {
      if (
        isPgError(error, PG_ERROR.uniqueViolation, DUEL_SLUG_UNIQUE_CONSTRAINT) &&
        attempt < MAX_SLUG_RETRIES
      ) {
        continue;
      }
      throw error;
    }
  }
}

async function claimLiveUserSlot(
  liveStateStore: LiveStateStore,
  executor: Executor,
  userId: string,
  duelId: string,
  now: Date,
): Promise<void> {
  if (await liveStateStore.claimUserActiveDuel(userId, duelId)) {
    return;
  }

  const existingDuelId = await liveStateStore.getUserActiveDuel(userId);
  if (existingDuelId === duelId) {
    return;
  }

  if (existingDuelId !== null) {
    const existingDuel = await findDuelById(executor, existingDuelId);
    const isStaleWaiting =
      existingDuel?.status === 'waiting' && existingDuel.expiresAt.getTime() <= now.getTime();
    const isTerminal =
      !existingDuel ||
      existingDuel.status === 'finished' ||
      existingDuel.status === 'expired' ||
      existingDuel.status === 'abandoned' ||
      isStaleWaiting;

    if (isTerminal) {
      if (isStaleWaiting) {
        await expireWaitingDuelIfPast(executor, existingDuel.id, now);
      }
      await liveStateStore.releaseUserActiveDuel(userId, existingDuelId);
      await liveStateStore.delete(existingDuelId);
      if (await liveStateStore.claimUserActiveDuel(userId, duelId)) {
        return;
      }
    }
  }

  throw new AppError('DUEL_ALREADY_ACTIVE', 'User is already in an active live duel');
}

async function ensureNoActiveLiveDuelInDb(
  tx: Tx,
  userId: string,
  excludeDuelId: string,
  now: Date,
): Promise<void> {
  await acquireLiveUserLock(tx, userId);
  const activeDuels = await findUserActiveLiveDuels(tx, userId);
  for (const active of activeDuels) {
    if (active.id === excludeDuelId) continue;
    if (active.status === 'waiting' && active.expiresAt.getTime() <= now.getTime()) {
      await expireWaitingDuelIfPast(tx, active.id, now);
      continue;
    }
    throw new AppError('DUEL_ALREADY_ACTIVE', 'User is already in an active live duel');
  }
}

export function createDuelsService({
  db,
  logger,
  now: getNow = () => new Date(),
  liveStateStore,
  onLiveDuelCreated,
  onLiveSeatJoined,
  onLiveDuelExpired,
}: DuelsServiceDeps): DuelsService {
  async function cleanupExpiredLiveDuel(duelId: string, userIds: readonly string[]): Promise<void> {
    if (liveStateStore) {
      await liveStateStore.delete(duelId);
      for (const userId of userIds) {
        await liveStateStore.releaseUserActiveDuel(userId, duelId);
      }
    }
    await onLiveDuelExpired?.(duelId, userIds);
  }

  async function publishLiveSeatJoined(
    joined: {
      duel: Duel;
      creatorName: string;
      opponentName: string;
      snapshots: LiveQuestionSnapshot[];
    },
    userId: string,
    now: Date,
  ): Promise<void> {
    if (!liveStateStore) {
      throw new AppError('LIVE_UNAVAILABLE', 'Live duels are not available');
    }

    const buildFallbackState = (): LiveDuelState =>
      createInitialLiveState({
        duelId: joined.duel.id,
        slug: joined.duel.slug,
        creatorId: joined.duel.creatorId,
        creatorName: joined.creatorName,
        questions: joined.snapshots,
        createdAtMs: joined.duel.createdAt.getTime(),
        expiresAtMs: joined.duel.expiresAt.getTime(),
      });
    const seatJoined = {
      type: 'seat_joined' as const,
      userId,
      name: joined.opponentName,
      nowMs: now.getTime(),
    };

    if (onLiveSeatJoined) {
      const candidate = reduceLiveEvent(buildFallbackState(), seatJoined);
      if (!candidate.error) {
        await onLiveSeatJoined(candidate.state);
      }
      return;
    }

    const existingState = await liveStateStore.get(joined.duel.id);
    const reduced = reduceLiveEvent(existingState ?? buildFallbackState(), seatJoined);
    if (!reduced.error) {
      await liveStateStore.set(reduced.state);
    }
  }

  return {
    async createDuel(userId, input) {
      const now = getNow();
      if (input.mode === 'link') {
        return withTx(db, async (tx) => {
          const picked = await pickDuelQuestions(tx, userId);
          const items = toSelectedDuelItems(picked.questionIds, picked.optionOrders);
          const expiresAt = new Date(now.getTime() + DUEL_LINK_TTL_MS);

          const duel = await insertUniqueDuel(tx, {
            mode: 'link',
            creatorId: userId,
            questionIds: picked.questionIds,
            optionOrders: picked.optionOrders,
            secondsPerQuestion: DUEL_LINK_SECONDS_PER_QUESTION,
            expiresAt,
          });

          const attempt = await createDuelAttemptInTx(tx, {
            userId,
            items,
            now,
          });

          await insertDuelParticipant(tx, {
            duelId: duel.id,
            seat: 1,
            userId,
            attemptId: attempt.id,
          });

          return {
            slug: duel.slug,
            attemptId: attempt.id,
          };
        });
      }

      if (!liveStateStore?.isAvailable()) {
        throw new AppError('LIVE_UNAVAILABLE', 'Live duels are not available');
      }

      const duelId = randomUUID();
      let created: { slug: string; initialState: ReturnType<typeof createInitialLiveState> };
      try {
        created = await withTx(db, async (tx) => {
          await ensureNoActiveLiveDuelInDb(tx, userId, duelId, now);
          const picked = await pickDuelQuestions(tx, userId);
          const questionRows = await findLiveQuestionsByIds(tx, picked.questionIds);
          const snapshots = toLiveQuestionSnapshots(
            questionRows,
            picked.questionIds,
            picked.optionOrders,
          );
          const creatorName = await findUserNameById(tx, userId);
          const expiresAt = new Date(now.getTime() + DUEL_LIVE_WAITING_TTL_MS);

          const duel = await insertUniqueDuel(tx, {
            id: duelId,
            mode: 'live',
            creatorId: userId,
            questionIds: picked.questionIds,
            optionOrders: picked.optionOrders,
            secondsPerQuestion: DUEL_LIVE_SECONDS_PER_QUESTION,
            expiresAt,
          });

          await insertDuelParticipant(tx, {
            duelId: duel.id,
            seat: 1,
            userId,
            attemptId: null,
          });

          const initialState = createInitialLiveState({
            duelId: duel.id,
            slug: duel.slug,
            creatorId: userId,
            creatorName,
            questions: snapshots,
            createdAtMs: now.getTime(),
            expiresAtMs: expiresAt.getTime(),
          });

          await claimLiveUserSlot(liveStateStore, tx, userId, duelId, now);
          await liveStateStore.set(initialState);

          return {
            slug: duel.slug,
            initialState,
          };
        });
      } catch (error) {
        await liveStateStore.delete(duelId).catch(() => undefined);
        await liveStateStore.releaseUserActiveDuel(userId, duelId).catch(() => undefined);
        throw error;
      }

      await onLiveDuelCreated?.(created.initialState);

      return {
        slug: created.slug,
        attemptId: null,
      };
    },

    async getDuel(userId, slug) {
      const now = getNow();
      const duel = await findDuelBySlug(db, slug);
      if (!duel) {
        throw new AppError('NOT_FOUND', 'Duel not found');
      }

      let status: DuelStatus = duel.status;
      let expiredNow = false;
      if (duel.status === 'waiting' && duel.expiresAt.getTime() <= now.getTime()) {
        expiredNow = await expireWaitingDuelIfPast(db, duel.id, now);
        status = 'expired';
      }

      const participantRows = await findDuelParticipantsWithNames(db, duel.id);
      if (expiredNow && duel.mode === 'live') {
        await cleanupExpiredLiveDuel(
          duel.id,
          participantRows.map((row) => row.participant.userId),
        );
      }

      const seats = participantRows.map(toDuelSeatView);
      const myRow = participantRows.find((row) => row.participant.userId === userId);
      const me = myRow
        ? {
            seat: toSeatNumber(myRow.participant.seat),
            attemptId: myRow.participant.attemptId,
          }
        : null;

      return {
        slug: duel.slug,
        mode: duel.mode,
        status,
        questionCount: duel.questionIds.length,
        expiresAt: duel.expiresAt.toISOString(),
        finishedAt: duel.finishedAt ? duel.finishedAt.toISOString() : null,
        seats,
        me,
      };
    },

    async joinDuel(userId, slug) {
      const now = getNow();

      const outcome = await withTx(db, async (tx) => {
        const duel = await findDuelBySlugForUpdate(tx, slug);
        if (!duel) {
          throw new AppError('NOT_FOUND', 'Duel not found');
        }
        if (duel.creatorId === userId) {
          throw new AppError('FORBIDDEN', 'Creator cannot join their own duel');
        }
        if (duel.mode === 'live' && !liveStateStore?.isAvailable()) {
          throw new AppError('LIVE_UNAVAILABLE', 'Live duels are not available');
        }
        const activeLiveStore = duel.mode === 'live' ? liveStateStore : undefined;

        const participants = await findDuelParticipantsForUpdate(tx, duel.id);
        const seat1 = participants.find((p) => p.seat === 1);
        const seat2 = participants.find((p) => p.seat === 2);

        if (seat2) {
          if (seat2.userId === userId && (duel.mode === 'live' || seat2.attemptId !== null)) {
            return {
              outcome: 'joined' as const,
              data: { slug: duel.slug, attemptId: seat2.attemptId },
            };
          }
          throw new AppError('CONFLICT', 'Duel seat is already taken');
        }

        if (duel.status === 'expired') {
          return {
            outcome: 'expired' as const,
            duelId: duel.id,
            mode: duel.mode,
            expiredNow: false,
            userIds: participants.map((p) => p.userId),
          };
        }

        if (duel.status === 'waiting' && duel.expiresAt.getTime() <= now.getTime()) {
          const expiredNow = await expireWaitingDuelIfPast(tx, duel.id, now);
          return {
            outcome: 'expired' as const,
            duelId: duel.id,
            mode: duel.mode,
            expiredNow,
            userIds: participants.map((p) => p.userId),
          };
        }

        if (duel.status !== 'waiting') {
          throw new AppError('CONFLICT', 'Duel is no longer accepting players');
        }

        if (duel.mode === 'live') {
          if (!activeLiveStore) {
            throw new AppError('LIVE_UNAVAILABLE', 'Live duels are not available');
          }
          await ensureNoActiveLiveDuelInDb(tx, userId, duel.id, now);
          await claimLiveUserSlot(activeLiveStore, tx, userId, duel.id, now);

          try {
            await insertDuelParticipant(tx, {
              duelId: duel.id,
              seat: 2,
              userId,
              attemptId: null,
            });
          } catch (error) {
            await activeLiveStore.releaseUserActiveDuel(userId, duel.id).catch(() => undefined);
            throw error;
          }

          const opponentName = await findUserNameById(tx, userId);
          const creatorName = await findUserNameById(tx, duel.creatorId);
          const questionRows = await findLiveQuestionsByIds(tx, duel.questionIds);
          const snapshots = toLiveQuestionSnapshots(
            questionRows,
            duel.questionIds,
            duel.optionOrders,
          );

          return {
            outcome: 'joined_live' as const,
            duel,
            creatorName,
            opponentName,
            snapshots,
          };
        }

        if (!seat1 || !isSeatFinished(seat1.correctCount, seat1.durationMs)) {
          throw new AppError('CONFLICT', 'Creator has not finished the duel yet');
        }

        const items = toSelectedDuelItems(duel.questionIds, duel.optionOrders);
        const attempt = await createDuelAttemptInTx(tx, {
          userId,
          items,
          now,
        });

        await insertDuelParticipant(tx, {
          duelId: duel.id,
          seat: 2,
          userId,
          attemptId: attempt.id,
        });

        await markDuelInProgress(tx, duel.id);

        return {
          outcome: 'joined' as const,
          data: { slug: duel.slug, attemptId: attempt.id },
        };
      });

      if (outcome.outcome === 'expired') {
        if (outcome.mode === 'live' && outcome.expiredNow) {
          await cleanupExpiredLiveDuel(outcome.duelId, outcome.userIds);
        }
        throw new AppError('GONE', 'Duel link has expired');
      }

      if (outcome.outcome === 'joined_live') {
        try {
          await publishLiveSeatJoined(outcome, userId, now);
        } catch (error) {
          logger?.warn(
            { err: error, duelId: outcome.duel.id },
            'live seat joined publish failed after commit',
          );
        }
        return {
          slug: outcome.duel.slug,
          attemptId: null,
        };
      }

      return outcome.data;
    },

    async listMyDuels(userId, query) {
      const now = getNow();
      const { page, size } = query;
      const offset = (page - 1) * size;

      const total = await countUserDuels(db, userId);
      if (total === 0) {
        return { items: [], total: 0, page, size };
      }

      const rows = await findUserDuelsPage(db, { userId, limit: size, offset });
      if (rows.length === 0) {
        return { items: [], total, page, size };
      }

      const expiredCandidateIds = rows
        .filter(
          (row) => row.duel.status === 'waiting' && row.duel.expiresAt.getTime() <= now.getTime(),
        )
        .map((row) => row.duel.id);

      const expiredIdSet = new Set(
        expiredCandidateIds.length > 0
          ? await expireWaitingDuelsByIds(db, expiredCandidateIds, now)
          : [],
      );

      const allParticipantRows = await findParticipantsWithNamesForDuels(
        db,
        rows.map((row) => row.duel.id),
      );
      const participantsByDuel = new Map<string, DuelParticipantWithNameRow[]>();
      for (const pRow of allParticipantRows) {
        const list = participantsByDuel.get(pRow.participant.duelId);
        if (list) {
          list.push(pRow);
        } else {
          participantsByDuel.set(pRow.participant.duelId, [pRow]);
        }
      }

      for (const row of rows) {
        if (row.duel.mode === 'live' && expiredIdSet.has(row.duel.id)) {
          const userIds = (participantsByDuel.get(row.duel.id) ?? []).map(
            (p) => p.participant.userId,
          );
          await cleanupExpiredLiveDuel(row.duel.id, userIds);
        }
      }

      const items: MyDuelItem[] = rows.map((row) => {
        const { duel, mySeat } = row;
        const status: DuelStatus = expiredIdSet.has(duel.id) ? 'expired' : duel.status;
        const duelParticipantsList = participantsByDuel.get(duel.id) ?? [];
        const opponentRow = duelParticipantsList.find((p) => p.participant.seat !== mySeat.seat);

        const myFinished = isSeatFinished(mySeat.correctCount, mySeat.durationMs);
        const oppParticipant = opponentRow?.participant;
        const oppFinished =
          oppParticipant !== undefined &&
          isSeatFinished(oppParticipant.correctCount, oppParticipant.durationMs);

        return {
          slug: duel.slug,
          mode: duel.mode,
          status,
          mySeat: toSeatNumber(mySeat.seat),
          myAttemptId: mySeat.attemptId,
          myCorrectCount: myFinished ? mySeat.correctCount : null,
          myDurationMs: myFinished ? mySeat.durationMs : null,
          opponentName: opponentRow ? formatDuelDisplayName(opponentRow.userName) : null,
          opponentCorrectCount: oppFinished ? oppParticipant.correctCount : null,
          opponentDurationMs: oppFinished ? oppParticipant.durationMs : null,
          result: myFinished ? mySeat.result : null,
          questionCount: duel.questionIds.length,
          createdAt: duel.createdAt.toISOString(),
          expiresAt: duel.expiresAt.toISOString(),
          finishedAt: duel.finishedAt ? duel.finishedAt.toISOString() : null,
        };
      });

      return { items, total, page, size };
    },
  };
}
