import { describe, expect, it } from 'vitest';
import {
  CreateDuelResponseSchema,
  DuelAnswerPayloadSchema,
  DuelCountdownEventSchema,
  DuelErrorEventSchema,
  DuelFinishedEventSchema,
  DuelJoinPayloadSchema,
  DuelLobbyEventSchema,
  DuelOpponentStatusEventSchema,
  DuelProgressEventSchema,
  DuelQuestionEventSchema,
  DuelStateEventSchema,
  JoinDuelResponseSchema,
  LIVE_CLIENT_EVENTS,
  LIVE_SERVER_EVENTS,
  SocketAckSchema,
} from './index';

const sampleText = { uz: 'Savol matni', ru: 'Текст вопроса', en: 'Question text' };
const sampleOptions = [
  { uz: 'A varianti' },
  { uz: 'B varianti' },
  { uz: 'C varianti' },
  { uz: 'D varianti' },
];

describe('entities/duel/live-events', () => {
  it('supports nullable attemptId for live duels in REST create/join responses', () => {
    expect(
      CreateDuelResponseSchema.safeParse({ slug: 'LiveSlug12', attemptId: null }).success,
    ).toBe(true);
    expect(JoinDuelResponseSchema.safeParse({ slug: 'LiveSlug12', attemptId: null }).success).toBe(
      true,
    );
  });

  it('defines client and server event names and validates client payloads', () => {
    expect(LIVE_CLIENT_EVENTS.JOIN).toBe('duel:join');
    expect(LIVE_SERVER_EVENTS.QUESTION).toBe('duel:question');

    expect(DuelJoinPayloadSchema.safeParse({ slug: 'LiveSlug12' }).success).toBe(true);
    expect(DuelJoinPayloadSchema.safeParse({ slug: 'bad', extra: true }).success).toBe(false);

    expect(DuelAnswerPayloadSchema.safeParse({ questionIndex: 0, choice: 3 }).success).toBe(true);
    expect(DuelAnswerPayloadSchema.safeParse({ questionIndex: 25, choice: 0 }).success).toBe(false);
    expect(DuelAnswerPayloadSchema.safeParse({ questionIndex: 0, choice: 4 }).success).toBe(false);
  });

  it('validates all server events and rejects malformed or unexpected fields', () => {
    expect(
      DuelLobbyEventSchema.safeParse({
        slug: 'LiveSlug12',
        mySeat: 1,
        expiresAt: '2026-12-09T10:15:00.000Z',
        serverNow: '2026-12-09T10:00:00.000Z',
        seats: [{ seat: 1, name: 'Ali', ready: false, connected: true }],
      }).success,
    ).toBe(true);

    expect(
      DuelCountdownEventSchema.safeParse({
        slug: 'LiveSlug12',
        startsAt: '2026-12-09T10:00:03.000Z',
        serverNow: '2026-12-09T10:00:00.000Z',
      }).success,
    ).toBe(true);

    const questionPayload = {
      slug: 'LiveSlug12',
      index: 0,
      total: 25,
      topicName: { uz: 'Konstitutsiya' },
      scenarioText: null,
      text: sampleText,
      options: sampleOptions,
      endsAt: '2026-12-09T10:00:33.000Z',
      serverNow: '2026-12-09T10:00:03.000Z',
    };
    expect(DuelQuestionEventSchema.safeParse(questionPayload).success).toBe(true);
    expect(DuelQuestionEventSchema.safeParse({ ...questionPayload, correctIndex: 1 }).success).toBe(
      false,
    );

    expect(
      DuelProgressEventSchema.safeParse({
        slug: 'LiveSlug12',
        questionIndex: 0,
        roundClosed: true,
        seats: [
          {
            seat: 1,
            name: 'Ali',
            answeredCount: 1,
            score: 1,
            answeredThisRound: true,
            connected: true,
          },
        ],
      }).success,
    ).toBe(true);

    expect(
      DuelOpponentStatusEventSchema.safeParse({
        slug: 'LiveSlug12',
        seat: 2,
        connected: false,
        reconnectBy: '2026-12-09T10:01:00.000Z',
        serverNow: '2026-12-09T10:00:30.000Z',
      }).success,
    ).toBe(true);

    const finishedPayload = {
      slug: 'LiveSlug12',
      status: 'finished',
      reason: 'completed',
      winnerSeat: 1,
      forfeitSeat: null,
      finishedAt: '2026-12-09T10:12:00.000Z',
      myAttemptId: '11111111-1111-4111-8111-111111111111',
      seats: [
        { seat: 1, name: 'Ali', correctCount: 20, durationMs: 180_000, result: 'win' },
        { seat: 2, name: 'Vali', correctCount: 18, durationMs: 210_000, result: 'lose' },
      ],
    };
    expect(DuelFinishedEventSchema.safeParse(finishedPayload).success).toBe(true);

    expect(
      DuelStateEventSchema.safeParse({
        slug: 'LiveSlug12',
        phase: 'question',
        mySeat: 1,
        total: 25,
        questionIndex: 0,
        question: questionPayload,
        myChoice: 2,
        startsAt: null,
        nextRoundAt: null,
        expiresAt: '2026-12-09T10:15:00.000Z',
        serverNow: '2026-12-09T10:00:10.000Z',
        seats: [
          {
            seat: 1,
            name: 'Ali',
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
      DuelErrorEventSchema.safeParse({ code: 'RATE_LIMITED', message: 'Too fast' }).success,
    ).toBe(true);
    expect(SocketAckSchema.safeParse({ ok: true }).success).toBe(true);
    expect(
      SocketAckSchema.safeParse({
        ok: false,
        error: { code: 'FORBIDDEN', message: 'Not seated' },
      }).success,
    ).toBe(true);
  });
});
