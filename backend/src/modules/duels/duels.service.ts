import { randomInt } from 'node:crypto';
import {
  DUEL_LINK_SECONDS_PER_QUESTION,
  DUEL_LINK_TTL_MS,
  DUEL_NAME_MAX_LENGTH,
  DUEL_SLUG_ALPHABET,
  DUEL_SLUG_LENGTH,
} from '../../core/config/duels.js';
import { PG_ERROR, isPgError } from '../../core/db/errors.js';
import type { Duel } from '../../core/db/schema/activity.js';
import { withTx } from '../../core/db/tx.js';
import type { RootDatabase, Tx } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import { createDuelAttemptInTx } from '../practice/attempts.service.js';
import { toSelectedDuelItems } from './duels.kind-policy.js';
import { pickDuelQuestions } from './duels.picker.js';
import {
  countUserDuels,
  expireWaitingDuelIfPast,
  expireWaitingDuelsByIds,
  findDuelBySlug,
  findDuelBySlugForUpdate,
  findDuelParticipantsForUpdate,
  findDuelParticipantsWithNames,
  findParticipantsWithNamesForDuels,
  findUserDuelsPage,
  insertDuelInSavepoint,
  insertDuelParticipant,
  markDuelInProgress,
} from './duels.repository.js';
import type { DuelParticipantWithNameRow } from './duels.repository.js';
import type {
  CreateDuelBody,
  CreateDuelResponse,
  DuelSeatView,
  DuelStatus,
  DuelViewResponse,
  JoinDuelResponse,
  MyDuelItem,
  MyDuelsQuery,
  MyDuelsResponse,
} from './duels.schema.js';

const MAX_SLUG_RETRIES = 5;
const DUEL_SLUG_UNIQUE_CONSTRAINT = 'duels_slug_unique';

export type DuelsServiceDeps = {
  db: RootDatabase;
  now?: (() => Date) | undefined;
};

export type DuelsService = {
  createDuel: (userId: string, input: CreateDuelBody) => Promise<CreateDuelResponse>;
  getDuel: (userId: string, slug: string) => Promise<DuelViewResponse>;
  joinDuel: (userId: string, slug: string) => Promise<JoinDuelResponse>;
  listMyDuels: (userId: string, query: MyDuelsQuery) => Promise<MyDuelsResponse>;
};

export function formatDuelDisplayName(rawName: string): string {
  return rawName.trim().slice(0, DUEL_NAME_MAX_LENGTH);
}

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
    creatorId: string;
    questionIds: string[];
    optionOrders: number[][];
    expiresAt: Date;
  },
): Promise<Duel> {
  for (let attempt = 0; ; attempt += 1) {
    const slug = generateDuelSlug();
    try {
      return await insertDuelInSavepoint(tx, {
        slug,
        mode: 'link',
        status: 'waiting',
        creatorId: values.creatorId,
        questionIds: values.questionIds,
        optionOrders: values.optionOrders,
        secondsPerQuestion: DUEL_LINK_SECONDS_PER_QUESTION,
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

export function createDuelsService({
  db,
  now: getNow = () => new Date(),
}: DuelsServiceDeps): DuelsService {
  return {
    async createDuel(userId, input) {
      if (input.mode === 'live') {
        throw new AppError('LIVE_UNAVAILABLE', 'Live duels are not available');
      }

      const now = getNow();
      return withTx(db, async (tx) => {
        const picked = await pickDuelQuestions(tx, userId);
        const items = toSelectedDuelItems(picked.questionIds, picked.optionOrders);
        const expiresAt = new Date(now.getTime() + DUEL_LINK_TTL_MS);

        const duel = await insertUniqueDuel(tx, {
          creatorId: userId,
          questionIds: picked.questionIds,
          optionOrders: picked.optionOrders,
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
    },

    async getDuel(userId, slug) {
      const now = getNow();
      const duel = await findDuelBySlug(db, slug);
      if (!duel) {
        throw new AppError('NOT_FOUND', 'Duel not found');
      }

      let status: DuelStatus = duel.status;
      if (
        duel.mode === 'link' &&
        duel.status === 'waiting' &&
        duel.expiresAt.getTime() <= now.getTime()
      ) {
        await expireWaitingDuelIfPast(db, duel.id, now);
        status = 'expired';
      }

      const participantRows = await findDuelParticipantsWithNames(db, duel.id);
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
        if (duel.mode !== 'link') {
          throw new AppError('LIVE_UNAVAILABLE', 'Live duels are not available');
        }

        const participants = await findDuelParticipantsForUpdate(tx, duel.id);
        const seat1 = participants.find((p) => p.seat === 1);
        const seat2 = participants.find((p) => p.seat === 2);

        if (seat2) {
          if (seat2.userId === userId && seat2.attemptId !== null) {
            return {
              outcome: 'joined' as const,
              data: { slug: duel.slug, attemptId: seat2.attemptId },
            };
          }
          throw new AppError('CONFLICT', 'Duel seat is already taken');
        }

        if (duel.status === 'expired') {
          return { outcome: 'expired' as const };
        }

        if (duel.status === 'waiting' && duel.expiresAt.getTime() <= now.getTime()) {
          await expireWaitingDuelIfPast(tx, duel.id, now);
          return { outcome: 'expired' as const };
        }

        if (duel.status !== 'waiting') {
          throw new AppError('CONFLICT', 'Duel is no longer accepting players');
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
        throw new AppError('GONE', 'Duel link has expired');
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
          (row) =>
            row.duel.mode === 'link' &&
            row.duel.status === 'waiting' &&
            row.duel.expiresAt.getTime() <= now.getTime(),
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
