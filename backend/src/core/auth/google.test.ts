import type { TokenPayload } from 'google-auth-library';
import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../http/app-error.js';
import { createGoogleVerifier, verifyGoogleIdToken } from './google.js';
import type { GoogleIdTokenClient } from './google.js';

const CLIENT_ID = 'client-123.apps.googleusercontent.com';
const NOW = new Date('2026-01-01T12:00:00Z');
const FUTURE_EXP = Math.floor(NOW.getTime() / 1000) + 300;

function basePayload(overrides: Partial<TokenPayload> = {}): TokenPayload {
  return {
    iss: 'https://accounts.google.com',
    aud: CLIENT_ID,
    sub: 'google-sub-123',
    email: 'Ali@Example.uz',
    email_verified: true,
    name: '  Ali Valiyev  ',
    iat: Math.floor(NOW.getTime() / 1000),
    exp: FUTURE_EXP,
    ...overrides,
  };
}

function fakeClient(payload: TokenPayload | undefined): GoogleIdTokenClient {
  return {
    verifyIdToken: vi.fn().mockResolvedValue({
      getPayload: () => payload,
    }),
  };
}

describe('verifyGoogleIdToken', () => {
  it.each(['https://accounts.google.com', 'accounts.google.com'])(
    'verifies a valid Google token for issuer %s',
    async (iss) => {
      const verifyIdToken = vi.fn().mockResolvedValue({
        getPayload: () => basePayload({ iss }),
      });
      const client: GoogleIdTokenClient = { verifyIdToken };
      const user = await verifyGoogleIdToken('valid-token', {
        clientId: CLIENT_ID,
        client,
        now: NOW,
      });
      expect(verifyIdToken).toHaveBeenCalledWith({
        idToken: 'valid-token',
        audience: CLIENT_ID,
      });
      expect(user).toEqual({
        sub: 'google-sub-123',
        email: 'ali@example.uz',
        name: 'Ali Valiyev',
      });
    },
  );

  it('omits name when missing or blank', async () => {
    const user = await verifyGoogleIdToken('valid-token', {
      clientId: CLIENT_ID,
      client: fakeClient(basePayload({ name: '   ' })),
      now: NOW,
    });
    expect(user).toEqual({ sub: 'google-sub-123', email: 'ali@example.uz' });
  });

  it('rejects with 503 when GOOGLE_CLIENT_ID is not configured', async () => {
    await expect(verifyGoogleIdToken('any-token', {})).rejects.toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      status: 503,
    });
  });

  it('rejects empty tokens and library verification errors', async () => {
    await expect(
      verifyGoogleIdToken('  ', { clientId: CLIENT_ID, client: fakeClient(basePayload()) }),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED', status: 401 });

    const failingClient: GoogleIdTokenClient = {
      verifyIdToken: vi.fn().mockRejectedValue(new Error('Wrong recipient')),
    };
    await expect(
      verifyGoogleIdToken('bad-token', { clientId: CLIENT_ID, client: failingClient }),
    ).rejects.toBeInstanceOf(AppError);
  });

  it('enforces exact expiration boundary', async () => {
    const expSeconds = Math.floor(NOW.getTime() / 1000) + 60;
    const client = fakeClient(basePayload({ exp: expSeconds }));

    await expect(
      verifyGoogleIdToken('tok', {
        clientId: CLIENT_ID,
        client,
        now: new Date(expSeconds * 1000 - 1),
      }),
    ).resolves.toMatchObject({ sub: 'google-sub-123' });

    await expect(
      verifyGoogleIdToken('tok', {
        clientId: CLIENT_ID,
        client,
        now: new Date(expSeconds * 1000),
      }),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED', status: 401 });
  });

  it.each([
    ['missing payload', undefined],
    ['wrong audience', basePayload({ aud: 'other-client.apps.googleusercontent.com' })],
    ['wrong issuer', basePayload({ iss: 'https://evil.example.com' })],
    ['unverified email (false)', basePayload({ email_verified: false })],
    [
      'unverified email (omitted)',
      (() => {
        const payload = basePayload();
        delete payload.email_verified;
        return payload;
      })(),
    ],
    ['missing email', basePayload({ email: '' })],
    ['missing sub', basePayload({ sub: '' })],
  ])('rejects token with %s', async (_label, payload) => {
    await expect(
      verifyGoogleIdToken('tok', {
        clientId: CLIENT_ID,
        client: fakeClient(payload),
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED', status: 401 });
  });

  it('supports reusable verifier via createGoogleVerifier', async () => {
    const client = fakeClient(basePayload());
    const verifier = createGoogleVerifier({ clientId: CLIENT_ID, client });
    await expect(verifier.verifyIdToken('tok', NOW)).resolves.toMatchObject({
      sub: 'google-sub-123',
    });
  });
});
