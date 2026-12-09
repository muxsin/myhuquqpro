import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { captureLogger } from '../../../../tests/helpers/capture-logger.js';
import type { AttemptRewardsHook } from '../../../core/attempts/policy.js';
import type { RootDatabase } from '../../../core/db/tx.js';
import { createLiveDuelService } from './live.service.js';
import { createMemoryLiveStateStore } from './live.state.js';

const USER_1 = randomUUID();
const USER_2 = randomUUID();
const DUEL_ID = randomUUID();

function makeRewardsHook(): AttemptRewardsHook {
  return {
    awardAttemptRewards: vi.fn().mockResolvedValue({ coinsAwarded: 10, xpAwarded: 10 }),
  };
}

describe('createLiveDuelService (unit edge cases)', () => {
  it('handles finalizeLiveDuel when duel is missing or already terminal without modifying Redis', async () => {
    const store = createMemoryLiveStateStore();
    await store.claimUserActiveDuel(USER_1, DUEL_ID);

    const dbState: {
      duelRow: Record<string, unknown> | undefined;
      participantRows: Record<string, unknown>[];
    } = {
      duelRow: undefined,
      participantRows: [],
    };
    const tx = {
      select: () => ({
        from: () => ({
          where: () => ({
            for: () => Promise.resolve(dbState.duelRow ? [dbState.duelRow] : []),
            orderBy: () => ({
              for: () => Promise.resolve(dbState.participantRows),
            }),
          }),
        }),
      }),
    };
    const db = {
      transaction: async <T>(work: (t: typeof tx) => Promise<T>) => work(tx),
    } as unknown as RootDatabase;

    const service = createLiveDuelService({
      db,
      liveStateStore: store,
      rewardsHook: makeRewardsHook(),
      logger: captureLogger().logger,
    });

    const missing = await service.finalizeLiveDuel({
      duelId: DUEL_ID,
      status: 'finished',
      winnerSeat: 1,
      finishedAt: new Date(),
      seats: [],
    });
    expect(missing).toEqual({ finalized: false, userIds: [] });

    dbState.duelRow = { id: DUEL_ID, status: 'finished', mode: 'live' };
    dbState.participantRows = [{ duelId: DUEL_ID, seat: 1, userId: USER_1, attemptId: null }];
    const alreadyDone = await service.finalizeLiveDuel({
      duelId: DUEL_ID,
      status: 'finished',
      winnerSeat: 1,
      finishedAt: new Date(),
      seats: [],
    });
    expect(alreadyDone).toEqual({ finalized: false, userIds: [USER_1] });
    expect(await store.getUserActiveDuel(USER_1)).toBe(DUEL_ID);
  });

  it('rejects createAttemptsForLiveDuel when duel is missing, wrong mode, missing seat, or non-waiting', async () => {
    const store = createMemoryLiveStateStore();
    const dbState: {
      duelRow: Record<string, unknown> | undefined;
      participantRows: Record<string, unknown>[];
    } = {
      duelRow: undefined,
      participantRows: [],
    };
    const tx = {
      select: () => ({
        from: () => ({
          where: () => ({
            for: () => Promise.resolve(dbState.duelRow ? [dbState.duelRow] : []),
            orderBy: () => ({
              for: () => Promise.resolve(dbState.participantRows),
            }),
          }),
        }),
      }),
    };
    const db = {
      transaction: async <T>(work: (t: typeof tx) => Promise<T>) => work(tx),
    } as unknown as RootDatabase;

    const service = createLiveDuelService({
      db,
      liveStateStore: store,
      rewardsHook: makeRewardsHook(),
      logger: captureLogger().logger,
    });

    await expect(service.createAttemptsForLiveDuel({ duelId: DUEL_ID })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });

    dbState.duelRow = { id: DUEL_ID, mode: 'link', status: 'waiting' };
    await expect(service.createAttemptsForLiveDuel({ duelId: DUEL_ID })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });

    dbState.duelRow = { id: DUEL_ID, mode: 'live', status: 'waiting' };
    dbState.participantRows = [{ duelId: DUEL_ID, seat: 1, userId: USER_1, attemptId: null }];
    await expect(service.createAttemptsForLiveDuel({ duelId: DUEL_ID })).rejects.toMatchObject({
      code: 'CONFLICT',
    });

    dbState.participantRows = [
      { duelId: DUEL_ID, seat: 1, userId: USER_1, attemptId: null },
      { duelId: DUEL_ID, seat: 2, userId: USER_2, attemptId: null },
    ];
    dbState.duelRow = { id: DUEL_ID, mode: 'live', status: 'abandoned' };
    await expect(service.createAttemptsForLiveDuel({ duelId: DUEL_ID })).rejects.toMatchObject({
      code: 'CONFLICT',
    });

    const a1 = randomUUID();
    const a2 = randomUUID();
    dbState.duelRow = { id: DUEL_ID, mode: 'live', status: 'in_progress' };
    dbState.participantRows = [
      { duelId: DUEL_ID, seat: 1, userId: USER_1, attemptId: a1 },
      { duelId: DUEL_ID, seat: 2, userId: USER_2, attemptId: a2 },
    ];
    await expect(service.createAttemptsForLiveDuel({ duelId: DUEL_ID })).resolves.toEqual({
      seat1AttemptId: a1,
      seat2AttemptId: a2,
    });
  });

  it('logs warning and continues Redis cleanup when afterCommit callback throws', async () => {
    const store = createMemoryLiveStateStore();
    await store.claimUserActiveDuel(USER_1, DUEL_ID);
    const captured = captureLogger();
    const a1 = randomUUID();

    let selectStep = 0;
    const tx = {
      select: () => ({
        from: () => {
          const step = selectStep++;
          return {
            innerJoin: () => ({
              leftJoin: () => ({
                leftJoin: () => ({
                  where: () => ({
                    orderBy: () => Promise.resolve([]),
                  }),
                }),
              }),
            }),
            where: () => ({
              for: () =>
                Promise.resolve(
                  step === 0
                    ? [
                        {
                          id: DUEL_ID,
                          status: 'in_progress',
                          mode: 'live',
                        },
                      ]
                    : [
                        {
                          id: a1,
                          status: 'active',
                          kind: 'duel',
                          source: null,
                          topicId: null,
                          userId: USER_1,
                          startedAt: new Date(0),
                          correctCount: 0,
                        },
                      ],
                ),
              orderBy: () => ({
                for: () =>
                  Promise.resolve([{ duelId: DUEL_ID, seat: 1, userId: USER_1, attemptId: a1 }]),
              }),
            }),
          };
        },
      }),
      update: () => ({
        set: () => ({
          where: () => Promise.resolve([]),
        }),
      }),
    };
    const db = {
      transaction: async <T>(work: (t: typeof tx) => Promise<T>) => work(tx),
    } as unknown as RootDatabase;

    const service = createLiveDuelService({
      db,
      liveStateStore: store,
      rewardsHook: {
        awardAttemptRewards: vi.fn().mockResolvedValue({
          coinsAwarded: 0,
          xpAwarded: 0,
          afterCommit: () => Promise.reject(new Error('redis cache down')),
        }),
      },
      logger: captured.logger,
    });

    const res = await service.finalizeLiveDuel({
      duelId: DUEL_ID,
      status: 'abandoned',
      winnerSeat: null,
      finishedAt: new Date(),
      seats: [
        {
          seat: 1,
          userId: USER_1,
          attemptId: a1,
          correctCount: 0,
          durationMs: 1000,
          result: null,
        },
      ],
    });
    expect(res.finalized).toBe(true);
    expect(await store.getUserActiveDuel(USER_1)).toBeNull();
    expect(
      captured.lines.some((line) => line.msg === 'live duel afterCommit callback failed'),
    ).toBe(true);
  });
});
