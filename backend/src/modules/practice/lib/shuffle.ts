import { randomInt } from 'node:crypto';
import { I18N_OPTIONS_COUNT } from '../../../core/db/types.js';

export function shuffle<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    if (i === j) continue;
    const temp = result[i] as T;
    result[i] = result[j] as T;
    result[j] = temp;
  }
  return result;
}

export function shuffleOptionOrder(): number[] {
  return shuffle(Array.from({ length: I18N_OPTIONS_COUNT }, (_, index) => index));
}
