import { createHash, randomInt } from 'node:crypto';
import {
  PRO_CODE_ALPHABET,
  PRO_CODE_GROUPS,
  PRO_CODE_GROUP_LENGTH,
  PRO_CODE_HINT_LENGTH,
} from '../../core/config/constants.js';

function generateGroup(): string {
  let group = '';
  for (let i = 0; i < PRO_CODE_GROUP_LENGTH; i += 1) {
    group += PRO_CODE_ALPHABET[randomInt(PRO_CODE_ALPHABET.length)] ?? '';
  }
  return group;
}

export function generateProCode(): string {
  const groups: string[] = [];
  for (let i = 0; i < PRO_CODE_GROUPS; i += 1) {
    groups.push(generateGroup());
  }
  return groups.join('-');
}

export function normalizeProCode(code: string): string {
  return code
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '');
}

export function hashProCode(code: string): string {
  return createHash('sha256').update(normalizeProCode(code), 'utf8').digest('hex');
}

export function getProCodeHint(code: string): string {
  return normalizeProCode(code).slice(-PRO_CODE_HINT_LENGTH);
}
