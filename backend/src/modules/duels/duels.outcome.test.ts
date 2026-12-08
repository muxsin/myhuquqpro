import { describe, expect, it } from 'vitest';
import { computeDuelDurationMs, resolveDuelOutcome } from './duels.outcome.js';
import type { DuelOutcome } from './duels.outcome.js';

describe('resolveDuelOutcome', () => {
  const p1 = 'user-1';
  const p2 = 'user-2';

  const cases: readonly {
    name: string;
    seat1: { correctCount: number; durationMs: number };
    seat2: { correctCount: number; durationMs: number };
    expected: DuelOutcome;
  }[] = [
    {
      name: '20 vs 18 -> seat 1 wins regardless of slower time',
      seat1: { correctCount: 20, durationMs: 400_000 },
      seat2: { correctCount: 18, durationMs: 100_000 },
      expected: { seat1Result: 'win', seat2Result: 'lose', winnerId: p1 },
    },
    {
      name: '18 vs 20 -> seat 2 wins regardless of slower time',
      seat1: { correctCount: 18, durationMs: 90_000 },
      seat2: { correctCount: 20, durationMs: 350_000 },
      expected: { seat1Result: 'lose', seat2Result: 'win', winnerId: p2 },
    },
    {
      name: '20 / 300 000 ms vs 20 / 280 000 ms -> seat 2 wins on tie-break',
      seat1: { correctCount: 20, durationMs: 300_000 },
      seat2: { correctCount: 20, durationMs: 280_000 },
      expected: { seat1Result: 'lose', seat2Result: 'win', winnerId: p2 },
    },
    {
      name: '20 / 280 000 ms vs 20 / 300 000 ms -> seat 1 wins on tie-break',
      seat1: { correctCount: 20, durationMs: 280_000 },
      seat2: { correctCount: 20, durationMs: 300_000 },
      expected: { seat1Result: 'win', seat2Result: 'lose', winnerId: p1 },
    },
    {
      name: 'equal score and equal duration -> draw',
      seat1: { correctCount: 20, durationMs: 280_000 },
      seat2: { correctCount: 20, durationMs: 280_000 },
      expected: { seat1Result: 'draw', seat2Result: 'draw', winnerId: null },
    },
    {
      name: '0 vs 0 with equal 0 ms -> draw',
      seat1: { correctCount: 0, durationMs: 0 },
      seat2: { correctCount: 0, durationMs: 0 },
      expected: { seat1Result: 'draw', seat2Result: 'draw', winnerId: null },
    },
  ];

  it.each(cases)('$name', ({ seat1, seat2, expected }) => {
    expect(resolveDuelOutcome({ userId: p1, ...seat1 }, { userId: p2, ...seat2 })).toEqual(
      expected,
    );
  });
});

describe('computeDuelDurationMs', () => {
  it('computes elapsed ms clamped between 0 and max int32', () => {
    const start = new Date('2026-12-08T10:00:00.000Z');
    const end = new Date('2026-12-08T10:04:40.000Z');
    expect(computeDuelDurationMs(start, end)).toBe(280_000);
    expect(computeDuelDurationMs(end, start)).toBe(0);
    expect(computeDuelDurationMs(start, new Date(start.getTime() + 30 * 86_400_000))).toBe(
      2_147_483_647,
    );
  });
});
