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
