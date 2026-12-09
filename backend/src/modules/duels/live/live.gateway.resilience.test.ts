import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  captureAllEvents,
  closeAllRigs,
  connectUser,
  setupRig,
} from '../../../../tests/helpers/live-gateway-rig.js';
import type { Rig } from '../../../../tests/helpers/live-gateway-rig.js';
import {
  DUEL_LIVE_TIMER_RETRY_DELAY_MS,
  DUEL_LIVE_TIMER_RETRY_MAX_ATTEMPTS,
  DUEL_LIVE_TIMER_RETRY_MAX_DELAY_MS,
} from '../../../core/config/duels.js';
import { LIVE_CLIENT_EVENTS, LIVE_SERVER_EVENTS } from './live.events.js';
import type { SocketAck } from './live.events.js';

afterEach(closeAllRigs);

function errorCode(ack: unknown): string | null {
  const parsed = ack as SocketAck;
  return parsed.ok ? null : parsed.error.code;
}

function countLogs(rig: Rig, msg: string): number {
  return rig.logLines.filter((line) => line.msg === msg).length;
}

async function startQuestionRound(rig: Rig) {
  const c1 = await connectUser(rig, rig.users.u1);
  const c2 = await connectUser(rig, rig.users.u2);
  const e1 = captureAllEvents(c1);
  await c1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug });
  await c2.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug });
  await c1.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
  await c2.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
  rig.advanceTime(35);
  await vi.waitFor(() => {
    expect(e1.some((e) => e.name === LIVE_SERVER_EVENTS.QUESTION)).toBe(true);
  });
  return { c1, c2, e1 };
}

describe('live gateway resilience', () => {
  it('retries a timer when the store is unavailable or throws, then advances the duel once', async () => {
    const rig = await setupRig({ questionCount: 2 });
    const c1 = await connectUser(rig, rig.users.u1);
    const c2 = await connectUser(rig, rig.users.u2);
    const e1 = captureAllEvents(c1);
    await c1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug });
    await c2.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug });
    await c1.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
    await c2.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});

    vi.spyOn(rig.stateStore, 'isAvailable').mockReturnValueOnce(false);
    vi.spyOn(rig.stateStore, 'get').mockRejectedValueOnce(new Error('redis blip'));
    rig.advanceTime(35);

    await vi.waitFor(() => {
      expect(e1.filter((e) => e.name === LIVE_SERVER_EVENTS.QUESTION)).toHaveLength(1);
    });
    expect(countLogs(rig, 'live duel timer failed, retrying')).toBe(2);
    expect(rig.liveService.createAttemptsForLiveDuel).toHaveBeenCalledTimes(1);
    expect((await rig.stateStore.get(rig.duel.id))?.phase).toBe('question');
  });

  it('gives up after the max retry attempts and logs an error', async () => {
    const rig = await setupRig({ questionCount: 2 });
    const c1 = await connectUser(rig, rig.users.u1);
    const c2 = await connectUser(rig, rig.users.u2);
    await c1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug });
    await c2.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug });
    await c1.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
    await c2.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});

    vi.spyOn(rig.stateStore, 'isAvailable').mockReturnValue(false);
    rig.advanceTime(35);

    await vi.waitFor(() => {
      expect(countLogs(rig, 'live duel timer failed after retries')).toBe(1);
    });
    expect(countLogs(rig, 'live duel timer failed, retrying')).toBe(3);
    expect(rig.timers.has(rig.duel.id, 'countdown')).toBe(false);
    expect(rig.liveService.createAttemptsForLiveDuel).not.toHaveBeenCalled();
  });

  it('doubles the timer retry delay up to the cap, then gives up', async () => {
    const rig = await setupRig({
      questionCount: 2,
      timerRetry: { delayMs: 10, maxDelayMs: 25, maxAttempts: 4 },
    });
    const c1 = await connectUser(rig, rig.users.u1);
    const c2 = await connectUser(rig, rig.users.u2);
    await c1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug });
    await c2.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug });
    await c1.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
    await c2.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});

    const schedule = vi.spyOn(rig.timers, 'schedule');
    vi.spyOn(rig.stateStore, 'isAvailable').mockReturnValue(false);
    rig.advanceTime(35);

    await vi.waitFor(() => {
      expect(countLogs(rig, 'live duel timer failed after retries')).toBe(1);
    });
    const retryDelays = schedule.mock.calls
      .filter(([duelId, key]) => duelId === rig.duel.id && key === 'countdown')
      .map(([, , fireAtMs]) => fireAtMs - 1_000_035);
    expect(retryDelays).toEqual([10, 20, 25, 25]);
    expect(countLogs(rig, 'live duel timer failed, retrying')).toBe(4);
    expect(rig.liveService.createAttemptsForLiveDuel).not.toHaveBeenCalled();
  });

  it('retries production timers for about three minutes before giving up', () => {
    const delays = Array.from({ length: DUEL_LIVE_TIMER_RETRY_MAX_ATTEMPTS }, (_, attempt) =>
      Math.min(DUEL_LIVE_TIMER_RETRY_DELAY_MS * 2 ** attempt, DUEL_LIVE_TIMER_RETRY_MAX_DELAY_MS),
    );
    expect(delays.reduce((sum, d) => sum + d, 0)).toBeGreaterThanOrEqual(180_000);
    expect(Math.max(...delays)).toBe(DUEL_LIVE_TIMER_RETRY_MAX_DELAY_MS);
  });

  it('acks INTERNAL and keeps the socket when the active user check throws on duel:ready', async () => {
    const rig = await setupRig();
    const c1 = await connectUser(rig, rig.users.u1);
    expect(await c1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug })).toEqual({
      ok: true,
    });

    rig.failNextActiveUserLookup();
    expect(errorCode(await c1.emitWithAck(LIVE_CLIENT_EVENTS.READY, {}))).toBe('INTERNAL');
    expect(c1.connected).toBe(true);
    expect((await rig.stateStore.get(rig.duel.id))?.seat1.ready).toBe(false);
    expect(countLogs(rig, 'live duel active user check failed')).toBe(1);

    expect(await c1.emitWithAck(LIVE_CLIENT_EVENTS.READY, {})).toEqual({ ok: true });
    expect(c1.connected).toBe(true);
    expect((await rig.stateStore.get(rig.duel.id))?.seat1.ready).toBe(true);
  });

  it('acks INTERNAL and keeps Redis untouched when the answer write fails, then accepts the retry', async () => {
    const rig = await setupRig({
      questionCount: 2,
      engineConfig: {
        countdownMs: 30,
        roundMs: 5_000,
        nextQuestionDelayMs: 20,
        reconnectWindowMs: 80,
      },
    });
    const { c1 } = await startQuestionRound(rig);

    vi.mocked(rig.liveService.recordLiveAnswer).mockRejectedValueOnce(new Error('db down'));
    const failed: unknown = await c1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, {
      questionIndex: 0,
      choice: 0,
    });
    expect(errorCode(failed)).toBe('INTERNAL');
    const afterFail = await rig.stateStore.get(rig.duel.id);
    expect(afterFail?.seat1.answers[0]).toBeNull();
    expect(afterFail?.seat1.answeredCount).toBe(0);

    expect(
      await c1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: 0, choice: 0 }),
    ).toEqual({ ok: true });
    expect(rig.recordedAnswers).toHaveLength(1);
    expect((await rig.stateStore.get(rig.duel.id))?.seat1.answers[0]?.choice).toBe(0);
  });

  it('reuses the Postgres choice and time when Redis failed after the answer write', async () => {
    const rig = await setupRig({
      questionCount: 1,
      engineConfig: {
        countdownMs: 30,
        roundMs: 5_000,
        nextQuestionDelayMs: 20,
        reconnectWindowMs: 80,
      },
    });
    const { c1, c2, e1 } = await startQuestionRound(rig);
    const firstAnsweredAtMs = 1_000_035;

    vi.spyOn(rig.stateStore, 'set').mockRejectedValueOnce(new Error('redis blip'));
    const failed: unknown = await c1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, {
      questionIndex: 0,
      choice: 0,
    });
    expect(errorCode(failed)).toBe('INTERNAL');
    expect(rig.recordedAnswers).toHaveLength(1);
    expect((await rig.stateStore.get(rig.duel.id))?.seat1.answers[0]).toBeNull();

    rig.advanceTime(1_000);
    expect(
      await c1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: 0, choice: 1 }),
    ).toEqual({ ok: true });

    expect(rig.recordedAnswers).toEqual([
      expect.objectContaining({
        choice: 0,
        isCorrect: true,
        answeredAt: new Date(firstAnsweredAtMs),
      }),
    ]);
    const kept = await rig.stateStore.get(rig.duel.id);
    expect(kept?.seat1.answers[0]).toEqual({
      choice: 0,
      isCorrect: true,
      elapsedMs: firstAnsweredAtMs - (kept?.roundStartedAtMs ?? 0),
      answeredAtMs: firstAnsweredAtMs,
    });
    expect(kept?.seat1.correctCount).toBe(1);
    const progress = e1.filter((e) => e.name === LIVE_SERVER_EVENTS.PROGRESS).at(-1)?.payload as {
      seats: { seat: number; score: number }[];
    };
    expect(progress.seats.find((s) => s.seat === 1)?.score).toBe(1);

    expect(
      await c2.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: 0, choice: 2 }),
    ).toEqual({ ok: true });
    await vi.waitFor(() => {
      expect(rig.finalizedCalls).toHaveLength(1);
    });
    const finalized = rig.finalizedCalls[0] as {
      winnerSeat: number | null;
      seats: { seat: number; correctCount: number }[];
    };
    expect(finalized.winnerSeat).toBe(1);
    expect(finalized.seats.find((s) => s.seat === 1)?.correctCount).toBe(1);
    expect(countLogs(rig, 'live duel answer replayed from Postgres')).toBe(1);
  });

  it('does not read stored answers from Postgres when both seats answered the round', async () => {
    const rig = await setupRig({
      questionCount: 2,
      engineConfig: {
        countdownMs: 30,
        roundMs: 5_000,
        nextQuestionDelayMs: 20,
        reconnectWindowMs: 80,
      },
    });
    const { c1, c2, e1 } = await startQuestionRound(rig);

    for (const questionIndex of [0, 1]) {
      await vi.waitFor(() => {
        expect(e1.filter((e) => e.name === LIVE_SERVER_EVENTS.QUESTION).length).toBeGreaterThan(
          questionIndex,
        );
      });
      expect(await c1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex, choice: 0 })).toEqual(
        { ok: true },
      );
      expect(await c2.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex, choice: 1 })).toEqual(
        { ok: true },
      );
      rig.advanceTime(25);
    }

    await vi.waitFor(() => {
      expect(rig.finalizedCalls).toHaveLength(1);
    });
    expect(rig.recordedAnswers).toHaveLength(4);
    expect(rig.liveService.loadStoredLiveAnswers).not.toHaveBeenCalled();
  });

  it('restores a Postgres answer missing in Redis before round_end closes the round', async () => {
    const rig = await setupRig({
      questionCount: 1,
      engineConfig: {
        countdownMs: 30,
        roundMs: 300,
        nextQuestionDelayMs: 20,
        reconnectWindowMs: 80,
      },
    });
    const { c1, e1 } = await startQuestionRound(rig);

    vi.spyOn(rig.stateStore, 'set').mockRejectedValueOnce(new Error('redis blip'));
    expect(
      errorCode(await c1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: 0, choice: 0 })),
    ).toBe('INTERNAL');
    expect(rig.recordedAnswers).toEqual([expect.objectContaining({ choice: 0, isCorrect: true })]);

    rig.advanceTime(400);
    await vi.waitFor(() => {
      expect(rig.finalizedCalls).toHaveLength(1);
    });
    const finalized = rig.finalizedCalls[0] as {
      reason?: string;
      winnerSeat: number | null;
      seats: { seat: number; correctCount: number; result: string | null }[];
    };
    expect(finalized.winnerSeat).toBe(1);
    expect(finalized.seats.find((s) => s.seat === 1)).toMatchObject({
      correctCount: 1,
      result: 'win',
    });
    expect(finalized.seats.find((s) => s.seat === 2)).toMatchObject({
      correctCount: 0,
      result: 'lose',
    });
    await vi.waitFor(() => {
      expect(e1.some((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)).toBe(true);
    });
    const finished = e1.find((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)?.payload as {
      seats: { seat: number; correctCount: number }[];
    };
    expect(finished.seats.find((s) => s.seat === 1)?.correctCount).toBe(1);
    expect(rig.liveService.loadStoredLiveAnswers).toHaveBeenCalledTimes(1);
    expect(rig.recordedAnswers).toHaveLength(1);
  });

  it('restores a Postgres answer missing in Redis before a forfeit closes the round', async () => {
    const rig = await setupRig({
      questionCount: 2,
      engineConfig: {
        countdownMs: 30,
        roundMs: 5_000,
        nextQuestionDelayMs: 20,
        reconnectWindowMs: 80,
      },
    });
    const { c1, c2, e1 } = await startQuestionRound(rig);

    vi.spyOn(rig.stateStore, 'set').mockRejectedValueOnce(new Error('redis blip'));
    expect(
      errorCode(await c1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: 0, choice: 0 })),
    ).toBe('INTERNAL');

    expect(await c2.emitWithAck(LIVE_CLIENT_EVENTS.LEAVE, {})).toEqual({ ok: true });
    await vi.waitFor(() => {
      expect(rig.finalizedCalls).toHaveLength(1);
    });
    const finalized = rig.finalizedCalls[0] as {
      winnerSeat: number | null;
      seats: { seat: number; correctCount: number; durationMs: number }[];
    };
    expect(finalized.winnerSeat).toBe(1);
    expect(finalized.seats.find((s) => s.seat === 1)?.correctCount).toBe(1);
    await vi.waitFor(() => {
      expect(e1.some((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)).toBe(true);
    });
    const finished = e1.find((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)?.payload as {
      reason: string;
      seats: { seat: number; correctCount: number }[];
    };
    expect(finished.reason).toBe('forfeit');
    expect(finished.seats.find((s) => s.seat === 1)?.correctCount).toBe(1);
  });

  it('acks INTERNAL when reading stored answers fails, then accepts the retry', async () => {
    const rig = await setupRig({
      questionCount: 2,
      engineConfig: {
        countdownMs: 30,
        roundMs: 5_000,
        nextQuestionDelayMs: 20,
        reconnectWindowMs: 80,
      },
    });
    const { c2 } = await startQuestionRound(rig);

    vi.mocked(rig.liveService.loadStoredLiveAnswers).mockRejectedValueOnce(new Error('db down'));
    expect(errorCode(await c2.emitWithAck(LIVE_CLIENT_EVENTS.LEAVE, {}))).toBe('INTERNAL');
    expect(rig.finalizedCalls).toHaveLength(0);
    expect((await rig.stateStore.get(rig.duel.id))?.phase).toBe('question');

    expect(await c2.emitWithAck(LIVE_CLIENT_EVENTS.LEAVE, {})).toEqual({ ok: true });
    await vi.waitFor(() => {
      expect(rig.finalizedCalls).toHaveLength(1);
    });
  });

  it('keeps timers and state when finalize fails on the last answer, and settles once on retry', async () => {
    const rig = await setupRig({
      questionCount: 1,
      engineConfig: {
        countdownMs: 30,
        roundMs: 5_000,
        nextQuestionDelayMs: 20,
        reconnectWindowMs: 80,
      },
    });
    const { c1, c2, e1 } = await startQuestionRound(rig);

    expect(
      await c1.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: 0, choice: 0 }),
    ).toEqual({ ok: true });
    vi.mocked(rig.liveService.finalizeLiveDuel).mockRejectedValueOnce(new Error('db down'));
    const failed: unknown = await c2.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, {
      questionIndex: 0,
      choice: 1,
    });
    expect(errorCode(failed)).toBe('INTERNAL');

    const kept = await rig.stateStore.get(rig.duel.id);
    expect(kept?.phase).toBe('question');
    expect(kept?.seat2?.answers[0]).toBeNull();
    expect(rig.timers.has(rig.duel.id, 'round_end')).toBe(true);
    expect(e1.some((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)).toBe(false);

    expect(
      await c2.emitWithAck(LIVE_CLIENT_EVENTS.ANSWER, { questionIndex: 0, choice: 1 }),
    ).toEqual({ ok: true });
    await vi.waitFor(() => {
      expect(e1.some((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)).toBe(true);
    });
    expect(rig.finalizedCalls).toHaveLength(1);
  });

  it('retries a round_end finish that failed in Postgres and finishes the duel', async () => {
    const rig = await setupRig({ questionCount: 1 });
    const { e1 } = await startQuestionRound(rig);

    vi.mocked(rig.liveService.finalizeLiveDuel).mockRejectedValueOnce(new Error('db down'));
    rig.advanceTime(200);

    await vi.waitFor(() => {
      expect(e1.some((e) => e.name === LIVE_SERVER_EVENTS.FINISHED)).toBe(true);
    });
    expect(rig.finalizedCalls).toHaveLength(1);
    expect(countLogs(rig, 'live duel timer failed, retrying')).toBe(1);
  });

  it('expires a stale lobby inside the lock and unbinds sockets already in the room', async () => {
    const rig = await setupRig({
      seat2Joined: false,
      duelOverrides: { expiresAt: new Date(1_000_050) },
    });
    const lobbyTab = await connectUser(rig, rig.users.u1);
    const lobbyEvents = captureAllEvents(lobbyTab);
    expect(await lobbyTab.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug })).toEqual({
      ok: true,
    });

    rig.advanceTime(100);
    const lateTab = await connectUser(rig, rig.users.u1);
    const lateAck: unknown = await lateTab.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, {
      slug: rig.duel.slug,
    });
    expect(errorCode(lateAck)).toBe('GONE');

    await vi.waitFor(() => {
      expect(
        lobbyEvents.some(
          (e) =>
            e.name === LIVE_SERVER_EVENTS.ERROR && (e.payload as { code: string }).code === 'GONE',
        ),
      ).toBe(true);
    });
    const staleReady: unknown = await lobbyTab.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
    expect(errorCode(staleReady)).toBe('FORBIDDEN');
    expect(rig.liveService.expireWaitingLiveDuel).toHaveBeenCalledTimes(1);
  });

  it('does not expire a duel whose live state already left the lobby', async () => {
    const rig = await setupRig({
      duelOverrides: { expiresAt: new Date(1_000_050) },
      engineConfig: {
        countdownMs: 60_000,
        roundMs: 120,
        nextQuestionDelayMs: 20,
        reconnectWindowMs: 80,
      },
    });
    const c1 = await connectUser(rig, rig.users.u1);
    const c2 = await connectUser(rig, rig.users.u2);
    await c1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug });
    await c2.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug });
    await c1.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
    await c2.emitWithAck(LIVE_CLIENT_EVENTS.READY, {});
    expect((await rig.stateStore.get(rig.duel.id))?.phase).toBe('countdown');

    rig.advanceTime(100);
    const secondTab = await connectUser(rig, rig.users.u2);
    expect(await secondTab.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug })).toEqual({
      ok: true,
    });
    expect(rig.liveService.expireWaitingLiveDuel).not.toHaveBeenCalled();
    expect((await rig.stateStore.get(rig.duel.id))?.phase).toBe('countdown');
    expect(await rig.stateStore.getUserActiveDuel(rig.users.u1.id)).toBe(rig.duel.id);
  });

  it('adds seat 2 on duel:join when the post-commit live publish was lost', async () => {
    const rig = await setupRig({ storeSeat2: false });
    const c2 = await connectUser(rig, rig.users.u2);
    expect(await c2.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug })).toEqual({
      ok: true,
    });
    const state = await rig.stateStore.get(rig.duel.id);
    expect(state?.seat2?.userId).toBe(rig.users.u2.id);
    expect(state?.seat2?.connected).toBe(true);
  });

  it('rejects duel:join and duel:ready from a user blocked mid-session and disconnects them', async () => {
    const rig = await setupRig();
    const c1 = await connectUser(rig, rig.users.u1);
    const c2 = await connectUser(rig, rig.users.u2);
    expect(await c1.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug })).toEqual({
      ok: true,
    });

    rig.blockUser(rig.users.u1.id);
    const c1Gone = new Promise<void>((resolve) => {
      c1.once('disconnect', () => {
        resolve();
      });
    });
    expect(errorCode(await c1.emitWithAck(LIVE_CLIENT_EVENTS.READY, {}))).toBe('UNAUTHORIZED');
    await c1Gone;
    expect((await rig.stateStore.get(rig.duel.id))?.seat1.ready).toBe(false);

    rig.blockUser(rig.users.u2.id);
    const c2Gone = new Promise<void>((resolve) => {
      c2.once('disconnect', () => {
        resolve();
      });
    });
    const joinAck: unknown = await c2.emitWithAck(LIVE_CLIENT_EVENTS.JOIN, { slug: rig.duel.slug });
    expect(errorCode(joinAck)).toBe('UNAUTHORIZED');
    await c2Gone;
    expect(rig.liveService.loadDuelJoinContext).toHaveBeenCalledTimes(1);
  });
});
