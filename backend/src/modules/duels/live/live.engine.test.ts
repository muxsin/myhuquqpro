import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LIVE_ENGINE_CONFIG,
  buildCountdownEvent,
  buildFinishedEvent,
  buildLobbyEvent,
  buildOpponentStatusEvent,
  buildProgressEvent,
  buildQuestionEvent,
  buildStateEvent,
  createInitialLiveState,
  reduceLiveEvent,
} from './live.engine.js';
import type { LiveDuelState, LiveEngineEvent, LiveQuestionSnapshot } from './live.engine.js';
import {
  duelCountdownEventSchema,
  duelFinishedEventSchema,
  duelLobbyEventSchema,
  duelOpponentStatusEventSchema,
  duelProgressEventSchema,
  duelQuestionEventSchema,
  duelStateEventSchema,
} from './live.events.js';

const USER_1 = '11111111-1111-4111-8111-111111111111';
const USER_2 = '22222222-2222-4222-8222-222222222222';
const ATTEMPT_1 = 'aaaa1111-1111-4111-8111-111111111111';
const ATTEMPT_2 = 'bbbb2222-2222-4222-8222-222222222222';

function makeQuestions(count = 25): LiveQuestionSnapshot[] {
  return Array.from({ length: count }, (_, i) => ({
    questionId: `q_${i + 1}`,
    topicName: { uz: `Mavzu ${i + 1}` },
    scenarioText: null,
    text: { uz: `Savol ${i + 1}` },
    options: [
      { uz: `Javob A ${i + 1}` },
      { uz: `Javob B ${i + 1}` },
      { uz: `Javob C ${i + 1}` },
      { uz: `Javob D ${i + 1}` },
    ],
    correctIndex: i % 4,
  }));
}

function makeLobbyState(count = 25, nowMs = 1_000_000): LiveDuelState {
  return createInitialLiveState({
    duelId: 'duel-1',
    slug: 'AbCd2345Xy',
    creatorId: USER_1,
    creatorName: 'Alice',
    questions: makeQuestions(count),
    createdAtMs: nowMs,
    expiresAtMs: nowMs + 15 * 60_000,
  });
}

function applyStep(state: LiveDuelState, event: LiveEngineEvent) {
  const res = reduceLiveEvent(state, event, DEFAULT_LIVE_ENGINE_CONFIG);
  expect(res.error).toBeUndefined();
  return res;
}

function startActiveDuel(count = 25, baseMs = 1_000_000) {
  let state = makeLobbyState(count, baseMs);
  state = applyStep(state, {
    type: 'seat_joined',
    userId: USER_2,
    name: 'Bob',
    nowMs: baseMs + 100,
  }).state;
  state = applyStep(state, { type: 'connect', seat: 1, nowMs: baseMs + 200 }).state;
  state = applyStep(state, { type: 'connect', seat: 2, nowMs: baseMs + 300 }).state;
  state = applyStep(state, { type: 'ready', seat: 1, nowMs: baseMs + 400 }).state;
  const readyRes = applyStep(state, { type: 'ready', seat: 2, nowMs: baseMs + 500 });
  state = readyRes.state;
  expect(state.phase).toBe('countdown');
  expect(readyRes.effects).toContainEqual({ type: 'cancel_timer', key: 'expiry' });
  expect(readyRes.effects).toContainEqual({
    type: 'schedule_timer',
    key: 'countdown',
    fireAtMs: baseMs + 3_500,
  });

  const startedRes = applyStep(state, { type: 'countdown_ended', nowMs: baseMs + 3_500 });
  state = {
    ...startedRes.state,
    seat1: { ...startedRes.state.seat1, attemptId: ATTEMPT_1 },
    seat2: startedRes.state.seat2 ? { ...startedRes.state.seat2, attemptId: ATTEMPT_2 } : null,
  };
  return { state, startedEffects: startedRes.effects, roundStartMs: baseMs + 3_500 };
}

function assertNoAnswerKeys(payload: unknown): void {
  const raw = JSON.stringify(payload);
  expect(raw).not.toContain('correctIndex');
  expect(raw).not.toContain('explanation');
  expect(raw).not.toContain('answerKey');
}

describe('live.engine full 25-round lifecycle', () => {
  it('runs lobby -> countdown -> 25 rounds -> finished and validates all emitted events', () => {
    const baseMs = 1_000_000;
    let state = makeLobbyState(25, baseMs);
    expect(duelLobbyEventSchema.safeParse(buildLobbyEvent(state, 1, baseMs)).success).toBe(true);

    state = applyStep(state, {
      type: 'seat_joined',
      userId: USER_2,
      name: 'Bob',
      nowMs: baseMs + 100,
    }).state;
    state = applyStep(state, { type: 'connect', seat: 1, nowMs: baseMs + 200 }).state;
    state = applyStep(state, { type: 'connect', seat: 2, nowMs: baseMs + 300 }).state;
    state = applyStep(state, { type: 'ready', seat: 1, nowMs: baseMs + 400 }).state;

    const countdownRes = applyStep(state, { type: 'ready', seat: 2, nowMs: baseMs + 500 });
    state = countdownRes.state;
    expect(
      duelCountdownEventSchema.safeParse(buildCountdownEvent(state, baseMs + 500)).success,
    ).toBe(true);

    let nowMs = baseMs + 3_500;
    const startRes = applyStep(state, { type: 'countdown_ended', nowMs });
    expect(startRes.effects).toContainEqual({ type: 'start_duel', startedAtMs: nowMs });
    state = {
      ...startRes.state,
      seat1: { ...startRes.state.seat1, attemptId: ATTEMPT_1 },
      seat2: startRes.state.seat2 ? { ...startRes.state.seat2, attemptId: ATTEMPT_2 } : null,
    };

    for (let i = 0; i < 25; i += 1) {
      expect(state.phase).toBe('question');
      expect(state.currentIndex).toBe(i);
      const qEvent = buildQuestionEvent(state, i, nowMs);
      expect(duelQuestionEventSchema.safeParse(qEvent).success).toBe(true);
      assertNoAnswerKeys(qEvent);

      const correct = i % 4;
      const wrong = (correct + 1) % 4;

      const ans1 = applyStep(state, {
        type: 'answer',
        seat: 1,
        questionIndex: i,
        choice: i < 20 ? correct : wrong,
        nowMs: nowMs + 1_000,
      });
      state = ans1.state;
      expect(ans1.effects).toContainEqual({
        type: 'emit_progress',
        questionIndex: i,
        roundClosed: false,
      });
      const p1 = buildProgressEvent(state, i, false);
      expect(duelProgressEventSchema.safeParse(p1).success).toBe(true);
      assertNoAnswerKeys(p1);

      const ans2 = applyStep(state, {
        type: 'answer',
        seat: 2,
        questionIndex: i,
        choice: i < 18 ? correct : wrong,
        nowMs: nowMs + 2_000,
      });
      state = ans2.state;
      expect(ans2.effects).toContainEqual({
        type: 'emit_progress',
        questionIndex: i,
        roundClosed: true,
      });
      const p2 = buildProgressEvent(state, i, true);
      expect(duelProgressEventSchema.safeParse(p2).success).toBe(true);
      assertNoAnswerKeys(p2);

      if (i < 24) {
        expect(state.phase).toBe('between_rounds');
        expect(ans2.effects).toContainEqual({
          type: 'schedule_timer',
          key: 'next_round',
          fireAtMs: nowMs + 2_000 + 1_000,
        });
        nowMs += 3_000;
        state = applyStep(state, { type: 'next_round', nowMs }).state;
      } else {
        expect(state.phase).toBe('finished');
        expect(ans2.effects).toContainEqual({ type: 'emit_finished' });
      }
    }

    const f1 = buildFinishedEvent(state, 1);
    const f2 = buildFinishedEvent(state, 2);
    expect(duelFinishedEventSchema.safeParse(f1).success).toBe(true);
    expect(duelFinishedEventSchema.safeParse(f2).success).toBe(true);
    expect(f1.winnerSeat).toBe(1);
    expect(f1.myAttemptId).toBe(ATTEMPT_1);
    expect(f2.myAttemptId).toBe(ATTEMPT_2);
    expect(f1.seats[0]).toMatchObject({ correctCount: 20, durationMs: 25_000, result: 'win' });
    expect(f1.seats[1]).toMatchObject({ correctCount: 18, durationMs: 50_000, result: 'lose' });
  });
});

describe('live.engine answer validation and round timeouts', () => {
  it('enforces current index, exact deadline, single answer, and does not mutate input state', () => {
    const lobby = makeLobbyState(25, 1_000);
    expect(
      reduceLiveEvent(lobby, { type: 'answer', seat: 1, questionIndex: 0, choice: 0, nowMs: 1_100 })
        .error?.code,
    ).toBe('CONFLICT');

    const { state, roundStartMs } = startActiveDuel(25, 1_000);
    const snapshotBefore = structuredClone(state);

    expect(
      reduceLiveEvent(state, {
        type: 'answer',
        seat: 1,
        questionIndex: 1,
        choice: 0,
        nowMs: roundStartMs + 500,
      }).error?.code,
    ).toBe('VALIDATION_ERROR');

    expect(
      reduceLiveEvent(state, {
        type: 'answer',
        seat: 1,
        questionIndex: 0,
        choice: 4,
        nowMs: roundStartMs + 500,
      }).error?.code,
    ).toBe('VALIDATION_ERROR');

    expect(
      reduceLiveEvent(state, {
        type: 'answer',
        seat: 1,
        questionIndex: 0,
        choice: 0,
        nowMs: roundStartMs + 30_001,
      }).error?.code,
    ).toBe('ROUND_EXPIRED');
    expect(state).toEqual(snapshotBefore);

    const exactDeadlineRes = applyStep(state, {
      type: 'answer',
      seat: 1,
      questionIndex: 0,
      choice: 0,
      nowMs: roundStartMs + 30_000,
    });
    expect(exactDeadlineRes.state.seat1.answers[0]?.elapsedMs).toBe(30_000);
    expect(state).toEqual(snapshotBefore);

    expect(
      reduceLiveEvent(exactDeadlineRes.state, {
        type: 'answer',
        seat: 1,
        questionIndex: 0,
        choice: 1,
        nowMs: roundStartMs + 30_000,
      }).error?.code,
    ).toBe('ALREADY_ANSWERED');

    const timedOut = applyStep(exactDeadlineRes.state, {
      type: 'round_timeout',
      questionIndex: 0,
      nowMs: roundStartMs + 30_000,
    });
    expect(timedOut.state.phase).toBe('between_rounds');
    expect(timedOut.state.seat2?.answers[0]).toBeNull();
    expect(timedOut.effects).toContainEqual({
      type: 'emit_progress',
      questionIndex: 0,
      roundClosed: true,
    });

    const staleTimeout = reduceLiveEvent(timedOut.state, {
      type: 'round_timeout',
      questionIndex: 0,
      nowMs: roundStartMs + 30_500,
    });
    expect(staleTimeout.effects).toEqual([]);
  });

  it('breaks ties by lower total duration (with 30 000 ms per unanswered) and draws on equal totals', () => {
    function playFixedMatch(
      seat1Times: number[],
      seat2Times: number[],
      seat1Correct: number,
      seat2Correct: number,
    ) {
      const initial = startActiveDuel(25, 0);
      let state = initial.state;
      let nowMs = initial.roundStartMs;

      for (let i = 0; i < 25; i += 1) {
        const correct = i % 4;
        const wrong = (correct + 1) % 4;
        const t1 = seat1Times[i] ?? null;
        const t2 = seat2Times[i] ?? null;

        if (t1 !== null) {
          state = applyStep(state, {
            type: 'answer',
            seat: 1,
            questionIndex: i,
            choice: i < seat1Correct ? correct : wrong,
            nowMs: nowMs + t1,
          }).state;
        }
        if (t2 !== null) {
          state = applyStep(state, {
            type: 'answer',
            seat: 2,
            questionIndex: i,
            choice: i < seat2Correct ? correct : wrong,
            nowMs: nowMs + t2,
          }).state;
        }
        if (t1 === null || t2 === null) {
          state = applyStep(state, {
            type: 'round_timeout',
            questionIndex: i,
            nowMs: nowMs + 30_000,
          }).state;
        }
        if (i < 24) {
          const nextRoundAt = state.nextRoundAtMs!;
          state = applyStep(state, { type: 'next_round', nowMs: nextRoundAt }).state;
          nowMs = nextRoundAt;
        }
      }
      return state;
    }

    const tieWinSeat2 = playFixedMatch(
      Array.from({ length: 25 }, (_, i) => (i < 20 ? 3_000 : 30_000)),
      Array.from({ length: 25 }, (_, i) => (i < 20 ? 2_000 : 30_000)),
      20,
      20,
    );
    expect(tieWinSeat2.seat1.durationMs).toBe(210_000);
    expect(tieWinSeat2.seat2?.durationMs).toBe(190_000);
    expect(tieWinSeat2.winnerSeat).toBe(2);
    expect(tieWinSeat2.seat1.result).toBe('lose');
    expect(tieWinSeat2.seat2?.result).toBe('win');

    const drawMatch = playFixedMatch(
      Array.from({ length: 25 }, () => 8_000),
      Array.from({ length: 25 }, () => 8_000),
      20,
      20,
    );
    expect(drawMatch.seat1.durationMs).toBe(200_000);
    expect(drawMatch.seat2?.durationMs).toBe(200_000);
    expect(drawMatch.winnerSeat).toBeNull();
    expect(drawMatch.seat1.result).toBe('draw');
    expect(drawMatch.seat2?.result).toBe('draw');
  });
});

describe('live.engine reconnect, forfeit, abandon and expiry', () => {
  it('clears ready only on lobby disconnect, abandons on lobby leave, and expires on waiting_expired', () => {
    const baseMs = 5_000;
    let state = makeLobbyState(25, baseMs);
    expect(
      reduceLiveEvent(state, {
        type: 'seat_joined',
        userId: USER_1,
        name: 'Creator',
        nowMs: baseMs,
      }).error?.code,
    ).toBe('FORBIDDEN');

    state = applyStep(state, {
      type: 'seat_joined',
      userId: USER_2,
      name: 'Bob',
      nowMs: baseMs + 10,
    }).state;
    expect(
      reduceLiveEvent(state, {
        type: 'seat_joined',
        userId: USER_2,
        name: 'Bob',
        nowMs: baseMs + 11,
      }).error?.code,
    ).toBe('CONFLICT');

    state = applyStep(state, { type: 'connect', seat: 1, nowMs: baseMs + 20 }).state;
    state = applyStep(state, { type: 'ready', seat: 1, nowMs: baseMs + 30 }).state;
    const disc = applyStep(state, { type: 'disconnect', seat: 1, nowMs: baseMs + 40 });
    expect(disc.state.phase).toBe('lobby');
    expect(disc.state.seat1.ready).toBe(false);
    expect(disc.state.seat1.connected).toBe(false);
    expect(disc.effects).toEqual([{ type: 'emit_lobby' }]);

    expect(
      reduceLiveEvent(disc.state, { type: 'waiting_expired', nowMs: baseMs + 15 * 60_000 - 1 })
        .effects,
    ).toEqual([]);
    const expired = applyStep(disc.state, {
      type: 'waiting_expired',
      nowMs: baseMs + 15 * 60_000,
    });
    expect(expired.state.phase).toBe('expired');
    expect(expired.effects).toContainEqual({
      type: 'expire_duel',
      finishedAtMs: baseMs + 15 * 60_000,
    });

    const abandoned = applyStep(disc.state, { type: 'leave', seat: 2, nowMs: baseMs + 50 });
    expect(abandoned.state.phase).toBe('abandoned');
    expect(abandoned.state.winnerSeat).toBeNull();
    expect(abandoned.effects).toContainEqual({
      type: 'finish_duel',
      status: 'abandoned',
      reason: 'abandoned',
      winnerSeat: null,
      forfeitSeat: null,
      finishedAtMs: baseMs + 50,
    });
  });

  it('restores state on reconnect within 30 s and forfeits past 30 s or on active leave', () => {
    const { state: initialActive, roundStartMs } = startActiveDuel(25, 10_000);
    let state = applyStep(initialActive, {
      type: 'answer',
      seat: 1,
      questionIndex: 0,
      choice: 0,
      nowMs: roundStartMs + 1_000,
    }).state;

    const disc = applyStep(state, { type: 'disconnect', seat: 1, nowMs: roundStartMs + 2_000 });
    state = disc.state;
    expect(disc.effects).toContainEqual({
      type: 'schedule_timer',
      key: 'reconnect:1',
      fireAtMs: roundStartMs + 32_000,
    });
    const oppDown = buildOpponentStatusEvent(state, 1, roundStartMs + 2_000);
    expect(duelOpponentStatusEventSchema.safeParse(oppDown).success).toBe(true);
    expect(oppDown.connected).toBe(false);
    expect(oppDown.reconnectBy).not.toBeNull();

    const earlyTimeout = reduceLiveEvent(state, {
      type: 'reconnect_timeout',
      seat: 1,
      nowMs: roundStartMs + 31_999,
    });
    expect(earlyTimeout.effects).toEqual([]);

    const reconnected = applyStep(state, {
      type: 'connect',
      seat: 1,
      nowMs: roundStartMs + 31_000,
    });
    expect(reconnected.state.seat1.connected).toBe(true);
    expect(reconnected.state.seat1.reconnectDeadlineMs).toBeNull();
    expect(reconnected.effects).toContainEqual({ type: 'cancel_timer', key: 'reconnect:1' });
    expect(reconnected.effects).toContainEqual({ type: 'send_state', seat: 1 });
    const snapshot = buildStateEvent(reconnected.state, 1, roundStartMs + 31_000);
    expect(duelStateEventSchema.safeParse(snapshot).success).toBe(true);
    expect(snapshot.myChoice).toBe(0);
    expect(snapshot.seats[0]?.score).toBe(1);
    assertNoAnswerKeys(snapshot);

    const discAgain = applyStep(reconnected.state, {
      type: 'disconnect',
      seat: 2,
      nowMs: roundStartMs + 32_000,
    }).state;

    const forfeitedByTimeout = applyStep(discAgain, {
      type: 'reconnect_timeout',
      seat: 2,
      nowMs: roundStartMs + 62_000,
    });
    expect(forfeitedByTimeout.state.phase).toBe('finished');
    expect(forfeitedByTimeout.state.finishReason).toBe('forfeit');
    expect(forfeitedByTimeout.state.forfeitSeat).toBe(2);
    expect(forfeitedByTimeout.state.winnerSeat).toBe(1);
    expect(forfeitedByTimeout.state.seat1.result).toBe('win');
    expect(forfeitedByTimeout.state.seat2?.result).toBe('lose');

    const lateConnect = applyStep(discAgain, {
      type: 'connect',
      seat: 2,
      nowMs: roundStartMs + 62_001,
    });
    expect(lateConnect.state.phase).toBe('finished');
    expect(lateConnect.state.forfeitSeat).toBe(2);
    expect(lateConnect.state.winnerSeat).toBe(1);

    const activeLeave = applyStep(reconnected.state, {
      type: 'leave',
      seat: 1,
      nowMs: roundStartMs + 35_000,
    });
    expect(activeLeave.state.phase).toBe('finished');
    expect(activeLeave.state.finishReason).toBe('forfeit');
    expect(activeLeave.state.forfeitSeat).toBe(1);
    expect(activeLeave.state.winnerSeat).toBe(2);

    const bothDisconnected = applyStep(discAgain, {
      type: 'disconnect',
      seat: 1,
      nowMs: roundStartMs + 33_000,
    }).state;
    const abandonedBoth = applyStep(bothDisconnected, {
      type: 'reconnect_timeout',
      seat: 2,
      nowMs: roundStartMs + 62_000,
    });
    expect(abandonedBoth.state.phase).toBe('abandoned');
    expect(abandonedBoth.state.winnerSeat).toBeNull();
    expect(abandonedBoth.state.forfeitSeat).toBeNull();
    expect(abandonedBoth.state.seat1.result).toBeNull();
    expect(abandonedBoth.state.seat2?.result).toBeNull();
  });

  it('handles unoccupied seat 2, out-of-phase events, and builds state snapshots across all phases', () => {
    const baseMs = 50_000;
    const lobby = makeLobbyState(25, baseMs);

    expect(reduceLiveEvent(lobby, { type: 'connect', seat: 2, nowMs: baseMs }).error?.code).toBe(
      'FORBIDDEN',
    );
    expect(reduceLiveEvent(lobby, { type: 'ready', seat: 2, nowMs: baseMs }).error?.code).toBe(
      'FORBIDDEN',
    );
    expect(reduceLiveEvent(lobby, { type: 'disconnect', seat: 2, nowMs: baseMs }).error?.code).toBe(
      'FORBIDDEN',
    );
    expect(reduceLiveEvent(lobby, { type: 'leave', seat: 2, nowMs: baseMs }).error?.code).toBe(
      'FORBIDDEN',
    );
    expect(reduceLiveEvent(lobby, { type: 'countdown_ended', nowMs: baseMs }).effects).toEqual([]);
    expect(reduceLiveEvent(lobby, { type: 'next_round', nowMs: baseMs }).effects).toEqual([]);
    expect(
      reduceLiveEvent(lobby, { type: 'reconnect_timeout', seat: 1, nowMs: baseMs }).effects,
    ).toEqual([]);

    const lobbyStateView = buildStateEvent(lobby, 1, baseMs);
    expect(duelStateEventSchema.safeParse(lobbyStateView).success).toBe(true);
    expect(lobbyStateView.phase).toBe('lobby');

    let state = applyStep(lobby, {
      type: 'seat_joined',
      userId: USER_2,
      name: 'Bob',
      nowMs: baseMs + 10,
    }).state;
    state = applyStep(state, { type: 'connect', seat: 1, nowMs: baseMs + 20 }).state;
    state = applyStep(state, { type: 'connect', seat: 2, nowMs: baseMs + 30 }).state;
    state = applyStep(state, { type: 'ready', seat: 1, nowMs: baseMs + 40 }).state;
    state = applyStep(state, { type: 'ready', seat: 2, nowMs: baseMs + 50 }).state;

    expect(state.phase).toBe('countdown');
    expect(
      reduceLiveEvent(state, {
        type: 'seat_joined',
        userId: USER_2,
        name: 'Bob',
        nowMs: baseMs + 60,
      }).error?.code,
    ).toBe('CONFLICT');
    expect(reduceLiveEvent(state, { type: 'ready', seat: 1, nowMs: baseMs + 60 }).error?.code).toBe(
      'CONFLICT',
    );
    const countdownSnapshot = buildStateEvent(state, 1, baseMs + 100);
    expect(duelStateEventSchema.safeParse(countdownSnapshot).success).toBe(true);
    expect(countdownSnapshot.startsAt).not.toBeNull();

    state = applyStep(state, { type: 'countdown_ended', nowMs: baseMs + 3_050 }).state;
    expect(
      reduceLiveEvent(state, {
        type: 'answer',
        seat: 1,
        questionIndex: 0,
        choice: 0,
        nowMs: baseMs + 3_100,
      }).state.phase,
    ).toBe('question');
    const afterBoth = applyStep(
      applyStep(state, {
        type: 'answer',
        seat: 1,
        questionIndex: 0,
        choice: 0,
        nowMs: baseMs + 3_100,
      }).state,
      { type: 'answer', seat: 2, questionIndex: 0, choice: 1, nowMs: baseMs + 3_200 },
    ).state;
    expect(afterBoth.phase).toBe('between_rounds');
    const betweenSnapshot = buildStateEvent(afterBoth, 2, baseMs + 3_500);
    expect(duelStateEventSchema.safeParse(betweenSnapshot).success).toBe(true);
    expect(betweenSnapshot.nextRoundAt).not.toBeNull();

    const finished = applyStep(afterBoth, { type: 'leave', seat: 1, nowMs: baseMs + 3_600 }).state;
    expect(
      reduceLiveEvent(finished, { type: 'connect', seat: 1, nowMs: baseMs + 3_700 }).effects,
    ).toEqual([{ type: 'send_state', seat: 1 }]);
    expect(
      reduceLiveEvent(finished, { type: 'disconnect', seat: 2, nowMs: baseMs + 3_700 }).effects,
    ).toEqual([]);
    expect(
      reduceLiveEvent(finished, { type: 'leave', seat: 2, nowMs: baseMs + 3_700 }).error?.code,
    ).toBe('CONFLICT');

    const oppConnected = buildOpponentStatusEvent(afterBoth, 1, baseMs + 3_500);
    expect(oppConnected).toMatchObject({ seat: 1, connected: true, reconnectBy: null });
    const finishedSnapshot = buildStateEvent(finished, 2, baseMs + 3_700);
    expect(duelStateEventSchema.safeParse(finishedSnapshot).success).toBe(true);
    expect(finishedSnapshot.finished).not.toBeNull();
    expect(() => buildQuestionEvent(finished, 99, baseMs)).toThrow(
      'Invalid live duel question index: 99',
    );
  });
});
