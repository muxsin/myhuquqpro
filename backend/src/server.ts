import { createApp } from './app.js';
import { createGoogleVerifier } from './core/auth/google.js';
import { createRedis } from './core/cache/redis.js';
import { SHUTDOWN_TIMEOUT_MS } from './core/config/constants.js';
import { EnvError, parseEnv } from './core/config/env.js';
import { createDb } from './core/db/client.js';
import type { Env } from './core/config/env.js';
import { createShutdown } from './core/http/graceful-shutdown.js';
import type { Closer } from './core/http/graceful-shutdown.js';
import { createLogger } from './core/logger/logger.js';
import { createMailer } from './core/mail/mailer.js';

function loadEnv(): Env {
  try {
    return parseEnv(process.env);
  } catch (error) {
    const message = error instanceof EnvError ? error.message : 'Invalid environment';
    process.stderr.write(`${message}\n`);
    process.exit(1);
  }
}

const env = loadEnv();
const logger = createLogger({ level: env.LOG_LEVEL, pretty: env.NODE_ENV === 'development' });
const redis = env.REDIS_URL ? createRedis({ url: env.REDIS_URL, logger }) : null;
if (!redis) logger.warn('REDIS_URL not set, running without redis');

const database = createDb({ url: env.DATABASE_URL, logger });
const mailer = createMailer({ env, logger });
const googleVerifier = createGoogleVerifier({ clientId: env.GOOGLE_CLIENT_ID });

const app = createApp({ env, logger, redis, db: database, mailer, googleVerifier });
const server = app.listen(env.PORT, env.API_HOST, (error) => {
  if (error) {
    logger.fatal({ err: error }, 'failed to start');
    process.exit(1);
  }
  logger.info({ host: env.API_HOST, port: env.PORT }, 'api listening');
});

const closers: Closer[] = [
  { name: 'postgres', close: database.close },
  {
    name: 'mailer',
    close: () => {
      mailer.close();
      return Promise.resolve();
    },
  },
];
if (redis) closers.push({ name: 'redis', close: redis.close });

const shutdown = createShutdown({
  server,
  closers,
  logger,
  timeoutMs: SHUTDOWN_TIMEOUT_MS,
  exit: (code) => process.exit(code),
});

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => void shutdown(signal));
}
process.on('unhandledRejection', (reason) => {
  logger.fatal({ err: reason }, 'unhandled rejection');
  void shutdown('unhandledRejection');
});
process.on('uncaughtException', (error) => {
  logger.fatal({ err: error }, 'uncaught exception');
  void shutdown('uncaughtException');
});
