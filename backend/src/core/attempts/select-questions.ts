import { shuffle } from './shuffle.js';

export function selectUnseenFirst(
  poolIds: readonly string[],
  seenIds: Iterable<string>,
  count: number,
): string[] {
  if (!Number.isFinite(count) || count <= 0) return [];
  const limit = Math.floor(count);
  const seenSet = seenIds instanceof Set ? seenIds : new Set(seenIds);
  const visited = new Set<string>();
  const unseen: string[] = [];
  const seen: string[] = [];

  for (const id of poolIds) {
    if (visited.has(id)) continue;
    visited.add(id);
    if (seenSet.has(id)) {
      seen.push(id);
    } else {
      unseen.push(id);
    }
  }

  const shuffledUnseen = shuffle(unseen);
  if (shuffledUnseen.length >= limit) {
    return shuffledUnseen.slice(0, limit);
  }
  const remaining = limit - shuffledUnseen.length;
  return [...shuffledUnseen, ...shuffle(seen).slice(0, remaining)];
}

export function selectEvenlyByTopic(
  pool: readonly { id: string; topicId: string | null }[],
  seenIds: Iterable<string>,
  count: number,
): string[] {
  if (!Number.isFinite(count) || count <= 0) return [];
  const limit = Math.floor(count);
  const seenSet = new Set(seenIds);
  const idsByTopic = new Map<string, string[]>();

  for (const { id, topicId } of pool) {
    if (topicId === null) continue;
    const ids = idsByTopic.get(topicId);
    if (ids) {
      ids.push(id);
    } else {
      idsByTopic.set(topicId, [id]);
    }
  }

  const perTopic = idsByTopic.size === 0 ? 0 : Math.floor(limit / idsByTopic.size);
  const picked = new Set(
    [...idsByTopic.values()].flatMap((ids) => selectUnseenFirst(ids, seenSet, perTopic)),
  );
  const rest = pool.map((item) => item.id).filter((id) => !picked.has(id));
  return shuffle([...picked, ...selectUnseenFirst(rest, seenSet, limit - picked.size)]);
}
