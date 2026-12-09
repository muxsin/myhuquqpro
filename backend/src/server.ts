import { createServer } from 'node:http';
import { createApp } from './app.js';
import { createGoogleVerifier } from './core/auth/google.js';
import { createRedis } from './core/cache/redis.js';
import { SHUTDOWN_TIMEOUT_MS } from './core/config/constants.js';
import { EnvError, parseEnv } from './core/config/env.js';
import type { Env } from './core/config/env.js';
import { createDb } from './core/db/client.js';
import { createShutdown } from './core/http/graceful-shutdown.js';
import type { Closer } from './core/http/graceful-shutdown.js';
import { createLogger } from './core/logger/logger.js';
import { createMailer } from './core/mail/mailer.js';
import { createSocketServer } from './core/realtime/socket-server.js';
import type { SocketServerHandle } from './core/realtime/socket-server.js';
import { attachLiveDuelGateway } from './modules/duels/live/live.gateway.js';
import type { LiveDuelGateway } from './modules/duels/live/live.gateway.js';
import { createLiveDuelService } from './modules/duels/live/live.service.js';
import { createRedisLiveStateStore } from './modules/duels/live/live.state.js';
import { createLiveTimers } from './modules/duels/live/live.timers.js';
import { createRewardsService } from './modules/progress/rewards.service.js';

function loadEnv(): Env {
  try {
    return parseEnv(process.env);
  } catch (error) {
    const message = error instanceof EnvError ? error.message : 'Invalid environment';
    process.stderr.write(`${message}\n`);
    process.exit(1);
  }
}

async function start(): Promise<void> {
  const env = loadEnv();
  const logger = createLogger({ level: env.LOG_LEVEL, pretty: env.NODE_ENV === 'development' });
  const redis = env.REDIS_URL ? createRedis({ url: env.REDIS_URL, logger }) : null;
  if (!redis) logger.warn('REDIS_URL not set, running without redis');

  const database = createDb({ url: env.DATABASE_URL, logger });
  const mailer = createMailer({ env, logger });
  const googleVerifier = createGoogleVerifier({ clientId: env.GOOGLE_CLIENT_ID });
  const rewardsHook = createRewardsService({ redis, logger });
  const liveStateStore = createRedisLiveStateStore(redis, { logger });
  const liveTimers = createLiveTimers({
    onError: (error, duelId, key) => {
      logger.error({ err: error, duelId, timerKey: key }, 'live duel timer failed');
    },
  });
  const liveService = createLiveDuelService({
    db: database.db,
    liveStateStore,
    rewardsHook,
    logger,
  });

  const liveGatewayRef: { current?: LiveDuelGateway } = {};
  const socketServerRef: { current?: SocketServerHandle } = {};
  const app = createApp({
    env,
    logger,
    redis,
    db: database,
    mailer,
    googleVerifier,
    liveStateStore,
    onLiveDuelCreated: (state) => {
      liveGatewayRef.current?.onDuelCreated(state);
    },
    onLiveSeatJoined: async (state) => {
      await liveGatewayRef.current?.onSeatJoined(state);
    },
    onLiveDuelExpired: async (duelId, userIds) => {
      await liveGatewayRef.current?.onDuelExpired(duelId, userIds);
    },
    onUserBlocked: (userId) => {
      socketServerRef.current?.disconnectUser(userId);
    },
  });

  const server = createServer(app);
  const socketServer = createSocketServer({
    httpServer: server,
    env,
    redis,
    logger,
    db: database.db,
  });
  socketServerRef.current = socketServer;
  const liveGateway = attachLiveDuelGateway({
    io: socketServer.io,
    liveService,
    liveStateStore,
    timers: liveTimers,
    logger,
    loadActiveUser: socketServer.loadActiveUser,
  });
  liveGatewayRef.current = liveGateway;

  await liveGateway.recoverOnBoot();

  server.listen(env.PORT, env.API_HOST, () => {
    logger.info({ host: env.API_HOST, port: env.PORT }, 'api listening');
  });
  server.on('error', (error) => {
    logger.fatal({ err: error }, 'failed to start');
    process.exit(1);
  });

  const closers: Closer[] = [
    {
      name: 'live-gateway',
      close: () => {
        liveGateway.close();
        return Promise.resolve();
      },
    },
    { name: 'socket-io', close: socketServer.close },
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
}

start().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`api failed to start: ${message}\n`);
  process.exit(1);
});
