import { describe, expect, it } from 'vitest';
import {
  LIVE_CLIENT_EVENTS,
  LIVE_SERVER_EVENTS,
  duelAnswerPayloadSchema,
  duelCountdownEventSchema,
  duelErrorEventSchema,
  duelFinishedEventSchema,
  duelJoinPayloadSchema,
  duelLeavePayloadSchema,
  duelLobbyEventSchema,
  duelOpponentStatusEventSchema,
  duelProgressEventSchema,
  duelQuestionEventSchema,
  duelReadyPayloadSchema,
  duelStateEventSchema,
  socketAckSchema,
} from './live.events.js';

const NOW_ISO = '2026-06-01T12:00:00.000Z';

function makeOptions() {
  return [{ uz: 'A', ru: 'А', en: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }] as const;
}

describe('live client event schemas', () => {
  it('defines expected event names', () => {
    expect(LIVE_CLIENT_EVENTS).toEqual({
      JOIN: 'duel:join',
      READY: 'duel:ready',
      ANSWER: 'duel:answer',
      LEAVE: 'duel:leave',
    });
    expect(LIVE_SERVER_EVENTS).toEqual({
      LOBBY: 'duel:lobby',
      COUNTDOWN: 'duel:countdown',
      QUESTION: 'duel:question',
      PROGRESS: 'duel:progress',
      OPPONENT_STATUS: 'duel:opponent-status',
      STATE: 'duel:state',
      FINISHED: 'duel:finished',
      ERROR: 'duel:error',
    });
  });

  it('validates duel:join strictly', () => {
    expect(duelJoinPayloadSchema.parse({ slug: '  AbCd2345Xy  ' })).toEqual({ slug: 'AbCd2345Xy' });
    expect(duelJoinPayloadSchema.safeParse({ slug: 'abc' }).success).toBe(false);
    expect(duelJoinPayloadSchema.safeParse({ slug: 'bad!slug' }).success).toBe(false);
    expect(duelJoinPayloadSchema.safeParse({ slug: 'AbCd2345Xy', extra: 1 }).success).toBe(false);
    expect(duelJoinPayloadSchema.safeParse({}).success).toBe(false);
  });

  it('validates duel:ready and duel:leave as optional strict empty objects', () => {
    for (const schema of [duelReadyPayloadSchema, duelLeavePayloadSchema]) {
      expect(schema.safeParse(undefined).success).toBe(true);
      expect(schema.safeParse({}).success).toBe(true);
      expect(schema.safeParse({ extra: true }).success).toBe(false);
      expect(schema.safeParse(null).success).toBe(false);
      expect(schema.safeParse('ready').success).toBe(false);
    }
  });

  it('validates duel:answer strictly within 0..24 and 0..3', () => {
    expect(duelAnswerPayloadSchema.parse({ questionIndex: 0, choice: 0 })).toEqual({
      questionIndex: 0,
      choice: 0,
    });
    expect(duelAnswerPayloadSchema.parse({ questionIndex: 24, choice: 3 })).toEqual({
      questionIndex: 24,
      choice: 3,
    });

    expect(duelAnswerPayloadSchema.safeParse({ questionIndex: -1, choice: 0 }).success).toBe(false);
    expect(duelAnswerPayloadSchema.safeParse({ questionIndex: 25, choice: 0 }).success).toBe(false);
    expect(duelAnswerPayloadSchema.safeParse({ questionIndex: 1.5, choice: 0 }).success).toBe(
      false,
    );
    expect(duelAnswerPayloadSchema.safeParse({ questionIndex: 0, choice: -1 }).success).toBe(false);
    expect(duelAnswerPayloadSchema.safeParse({ questionIndex: 0, choice: 4 }).success).toBe(false);
    expect(
      duelAnswerPayloadSchema.safeParse({ questionIndex: 0, choice: 1, extra: 'x' }).success,
    ).toBe(false);
  });
});

describe('live server event schemas', () => {
  it('validates all server event shapes and ack payloads', () => {
    expect(
      duelLobbyEventSchema.safeParse({
        slug: 'AbCd2345Xy',
        mySeat: 1,
        expiresAt: NOW_ISO,
        serverNow: NOW_ISO,
        seats: [
          { seat: 1, name: 'Player 1', ready: true, connected: true },
          { seat: 2, name: 'Player 2', ready: false, connected: true },
        ],
      }).success,
    ).toBe(true);

    expect(
      duelCountdownEventSchema.safeParse({
        slug: 'AbCd2345Xy',
        startsAt: NOW_ISO,
        serverNow: NOW_ISO,
      }).success,
    ).toBe(true);

    const validQuestion = {
      slug: 'AbCd2345Xy',
      index: 0,
      total: 25,
      topicName: { uz: 'Konstitutsiya' },
      scenarioText: null,
      text: { uz: 'Savol matni' },
      options: makeOptions(),
      endsAt: NOW_ISO,
      serverNow: NOW_ISO,
    };
    expect(duelQuestionEventSchema.safeParse(validQuestion).success).toBe(true);

    expect(duelQuestionEventSchema.safeParse({ ...validQuestion, correctIndex: 0 }).success).toBe(
      false,
    );
    expect(
      duelQuestionEventSchema.safeParse({ ...validQuestion, explanation: { uz: 'Izoh' } }).success,
    ).toBe(false);
    expect(
      duelQuestionEventSchema.safeParse({ ...validQuestion, options: [{ uz: 'A' }, { uz: 'B' }] })
        .success,
    ).toBe(false);

    expect(
      duelProgressEventSchema.safeParse({
        slug: 'AbCd2345Xy',
        questionIndex: 0,
        roundClosed: false,
        seats: [
          {
            seat: 1,
            name: 'Player 1',
            answeredCount: 1,
            score: 1,
            answeredThisRound: true,
            connected: true,
          },
          {
            seat: 2,
            name: 'Player 2',
            answeredCount: 0,
            score: 0,
            answeredThisRound: false,
            connected: true,
          },
        ],
      }).success,
    ).toBe(true);

    expect(
      duelOpponentStatusEventSchema.safeParse({
        slug: 'AbCd2345Xy',
        seat: 2,
        connected: false,
        reconnectBy: NOW_ISO,
        serverNow: NOW_ISO,
      }).success,
    ).toBe(true);

    const validFinished = {
      slug: 'AbCd2345Xy',
      status: 'finished' as const,
      reason: 'completed' as const,
      winnerSeat: 1 as const,
      forfeitSeat: null,
      finishedAt: NOW_ISO,
      myAttemptId: '11111111-1111-4111-8111-111111111111',
      seats: [
        {
          seat: 1 as const,
          name: 'Player 1',
          correctCount: 20,
          durationMs: 120_000,
          result: 'win' as const,
        },
        {
          seat: 2 as const,
          name: 'Player 2',
          correctCount: 18,
          durationMs: 140_000,
          result: 'lose' as const,
        },
      ],
    };
    expect(duelFinishedEventSchema.safeParse(validFinished).success).toBe(true);

    expect(
      duelStateEventSchema.safeParse({
        slug: 'AbCd2345Xy',
        phase: 'question',
        mySeat: 1,
        total: 25,
        questionIndex: 0,
        question: validQuestion,
        myChoice: 2,
        startsAt: null,
        nextRoundAt: null,
        expiresAt: NOW_ISO,
        serverNow: NOW_ISO,
        seats: [
          {
            seat: 1,
            name: 'Player 1',
            ready: true,
            connected: true,
            reconnectBy: null,
            answeredCount: 1,
            score: 1,
            answeredThisRound: true,
          },
        ],
        finished: null,
      }).success,
    ).toBe(true);

    expect(
      duelErrorEventSchema.safeParse({ code: 'RATE_LIMITED', message: 'Slow down' }).success,
    ).toBe(true);
    expect(socketAckSchema.safeParse({ ok: true }).success).toBe(true);
    expect(
      socketAckSchema.safeParse({
        ok: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid' },
      }).success,
    ).toBe(true);
    expect(socketAckSchema.safeParse({ ok: false }).success).toBe(false);
  });
});
