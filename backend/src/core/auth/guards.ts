import type { Request, RequestHandler, Response } from 'express';
import { z } from 'zod';
import { ACCESS_COOKIE_NAME } from '../config/constants.js';
import type { Executor } from '../db/tx.js';
import { AppError } from '../http/app-error.js';
import { findActiveUserById } from './active-user.js';
import type { AuthUser } from './active-user.js';
import { clearAccessCookie, clearAuthCookies, readCookie } from './cookies.js';
import { verifyAccessToken } from './tokens.js';
import type { AccessTokenPayload } from './tokens.js';

export type { AuthUser } from './active-user.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
    interface Request {
      user?: AuthUser;
    }
  }
}

export type AuthGuardsConfig = {
  jwtAccessSecret: string;
  cookieSecure: boolean;
  now?: (() => Date) | undefined;
} & (
  | { db: Executor; loadActiveUser?: never }
  | { db?: never; loadActiveUser: (userId: string) => Promise<AuthUser | undefined> }
);

export type AuthGuards = {
  requireAuth: RequestHandler;
  requireAdmin: RequestHandler;
  optionalAuth: RequestHandler;
};

const uuidSchema = z.uuid();

export function getAuthUser(req: Request): AuthUser {
  if (!req.user) {
    throw new AppError('UNAUTHORIZED', 'Authentication required');
  }
  return req.user;
}

export function createAuthGuards(config: AuthGuardsConfig): AuthGuards {
  const loadUser =
    config.loadActiveUser ?? ((userId: string) => findActiveUserById(config.db, userId));

  async function resolveSession(req: Request, res: Response): Promise<AuthUser | undefined> {
    const token = readCookie(req, ACCESS_COOKIE_NAME);
    if (!token) return undefined;

    let payload: AccessTokenPayload;
    try {
      const currentDate = config.now?.();
      payload = await verifyAccessToken(
        token,
        currentDate
          ? { secret: config.jwtAccessSecret, currentDate }
          : { secret: config.jwtAccessSecret },
      );
    } catch {
      clearAccessCookie(res, { cookieSecure: config.cookieSecure });
      return undefined;
    }

    if (!uuidSchema.safeParse(payload.sub).success) {
      clearAuthCookies(res, { cookieSecure: config.cookieSecure });
      return undefined;
    }

    const user = await loadUser(payload.sub);
    if (!user) {
      clearAuthCookies(res, { cookieSecure: config.cookieSecure });
      return undefined;
    }

    req.user = user;
    return user;
  }

  const requireAuth: RequestHandler = async (req, res, next) => {
    const user = await resolveSession(req, res);
    if (!user) {
      next(new AppError('UNAUTHORIZED', 'Authentication required'));
      return;
    }
    next();
  };

  const optionalAuth: RequestHandler = async (req, res, next) => {
    await resolveSession(req, res);
    next();
  };

  const requireAdmin: RequestHandler = async (req, res, next) => {
    const user = req.user ?? (await resolveSession(req, res));
    if (!user) {
      next(new AppError('UNAUTHORIZED', 'Authentication required'));
      return;
    }
    if (user.role !== 'admin') {
      next(new AppError('FORBIDDEN', 'Admin access required'));
      return;
    }
    next();
  };

  return { requireAuth, requireAdmin, optionalAuth };
}
