import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { PRO_CODE_ALPHABET } from '../../core/config/constants.js';
import { generateProCode, getProCodeHint, hashProCode, normalizeProCode } from './pro-code.js';

const PRO_CODE_FORMAT_RE = /^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/;

describe('pro-code helpers (unit)', () => {
  it('uses the 32-character ambiguity-free alphabet and generates XXXX-XXXX-XXXX codes', () => {
    expect(PRO_CODE_ALPHABET).toHaveLength(32);
    for (const ambiguous of ['0', '1', 'I', 'O']) {
      expect(PRO_CODE_ALPHABET).not.toContain(ambiguous);
    }

    const seen = new Set<string>();
    for (let i = 0; i < 200; i += 1) {
      const code = generateProCode();
      expect(code).toMatch(PRO_CODE_FORMAT_RE);
      seen.add(code);
    }
    expect(seen.size).toBe(200);
  });

  it('normalizes codes by trimming, uppercasing, and removing spaces and dashes', () => {
    expect(normalizeProCode('  ab23 - cd45 - ef67  ')).toBe('AB23CD45EF67');
    expect(normalizeProCode('abcd\tefgh--2345')).toBe('ABCDEFGH2345');
    expect(normalizeProCode('   ---   ')).toBe('');
    expect(normalizeProCode('')).toBe('');
  });

  it('hashes the normalized code with SHA-256 and ignores case, spaces, and dashes', () => {
    const raw = 'ab23-cd45-ef67';
    const expected = createHash('sha256').update('AB23CD45EF67', 'utf8').digest('hex');

    expect(hashProCode(raw)).toBe(expected);
    expect(hashProCode('  AB23 CD45 EF67 ')).toBe(expected);
    expect(hashProCode('ab23cd45ef67')).toBe(expected);
    expect(hashProCode(raw)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashProCode('AB23-CD45-EF68')).not.toBe(expected);
  });

  it('extracts the last 4 normalized characters as the code hint', () => {
    expect(getProCodeHint('  ab23 - cd45 - ef67  ')).toBe('EF67');
    expect(getProCodeHint('abcd2345efgh')).toBe('EFGH');
    expect(getProCodeHint('ab')).toBe('AB');
    expect(getProCodeHint('---')).toBe('');
  });
});
