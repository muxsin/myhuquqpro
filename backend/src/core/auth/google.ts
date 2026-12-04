import { OAuth2Client } from 'google-auth-library';
import type { TokenPayload } from 'google-auth-library';
import { GOOGLE_ISSUERS } from '../config/constants.js';
import { AppError } from '../http/app-error.js';

export type GoogleUser = {
  sub: string;
  email: string;
  name?: string;
};

export type GoogleIdTokenClient = {
  verifyIdToken(options: {
    idToken: string;
    audience: string;
  }): Promise<{ getPayload(): TokenPayload | undefined }>;
};

export type GoogleVerifyOptions = {
  clientId?: string | undefined;
  client?: GoogleIdTokenClient | undefined;
  now?: Date | undefined;
};

export type GoogleVerifier = {
  verifyIdToken: (idToken: string, now?: Date) => Promise<GoogleUser>;
};

function assertValidPayload(
  payload: TokenPayload | undefined,
  clientId: string,
  now: Date,
): GoogleUser {
  if (!payload) {
    throw new AppError('UNAUTHORIZED', 'Invalid Google ID token');
  }
  if (payload.aud !== clientId) {
    throw new AppError('UNAUTHORIZED', 'Invalid Google ID token');
  }
  if (!GOOGLE_ISSUERS.includes(payload.iss)) {
    throw new AppError('UNAUTHORIZED', 'Invalid Google ID token');
  }
  if (!Number.isFinite(payload.exp) || payload.exp * 1000 <= now.getTime()) {
    throw new AppError('UNAUTHORIZED', 'Invalid Google ID token');
  }
  if (payload.email_verified !== true) {
    throw new AppError('UNAUTHORIZED', 'Invalid Google ID token');
  }
  if (typeof payload.sub !== 'string' || payload.sub.trim().length === 0) {
    throw new AppError('UNAUTHORIZED', 'Invalid Google ID token');
  }
  if (typeof payload.email !== 'string' || payload.email.trim().length === 0) {
    throw new AppError('UNAUTHORIZED', 'Invalid Google ID token');
  }

  const name = typeof payload.name === 'string' ? payload.name.trim() : '';
  const user: GoogleUser = {
    sub: payload.sub,
    email: payload.email.trim().toLowerCase(),
  };
  if (name.length > 0) user.name = name;
  return user;
}

export async function verifyGoogleIdToken(
  idToken: string,
  options: GoogleVerifyOptions,
): Promise<GoogleUser> {
  if (!options.clientId) {
    throw new AppError('SERVICE_UNAVAILABLE', 'Google sign-in is not configured');
  }
  if (!idToken || idToken.trim().length === 0) {
    throw new AppError('UNAUTHORIZED', 'Invalid Google ID token');
  }

  const client = options.client ?? new OAuth2Client(options.clientId);
  let ticket: { getPayload(): TokenPayload | undefined };
  try {
    ticket = await client.verifyIdToken({ idToken, audience: options.clientId });
  } catch {
    throw new AppError('UNAUTHORIZED', 'Invalid Google ID token');
  }

  return assertValidPayload(ticket.getPayload(), options.clientId, options.now ?? new Date());
}

export function createGoogleVerifier(options: {
  clientId?: string | undefined;
  client?: GoogleIdTokenClient | undefined;
}): GoogleVerifier {
  const client =
    options.client ?? (options.clientId ? new OAuth2Client(options.clientId) : undefined);
  return {
    verifyIdToken: (idToken, now) =>
      verifyGoogleIdToken(idToken, { clientId: options.clientId, client, now }),
  };
}
