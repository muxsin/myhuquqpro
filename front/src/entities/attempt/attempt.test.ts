import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAuthRefreshState } from '@/shared/api';
import {
  ActiveAttemptResponseSchema,
  attemptKeys,
  AttemptViewSchema,
  clearNotebookTab,
  computeRemainingSeconds,
  computeServerClockOffset,
  createAttempt,
  CreateAttemptBodySchema,
  EXAM_SECTIONS,
  finishAttempt,
  getActiveAttempt,
  getAttempt,
  getLeaderboard,
  getNotebook,
  getResults,
  isExamSection,
  leaderboardKeys,
  LeaderboardResponseSchema,
  notebookKeys,
  NotebookResponseSchema,
  parseExamSection,
  PracticeAnswerResponseSchema,
  removeWrongNotebookQuestion,
  resultsKeys,
  ResultsResponseSchema,
  saveNotebookQuestion,
  submitAttemptAnswer,
  toggleAttemptFlag,
  unsaveNotebookQuestion,
  useAttemptPositionStore,
} from './index';

const sampleAttempt = {
  id: '11111111-1111-4111-8111-111111111111',
  kind: 'practice' as const,
  mode: 'practice' as const,
  source: null,
  retryOf: null,
  topicId: 'constitution',
  timerMinutes: 30,
  status: 'active' as const,
  serverNow: '2026-12-04T12:00:00.000Z',
  startedAt: '2026-12-04T12:00:00.000Z',
  deadlineAt: '2026-12-04T12:30:00.000Z',
  finishedAt: null,
  questionCount: 1,
  correctCount: 0,
  percent: null,
  grade: null,
  coinsAwarded: 0,
  xpAwarded: 0,
  items: [
    {
      position: 0,
      questionId: 'q-1',
      topicId: 'constitution',
      topicName: { uz: 'Konstitutsiya' },
      type: 'mcq' as const,
      section: null,
      scenarioText: null,
      text: { uz: 'Savol matni' },
      options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
      answer: null,
      flagged: false,
      isSaved: true,
      answeredAt: null,
    },
  ],
};

describe('entities/attempt', () => {
  beforeEach(() => {
    resetAuthRefreshState();
    useAttemptPositionStore.getState().reset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('validates attempt, notebook, results, and leaderboard Zod schemas', () => {
    expect(AttemptViewSchema.parse(sampleAttempt)).toEqual(sampleAttempt);
    expect(ActiveAttemptResponseSchema.parse({ attempt: sampleAttempt })).toEqual({
      attempt: sampleAttempt,
    });
    expect(
      CreateAttemptBodySchema.parse({
        kind: 'practice',
        topicId: 'constitution',
        timerMinutes: 30,
      }),
    ).toEqual({ kind: 'practice', topicId: 'constitution', timerMinutes: 30 });
    expect(() => CreateAttemptBodySchema.parse({ kind: 'practice', timerMinutes: 25 })).toThrow();

    expect(
      PracticeAnswerResponseSchema.parse({
        position: 0,
        answeredAt: '2026-12-04T12:01:00.000Z',
        isCorrect: true,
        correctIndex: 1,
        displayAnswer: null,
        explanation: { uz: 'Izoh' },
      }),
    ).toBeDefined();

    expect(
      NotebookResponseSchema.parse({
        items: [],
        counts: { wrong: 2, saved: 1 },
        page: 1,
        size: 20,
      }),
    ).toEqual({ items: [], counts: { wrong: 2, saved: 1 }, page: 1, size: 20 });

    expect(
      ResultsResponseSchema.parse({
        items: [
          {
            id: sampleAttempt.id,
            kind: 'exam',
            topicId: null,
            topicName: null,
            questionCount: 45,
            correctCount: 36,
            percent: 80,
            grade: 'A',
            coinsAwarded: 40,
            xpAwarded: 40,
            startedAt: '2026-12-04T10:00:00.000Z',
            finishedAt: '2026-12-04T10:45:00.000Z',
          },
        ],
        nextCursor: null,
      }),
    ).toBeDefined();

    expect(
      LeaderboardResponseSchema.parse({
        items: [
          {
            position: 1,
            userId: 'u-1',
            name: 'Ali Valiyev',
            xp: 500,
            rank: {
              key: 'huquqshunos',
              label: 'Huquqshunos',
              icon: 'scale',
              minXp: 500,
              nextMinXp: 800,
              nextLabel: 'Yuriskonsult',
            },
            attemptsCount: 10,
            bestPercent: 92,
          },
        ],
        myPlace: null,
      }),
    ).toBeDefined();
  });

  it('calls attempt, notebook, results, and leaderboard endpoints via httpClient', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/attempts/active')) {
        return Promise.resolve(
          new Response(JSON.stringify({ attempt: sampleAttempt }), { status: 200 }),
        );
      }
      if (url.endsWith('/answers')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              saved: true,
              position: 0,
              answeredAt: '2026-12-04T12:01:00.000Z',
            }),
            { status: 200 },
          ),
        );
      }
      if (url.endsWith('/flag')) {
        return Promise.resolve(
          new Response(JSON.stringify({ position: 0, flagged: true }), { status: 200 }),
        );
      }
      if (url.includes('/me/notebook/saved/')) {
        return Promise.resolve(
          new Response(JSON.stringify({ saved: init?.method === 'PUT' }), { status: 200 }),
        );
      }
      if (url.includes('/me/notebook/wrong/')) {
        return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
      }
      if (url.includes('/me/notebook') && init?.method === 'DELETE') {
        return Promise.resolve(new Response(JSON.stringify({ cleared: 3 }), { status: 200 }));
      }
      if (url.includes('/me/notebook')) {
        return Promise.resolve(
          new Response(JSON.stringify({ items: [], counts: { wrong: 0, saved: 0 } }), {
            status: 200,
          }),
        );
      }
      if (url.includes('/me/results')) {
        return Promise.resolve(
          new Response(JSON.stringify({ items: [], nextCursor: null }), { status: 200 }),
        );
      }
      if (url.endsWith('/leaderboard')) {
        return Promise.resolve(
          new Response(JSON.stringify({ items: [], myPlace: null }), { status: 200 }),
        );
      }
      return Promise.resolve(new Response(JSON.stringify(sampleAttempt), { status: 200 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(createAttempt({ kind: 'practice', topicId: 'constitution' })).resolves.toEqual(
      sampleAttempt,
    );
    await expect(getActiveAttempt()).resolves.toEqual({ attempt: sampleAttempt });
    await expect(getAttempt(sampleAttempt.id)).resolves.toEqual(sampleAttempt);
    await expect(
      submitAttemptAnswer(sampleAttempt.id, { position: 0, answer: { selectedIndex: 1 } }),
    ).resolves.toEqual({ saved: true, position: 0, answeredAt: '2026-12-04T12:01:00.000Z' });
    await expect(toggleAttemptFlag(sampleAttempt.id, { position: 0 })).resolves.toEqual({
      position: 0,
      flagged: true,
    });
    await expect(finishAttempt(sampleAttempt.id)).resolves.toEqual(sampleAttempt);
    await expect(getNotebook('saved')).resolves.toEqual({
      items: [],
      counts: { wrong: 0, saved: 0 },
    });
    await expect(saveNotebookQuestion('q-1')).resolves.toEqual({ saved: true });
    await expect(unsaveNotebookQuestion('q-1')).resolves.toEqual({ saved: false });
    await expect(removeWrongNotebookQuestion('q-1')).resolves.toEqual({ ok: true });
    await expect(clearNotebookTab('wrong')).resolves.toEqual({ cleared: 3 });
    await expect(getResults({ cursor: 'cur-1' })).resolves.toEqual({ items: [], nextCursor: null });
    await expect(getLeaderboard()).resolves.toEqual({ items: [], myPlace: null });

    expect(attemptKeys.detail('a-1')).toEqual(['attempts', 'detail', 'a-1']);
    expect(notebookKeys.tab('wrong')).toEqual(['notebook', 'wrong']);
    expect(resultsKeys.list('c1')).toEqual(['results', 'list', 'c1']);
    expect(leaderboardKeys.top()).toEqual(['leaderboard', 'top']);
  });

  it('fast-paths empty getActiveAttempt and getLeaderboard responses and rejects malformed payloads with 502 INVALID_RESPONSE', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.endsWith('/attempts/active')) {
          return Promise.resolve(new Response(JSON.stringify({ attempt: null }), { status: 200 }));
        }
        return Promise.resolve(
          new Response(JSON.stringify({ items: [], myPlace: null }), { status: 200 }),
        );
      }),
    );

    await expect(getActiveAttempt()).resolves.toEqual({ attempt: null });
    await expect(getLeaderboard()).resolves.toEqual({ items: [], myPlace: null });

    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockImplementation(() =>
          Promise.resolve(new Response(JSON.stringify({ invalid: true }), { status: 200 })),
        ),
    );

    await expect(getActiveAttempt()).rejects.toMatchObject({
      name: 'ApiError',
      status: 502,
      code: 'INVALID_RESPONSE',
    });
    await expect(getLeaderboard()).rejects.toMatchObject({
      name: 'ApiError',
      status: 502,
      code: 'INVALID_RESPONSE',
    });
  });

  it('manages attempt question position via Zustand store', () => {
    const store = useAttemptPositionStore.getState();
    expect(store.positions).toEqual({});

    store.setPosition('a-1', 4.7);
    expect(useAttemptPositionStore.getState().positions['a-1']).toBe(4);

    store.setPosition('a-1', -2);
    expect(useAttemptPositionStore.getState().positions['a-1']).toBe(0);

    store.clearPosition('missing');
    expect(useAttemptPositionStore.getState().positions['a-1']).toBe(0);

    store.clearPosition('a-1');
    expect(useAttemptPositionStore.getState().positions['a-1']).toBeUndefined();

    store.setPosition('a-2', 3);
    expect(window.sessionStorage.getItem('mhp:attempt-positions')).toContain('"a-2":3');

    store.reset();
    expect(useAttemptPositionStore.getState().positions).toEqual({});

    window.sessionStorage.setItem(
      'mhp:attempt-positions',
      JSON.stringify({ state: { positions: { 'a-3': 7 } }, version: 0 }),
    );
    void useAttemptPositionStore.persist.rehydrate();
    expect(useAttemptPositionStore.getState().positions['a-3']).toBe(7);
  });

  it('computes server clock offset and remaining seconds cleanly', () => {
    const serverNow = '2026-12-05T10:00:10.000Z';
    const clientNowMs = new Date('2026-12-05T10:00:00.000Z').getTime();
    const offsetMs = computeServerClockOffset(serverNow, clientNowMs);
    expect(offsetMs).toBe(10_000);

    expect(computeRemainingSeconds('2026-12-05T10:05:10.000Z', offsetMs, clientNowMs)).toBe(300);
    expect(computeRemainingSeconds('2026-12-05T10:00:05.000Z', offsetMs, clientNowMs)).toBe(0);
    expect(computeServerClockOffset('invalid-date', clientNowMs)).toBe(0);
    expect(computeRemainingSeconds('invalid-date', offsetMs, clientNowMs)).toBe(0);
  });

  it('validates and parses ExamSection values', () => {
    expect(EXAM_SECTIONS).toEqual(['y1', 'y2', 'open']);
    expect(isExamSection('y1')).toBe(true);
    expect(isExamSection('y2')).toBe(true);
    expect(isExamSection('open')).toBe(true);
    expect(isExamSection('S2')).toBe(false);
    expect(isExamSection(null)).toBe(false);

    expect(parseExamSection('y2')).toBe('y2');
    expect(parseExamSection('S2')).toBeNull();
    expect(parseExamSection(undefined)).toBeNull();
  });
});
