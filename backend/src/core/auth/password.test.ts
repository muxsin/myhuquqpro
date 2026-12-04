import argon2 from 'argon2';
import { describe, expect, it } from 'vitest';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '../config/constants.js';
import { AppError } from '../http/app-error.js';
import { hashPassword, verifyPassword } from './password.js';

describe('password hashing', () => {
  it('hashes with argon2id and verifies the matching password', async () => {
    const hash = await hashPassword('correct-horse-battery');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    await expect(verifyPassword(hash, 'correct-horse-battery')).resolves.toBe(true);
  });

  it('produces a unique salt per hash', async () => {
    const a = await hashPassword('same-password-123');
    const b = await hashPassword('same-password-123');
    expect(a).not.toBe(b);
  });

  it('accepts exact min and max password lengths', async () => {
    const min = 'a'.repeat(PASSWORD_MIN_LENGTH);
    const max = 'b'.repeat(PASSWORD_MAX_LENGTH);
    const minHash = await hashPassword(min);
    const maxHash = await hashPassword(max);
    await expect(verifyPassword(minHash, min)).resolves.toBe(true);
    await expect(verifyPassword(maxHash, max)).resolves.toBe(true);
  });

  it('rejects passwords shorter than 8 or longer than 128 chars on hash', async () => {
    await expect(hashPassword('1234567')).rejects.toThrow(AppError);
    await expect(hashPassword('x'.repeat(PASSWORD_MAX_LENGTH + 1))).rejects.toThrow(AppError);
  });

  it('returns false for wrong password, malformed hash, empty values, or non-argon2id hashes', async () => {
    const hash = await hashPassword('valid-password');
    await expect(verifyPassword(hash, 'wrong-password')).resolves.toBe(false);
    await expect(verifyPassword(hash, '')).resolves.toBe(false);
    await expect(verifyPassword('', 'valid-password')).resolves.toBe(false);
    await expect(verifyPassword('not-a-hash', 'valid-password')).resolves.toBe(false);
    await expect(verifyPassword(hash, 'x'.repeat(PASSWORD_MAX_LENGTH + 1))).resolves.toBe(false);

    const argon2iHash = await argon2.hash('valid-password', { type: argon2.argon2i });
    await expect(verifyPassword(argon2iHash, 'valid-password')).resolves.toBe(false);

    await expect(
      verifyPassword('$argon2id$v=19$m=65536,t=3,p=4$bad', 'valid-password'),
    ).resolves.toBe(false);
  });
});
