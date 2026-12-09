import type { Express } from 'express';
import { createApp } from '../../src/app.js';
import type { AppDeps } from '../../src/app.js';
import type { GoogleVerifier } from '../../src/core/auth/google.js';
import type { RedisHandle } from '../../src/core/cache/redis.js';
import {
  ACCESS_TOKEN_TTL_MINUTES_DEFAULT,
  DEFAULT_APP_URL,
  DEV_JWT_ACCESS_SECRET,
  REFRESH_TOKEN_TTL_DAYS_DEFAULT,
  SMTP_DEFAULT_PORT,
} from '../../src/core/config/constants.js';
import type { Mailer } from '../../src/core/mail/mailer.js';
import type { Revalidator } from '../../src/core/revalidate/revalidate.js';
import { captureLogger } from './capture-logger.js';
import type { CapturedLogger } from './capture-logger.js';

export type TestApp = { app: Express } & CapturedLogger;

export function buildTestApp(
  options: {
    redis?: RedisHandle | null;
    db?: AppDeps['db'];
    env?: Partial<AppDeps['env']>;
    googleVerifier?: GoogleVerifier;
    mailer?: Mailer;
    revalidator?: Revalidator;
    now?: () => Date;
    extraAttemptPolicies?: AppDeps['extraAttemptPolicies'];
    liveStateStore?: AppDeps['liveStateStore'];
    onLiveDuelCreated?: AppDeps['onLiveDuelCreated'];
    onLiveSeatJoined?: AppDeps['onLiveSeatJoined'];
    onLiveDuelExpired?: AppDeps['onLiveDuelExpired'];
    onUserBlocked?: AppDeps['onUserBlocked'];
  } = {},
): TestApp {
  const captured = captureLogger();
  const app = createApp({
    env: {
      NODE_ENV: 'test',
      TRUST_PROXY: 0,
      RATE_LIMIT_PER_MINUTE: 1000,
      JWT_ACCESS_SECRET: DEV_JWT_ACCESS_SECRET,
      ACCESS_TOKEN_TTL_MINUTES: ACCESS_TOKEN_TTL_MINUTES_DEFAULT,
      REFRESH_TOKEN_TTL_DAYS: REFRESH_TOKEN_TTL_DAYS_DEFAULT,
      COOKIE_SECURE: false,
      GOOGLE_CLIENT_ID: undefined,
      APP_URL: DEFAULT_APP_URL,
      REVALIDATE_URL: undefined,
      REVALIDATE_SECRET: undefined,
      SMTP_HOST: undefined,
      SMTP_PORT: SMTP_DEFAULT_PORT,
      SMTP_USER: undefined,
      SMTP_PASSWORD: undefined,
      MAIL_FROM: undefined,
      ...options.env,
    },
    logger: captured.logger,
    redis: options.redis ?? null,
    db: options.db ?? { ping: () => Promise.resolve(true) },
    googleVerifier: options.googleVerifier,
    mailer: options.mailer,
    revalidator: options.revalidator,
    now: options.now,
    extraAttemptPolicies: options.extraAttemptPolicies,
    liveStateStore: options.liveStateStore,
    onLiveDuelCreated: options.onLiveDuelCreated,
    onLiveSeatJoined: options.onLiveSeatJoined,
    onLiveDuelExpired: options.onLiveDuelExpired,
    onUserBlocked: options.onUserBlocked,
  });
  return { app, ...captured };
}
