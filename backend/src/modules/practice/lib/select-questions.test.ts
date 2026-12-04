import { describe, expect, it } from 'vitest';
import { selectUnseenFirst } from './select-questions.js';

describe('selectUnseenFirst', () => {
  it('picks all 12 unseen questions before filling the remaining 13 from 60 seen of 72', () => {
    const pool = Array.from({ length: 72 }, (_, i) => `q_${i + 1}`);
    const seen = new Set(pool.slice(0, 60));
    const unseen = new Set(pool.slice(60));

    const picked = selectUnseenFirst(pool, seen, 25);

    expect(picked).toHaveLength(25);
    expect(new Set(picked).size).toBe(25);
    for (const id of unseen) {
      expect(picked).toContain(id);
    }
    const pickedFromSeen = picked.filter((id) => seen.has(id));
    expect(pickedFromSeen).toHaveLength(13);
  });

  it('picks only from unseen when there are at least count unseen questions', () => {
    const pool = Array.from({ length: 72 }, (_, i) => `q_${i + 1}`);
    const seen = pool.slice(0, 20);

    const picked = selectUnseenFirst(pool, seen, 25);

    expect(picked).toHaveLength(25);
    expect(new Set(picked).size).toBe(25);
    expect(picked.every((id) => !seen.includes(id))).toBe(true);
  });

  it('deduplicates poolIds, ignores seenIds outside pool, and handles pool smaller than count', () => {
    const pool = ['q1', 'q1', 'q2', 'q3', 'q2'];
    const picked = selectUnseenFirst(pool, ['q2', 'outside'], 10);

    expect(picked).toHaveLength(3);
    expect(new Set(picked)).toEqual(new Set(['q1', 'q2', 'q3']));
    expect(picked[2]).toBe('q2');
  });

  it('returns empty array when pool is empty or count is non-positive', () => {
    expect(selectUnseenFirst([], ['q1'], 25)).toEqual([]);
    expect(selectUnseenFirst(['q1', 'q2'], [], 0)).toEqual([]);
    expect(selectUnseenFirst(['q1', 'q2'], [], -5)).toEqual([]);
    expect(selectUnseenFirst(['q1', 'q2'], [], Number.NaN)).toEqual([]);
  });
});
