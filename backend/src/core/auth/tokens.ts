import { createHash, randomBytes } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import {
  ACCESS_TOKEN_TTL_MINUTES_DEFAULT,
  JWT_ALGORITHM,
  JWT_SECRET_MIN_LENGTH,
  OPAQUE_TOKEN_BYTES,
} from '../config/constants.js';
import type { User } from '../db/schema/accounts.js';
import { AppError } from '../http/app-error.js';

export type UserRole = User['role'];

export type AccessTokenPayload = {
  sub: string;
  role: UserRole;
};

function encodeSecret(secret: string): Uint8Array {
  if (secret.length < JWT_SECRET_MIN_LENGTH) {
    throw new Error(`JWT access secret must be at least ${JWT_SECRET_MIN_LENGTH} characters`);
  }
  return new TextEncoder().encode(secret);
}

function isUserRole(value: unknown): value is UserRole {
  return value === 'user' || value === 'admin';
}

export async function signAccessToken(
  payload: AccessTokenPayload,
  options: { secret: string; ttlMinutes?: number; now?: Date },
): Promise<string> {
  const key = encodeSecret(options.secret);
  const ttlMinutes = options.ttlMinutes ?? ACCESS_TOKEN_TTL_MINUTES_DEFAULT;
  const iat = Math.floor((options.now ?? new Date()).getTime() / 1000);
  const exp = iat + ttlMinutes * 60;

  return new SignJWT({ role: payload.role })
    .setProtectedHeader({ alg: JWT_ALGORITHM, typ: 'JWT' })
    .setSubject(payload.sub)
    .setIssuedAt(iat)
    .setExpirationTime(exp)
    .sign(key);
}

export async function verifyAccessToken(
  token: string,
  options: { secret: string; currentDate?: Date },
): Promise<AccessTokenPayload> {
  const key = encodeSecret(options.secret);
  try {
    const verifyOptions = options.currentDate
      ? {
          algorithms: [JWT_ALGORITHM],
          requiredClaims: ['sub', 'exp'],
          currentDate: options.currentDate,
        }
      : { algorithms: [JWT_ALGORITHM], requiredClaims: ['sub', 'exp'] };
    const { payload } = await jwtVerify(token, key, verifyOptions);
    const role = payload['role'];
    if (typeof payload.sub !== 'string' || payload.sub.length === 0 || !isUserRole(role)) {
      throw new AppError('UNAUTHORIZED', 'Invalid or expired access token');
    }
    return { sub: payload.sub, role };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('UNAUTHORIZED', 'Invalid or expired access token');
  }
}

export function generateOpaqueToken(bytes = OPAQUE_TOKEN_BYTES): string {
  return randomBytes(bytes).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}
