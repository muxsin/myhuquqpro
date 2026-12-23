import { describe, expect, it } from 'vitest';
import { selectEvenlyByTopic, selectUnseenFirst } from './select-questions.js';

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

describe('selectEvenlyByTopic', () => {
  const RUNS = 50;

  const topicPool = (topicId: string | null, size: number) =>
    Array.from({ length: size }, (_, i) => ({ id: `${topicId ?? 'none'}_${i + 1}`, topicId }));

  const manyTopics = (topicCount: number, size: number) =>
    Array.from({ length: topicCount }, (_, i) => topicPool(`t${i + 1}`, size)).flat();

  function countByTopic(pool: readonly { id: string; topicId: string | null }[], ids: string[]) {
    const topicById = new Map(pool.map((item) => [item.id, item.topicId]));
    const counts = new Map<string | null, number>();
    for (const id of ids) {
      const topicId = topicById.get(id) ?? null;
      counts.set(topicId, (counts.get(topicId) ?? 0) + 1);
    }
    return counts;
  }

  it('draws 2 from each of 12 topics and the 25th from any topic', () => {
    const pool = manyTopics(12, 72);
    for (let run = 0; run < RUNS; run += 1) {
      const picked = selectEvenlyByTopic(pool, [], 25);
      expect(new Set(picked).size).toBe(25);
      const counts = [...countByTopic(pool, picked).values()].sort();
      expect(counts).toEqual([...Array.from({ length: 11 }, () => 2), 3]);
    }
  });

  it('tops up short topics from the others', () => {
    const pool = [...manyTopics(10, 20), ...topicPool('short', 1), ...topicPool('pair', 2)];
    for (let run = 0; run < RUNS; run += 1) {
      const picked = selectEvenlyByTopic(pool, [], 25);
      expect(new Set(picked).size).toBe(25);
      const counts = countByTopic(pool, picked);
      expect(counts.size).toBe(12);
      expect(counts.get('short')).toBe(1);
      expect(counts.get('pair')).toBe(2);
      for (let i = 1; i <= 10; i += 1) {
        expect(counts.get(`t${i}`)).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('returns the whole pool without duplicates when it is smaller than count', () => {
    const pool = [...topicPool('a', 6), ...topicPool('b', 1), ...topicPool('a', 6)];
    const picked = selectEvenlyByTopic(pool, ['a_1'], 25);
    expect(picked).toHaveLength(7);
    expect(new Set(picked)).toEqual(new Set(pool.map((item) => item.id)));
    expect(selectEvenlyByTopic([], [], 25)).toEqual([]);
    expect(selectEvenlyByTopic(pool, [], 0)).toEqual([]);
    expect(selectEvenlyByTopic(pool, [], Number.NaN)).toEqual([]);
  });

  it('prefers unseen within a topic but keeps a fully seen topic covered', () => {
    const pool = manyTopics(12, 10);
    const freshIds = ['t2_4', 't2_9'];
    const seen = pool
      .filter((item) => item.topicId === 't1' || item.topicId === 't2')
      .map((item) => item.id)
      .filter((id) => !freshIds.includes(id));
    for (let run = 0; run < RUNS; run += 1) {
      const picked = selectEvenlyByTopic(pool, seen, 25);
      const counts = countByTopic(pool, picked);
      expect(picked).toHaveLength(25);
      expect(counts.get('t1')).toBe(2);
      expect(picked.filter((id) => id.startsWith('t2_')).sort()).toEqual(freshIds);
    }
  });

  it('fills from any topic, unseen first, when there are more topics than count', () => {
    const pool = manyTopics(30, 1);
    const seen = pool.slice(0, 10).map((item) => item.id);
    const picked = selectEvenlyByTopic(pool, seen, 25);
    expect(new Set(picked).size).toBe(25);
    expect(picked.filter((id) => !seen.includes(id))).toHaveLength(20);
  });

  it('uses questions without a topic only as fill', () => {
    const pool = [...topicPool('a', 3), ...topicPool(null, 5)];
    const picked = selectEvenlyByTopic(pool, [], 6);
    expect(new Set(picked).size).toBe(6);
    expect(countByTopic(pool, picked).get('a')).toBe(3);
    expect(selectEvenlyByTopic(topicPool(null, 5), [], 3)).toHaveLength(3);
  });

  it('does not group the result by topic and can start with any topic', () => {
    const pool = manyTopics(5, 5);
    const topicOf = (id: string | undefined) => id?.split('_')[0];
    const orders = Array.from({ length: 200 }, () => selectEvenlyByTopic(pool, [], 25));
    expect(new Set(orders.map((ids) => topicOf(ids[0]))).size).toBe(5);
    expect(new Set(orders.map((ids) => topicOf(ids[24]))).size).toBe(5);
    const grouped = orders.filter(
      (ids) => ids.filter((id, i) => i > 0 && topicOf(id) !== topicOf(ids[i - 1])).length === 4,
    );
    expect(grouped).toHaveLength(0);
  });
});
