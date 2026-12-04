import { Router } from 'express';
import { ipKeyGenerator } from 'express-rate-limit';
import type { AuthGuards } from '../../core/auth/guards.js';
import type { GoogleVerifier } from '../../core/auth/google.js';
import { hashToken } from '../../core/auth/tokens.js';
import { FallbackRateLimitStore } from '../../core/cache/rate-limit-store.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import {
  AUTH_ROUTE_RATE_LIMIT_MAX,
  AUTH_ROUTE_RATE_LIMIT_WINDOW_MS,
  LOGIN_FAILURE_LIMIT,
  LOGIN_FAILURE_WINDOW_MS,
  PASSWORD_RESET_EMAIL_LIMIT,
  PASSWORD_RESET_EMAIL_WINDOW_MS,
} from '../../core/config/constants.js';
import type { Env } from '../../core/config/env.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { createRateLimit } from '../../core/http/rate-limit.js';
import { validate } from '../../core/http/validate.js';
import type { Logger } from '../../core/logger/logger.js';
import type { Mailer } from '../../core/mail/mailer.js';
import { createAuthController } from './auth.controller.js';
import {
  forgotPasswordBodySchema,
  googleBodySchema,
  loginBodySchema,
  registerBodySchema,
  resetPasswordBodySchema,
} from './auth.schema.js';
import { createAuthService } from './auth.service.js';

export type AuthRouterDeps = {
  db: RootDatabase;
  env: Pick<
    Env,
    | 'JWT_ACCESS_SECRET'
    | 'ACCESS_TOKEN_TTL_MINUTES'
    | 'REFRESH_TOKEN_TTL_DAYS'
    | 'COOKIE_SECURE'
    | 'APP_URL'
  >;
  redis: RedisHandle | null;
  logger: Logger;
  guards: AuthGuards;
  googleVerifier: GoogleVerifier;
  mailer: Mailer;
  now?: (() => Date) | undefined;
};

function readEmail(body: unknown): string {
  if (typeof body !== 'object' || body === null) return '';
  const value = (body as Record<string, unknown>)['email'];
  return typeof value === 'string' ? value : '';
}

export function createAuthRouter(deps: AuthRouterDeps): Router {
  const service = createAuthService({
    db: deps.db,
    env: deps.env,
    googleVerifier: deps.googleVerifier,
    mailer: deps.mailer,
    logger: deps.logger,
    now: deps.now,
  });

  const loginStore = new FallbackRateLimitStore({
    redis: deps.redis,
    logger: deps.logger,
    name: 'auth-login',
  });

  const loginLimiter = createRateLimit({
    name: 'auth-login',
    limit: LOGIN_FAILURE_LIMIT,
    windowMs: LOGIN_FAILURE_WINDOW_MS,
    redis: deps.redis,
    logger: deps.logger,
    store: loginStore,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => {
      const ip = ipKeyGenerator(req.ip ?? '0.0.0.0');
      return `${ip}:${hashToken(readEmail(req.body))}`;
    },
  });

  const forgotLimiter = createRateLimit({
    name: 'auth-forgot',
    limit: PASSWORD_RESET_EMAIL_LIMIT,
    windowMs: PASSWORD_RESET_EMAIL_WINDOW_MS,
    redis: deps.redis,
    logger: deps.logger,
    keyGenerator: (req) => hashToken(readEmail(req.body)),
  });

  const registerLimiter = createRateLimit({
    name: 'auth-register',
    limit: AUTH_ROUTE_RATE_LIMIT_MAX,
    windowMs: AUTH_ROUTE_RATE_LIMIT_WINDOW_MS,
    redis: deps.redis,
    logger: deps.logger,
  });

  const googleLimiter = createRateLimit({
    name: 'auth-google',
    limit: AUTH_ROUTE_RATE_LIMIT_MAX,
    windowMs: AUTH_ROUTE_RATE_LIMIT_WINDOW_MS,
    redis: deps.redis,
    logger: deps.logger,
  });

  const resetLimiter = createRateLimit({
    name: 'auth-reset',
    limit: AUTH_ROUTE_RATE_LIMIT_MAX,
    windowMs: AUTH_ROUTE_RATE_LIMIT_WINDOW_MS,
    redis: deps.redis,
    logger: deps.logger,
  });

  const controller = createAuthController({
    service,
    cookieConfig: {
      cookieSecure: deps.env.COOKIE_SECURE,
      accessTokenTtlMinutes: deps.env.ACCESS_TOKEN_TTL_MINUTES,
      refreshTokenTtlDays: deps.env.REFRESH_TOKEN_TTL_DAYS,
    },
    onLoginSuccess: async (req, email) => {
      const ip = ipKeyGenerator(req.ip ?? '0.0.0.0');
      await loginStore.resetKey(`${ip}:${hashToken(email)}`);
    },
  });

  const router = Router();
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.post(
    '/register',
    registerLimiter,
    validate({ body: registerBodySchema }),
    controller.register,
  );
  router.post('/login', validate({ body: loginBodySchema }), loginLimiter, controller.login);
  router.post('/google', googleLimiter, validate({ body: googleBodySchema }), controller.google);
  router.post('/refresh', controller.refresh);
  router.post('/logout', deps.guards.optionalAuth, controller.logout);
  router.post(
    '/password/forgot',
    validate({ body: forgotPasswordBodySchema }),
    forgotLimiter,
    controller.forgotPassword,
  );
  router.post(
    '/password/reset',
    resetLimiter,
    validate({ body: resetPasswordBodySchema }),
    controller.resetPassword,
  );

  return router;
}
