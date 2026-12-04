import { SignJWT, decodeJwt, decodeProtectedHeader } from 'jose';
import { describe, expect, it } from 'vitest';
import { AppError } from '../http/app-error.js';
import { generateOpaqueToken, hashToken, signAccessToken, verifyAccessToken } from './tokens.js';

const SECRET = 'test-access-secret-at-least-32-chars!!';
const OTHER_SECRET = 'other-access-secret-at-least-32-chars!';

describe('access tokens', () => {
  it('signs and verifies an HS256 JWT with sub, role and 15m default ttl', async () => {
    const now = new Date('2026-01-01T00:00:00Z');
    const token = await signAccessToken(
      { sub: 'user-123', role: 'admin' },
      { secret: SECRET, now },
    );

    expect(decodeProtectedHeader(token)).toMatchObject({ alg: 'HS256', typ: 'JWT' });
    const raw = decodeJwt(token);
    expect(raw.sub).toBe('user-123');
    expect(raw['role']).toBe('admin');
    expect(raw.exp! - raw.iat!).toBe(15 * 60);

    const verified = await verifyAccessToken(token, { secret: SECRET, currentDate: now });
    expect(verified).toEqual({ sub: 'user-123', role: 'admin' });
  });

  it('enforces exact expiration boundary', async () => {
    const issuedAt = new Date('2026-01-01T00:00:00Z');
    const token = await signAccessToken(
      { sub: 'user-1', role: 'user' },
      { secret: SECRET, ttlMinutes: 15, now: issuedAt },
    );

    const oneSecondBefore = new Date(issuedAt.getTime() + 14 * 60_000 + 59_000);
    await expect(
      verifyAccessToken(token, { secret: SECRET, currentDate: oneSecondBefore }),
    ).resolves.toEqual({ sub: 'user-1', role: 'user' });

    const exactExpiry = new Date(issuedAt.getTime() + 15 * 60_000);
    await expect(
      verifyAccessToken(token, { secret: SECRET, currentDate: exactExpiry }),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED', status: 401 });
  });

  it('rejects tokens signed with a different secret, wrong algorithm, or missing claims', async () => {
    const now = new Date('2026-01-01T00:00:00Z');
    const token = await signAccessToken({ sub: 'u1', role: 'user' }, { secret: SECRET, now });
    await expect(
      verifyAccessToken(token, { secret: OTHER_SECRET, currentDate: now }),
    ).rejects.toBeInstanceOf(AppError);

    await expect(verifyAccessToken('not-a-jwt', { secret: SECRET })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
      status: 401,
    });

    const key = new TextEncoder().encode(SECRET);
    const hs384Token = await new SignJWT({ role: 'user' })
      .setProtectedHeader({ alg: 'HS384' })
      .setSubject('u1')
      .setIssuedAt(0)
      .setExpirationTime(900)
      .sign(key);
    await expect(
      verifyAccessToken(hs384Token, { secret: SECRET, currentDate: new Date(0) }),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });

    const badRoleToken = await new SignJWT({ role: 'superadmin' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('u1')
      .setIssuedAt(0)
      .setExpirationTime(900)
      .sign(key);
    await expect(
      verifyAccessToken(badRoleToken, { secret: SECRET, currentDate: new Date(0) }),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });

    const emptySubToken = await new SignJWT({ role: 'user' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('')
      .setIssuedAt(0)
      .setExpirationTime(900)
      .sign(key);
    await expect(
      verifyAccessToken(emptySubToken, { secret: SECRET, currentDate: new Date(0) }),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('rejects short secrets synchronously on sign and verify', async () => {
    await expect(signAccessToken({ sub: 'u1', role: 'user' }, { secret: 'short' })).rejects.toThrow(
      '32',
    );
    await expect(verifyAccessToken('a.b.c', { secret: 'short' })).rejects.toThrow('32');
  });
});

describe('opaque tokens and hashing', () => {
  it('generates 32-byte base64url random tokens', () => {
    const a = generateOpaqueToken();
    const b = generateOpaqueToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(b).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a).not.toBe(b);
  });

  it('hashes tokens deterministically with SHA-256 hex', () => {
    const token = generateOpaqueToken();
    const digest = hashToken(token);
    expect(digest).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).toBe(digest);
    expect(hashToken(`${token}x`)).not.toBe(digest);
  });
});
