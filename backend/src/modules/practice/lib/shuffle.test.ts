import { describe, expect, it, vi } from 'vitest';
import { shuffle, shuffleOptionOrder } from './shuffle.js';

describe('shuffle', () => {
  it('returns a new shuffled array without mutating the input and never calls Math.random', () => {
    const mathRandomSpy = vi.spyOn(Math, 'random');
    const original = [1, 2, 3, 4, 5, 6, 7, 8];
    const snapshot = [...original];

    const shuffled = shuffle(original);

    expect(original).toEqual(snapshot);
    expect(shuffled).not.toBe(original);
    expect([...shuffled].sort((a, b) => a - b)).toEqual(snapshot);
    expect(mathRandomSpy).not.toHaveBeenCalled();
  });

  it('handles empty and single-element arrays', () => {
    expect(shuffle([])).toEqual([]);
    const single = ['only'];
    const result = shuffle(single);
    expect(result).toEqual(['only']);
    expect(result).not.toBe(single);
  });
});

describe('shuffleOptionOrder', () => {
  it('returns a valid permutation of [0, 1, 2, 3] with 20-30% distribution across 1,000 runs', () => {
    const runs = 1_000;
    const counts: number[][] = Array.from({ length: 4 }, () => [0, 0, 0, 0]);

    for (let run = 0; run < runs; run += 1) {
      const order = shuffleOptionOrder();
      expect([...order].sort((a, b) => a - b)).toEqual([0, 1, 2, 3]);
      for (let slot = 0; slot < 4; slot += 1) {
        const option = order[slot]!;
        counts[option]![slot]! += 1;
      }
    }

    for (let option = 0; option < 4; option += 1) {
      for (let slot = 0; slot < 4; slot += 1) {
        const ratio = counts[option]![slot]! / runs;
        expect(ratio).toBeGreaterThanOrEqual(0.2);
        expect(ratio).toBeLessThanOrEqual(0.3);
      }
    }
  });
});
