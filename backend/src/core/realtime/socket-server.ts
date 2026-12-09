import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import type { DefaultEventsMap, Socket } from 'socket.io';
import type { AuthUser } from '../auth/active-user.js';
import type { RedisHandle } from '../cache/redis.js';
import type { Env } from '../config/env.js';
import {
  SOCKET_IO_PATH,
  SOCKET_MAX_HTTP_BUFFER_SIZE,
  SOCKET_PING_INTERVAL_MS,
  SOCKET_PING_TIMEOUT_MS,
} from '../config/duels.js';
import type { Executor } from '../db/tx.js';
import type { Logger } from '../logger/logger.js';
import { createSocketAuth, isAllowedOrigin, resolveExpectedOrigin } from './socket-auth.js';
import type { AuthenticatedSocketData } from './socket-auth.js';

export type SocketServerEnv = Pick<Env, 'APP_URL' | 'JWT_ACCESS_SECRET' | 'TRUST_PROXY'>;

export type SocketServerDeps = {
  httpServer: HttpServer;
  env: SocketServerEnv;
  redis: RedisHandle | null;
  logger: Logger;
  now?: (() => Date) | undefined;
  handshakeLimit?: number | undefined;
  handshakeWindowMs?: number | undefined;
  maxSocketsPerUser?: number | undefined;
  rateLimitTimeoutMs?: number | undefined;
} & (
  | { db: Executor; loadActiveUser?: never }
  | { db?: never; loadActiveUser: (userId: string) => Promise<AuthUser | undefined> }
);

export type RealtimeServer = Server<
  DefaultEventsMap,
  DefaultEventsMap,
  DefaultEventsMap,
  AuthenticatedSocketData
>;

export type RealtimeSocket = Socket<
  DefaultEventsMap,
  DefaultEventsMap,
  DefaultEventsMap,
  AuthenticatedSocketData
>;

export type SocketServerHandle = {
  io: RealtimeServer;
  loadActiveUser: (userId: string) => Promise<AuthUser | undefined>;
  disconnectUser: (userId: string) => number;
  close: () => Promise<void>;
};

export function createSocketServer(deps: SocketServerDeps): SocketServerHandle {
  const expectedOrigin = resolveExpectedOrigin(deps.env.APP_URL);
  const auth = createSocketAuth({
    appUrl: deps.env.APP_URL,
    jwtAccessSecret: deps.env.JWT_ACCESS_SECRET,
    trustProxy: deps.env.TRUST_PROXY,
    redis: deps.redis,
    logger: deps.logger,
    now: deps.now,
    handshakeLimit: deps.handshakeLimit,
    handshakeWindowMs: deps.handshakeWindowMs,
    maxSocketsPerUser: deps.maxSocketsPerUser,
    rateLimitTimeoutMs: deps.rateLimitTimeoutMs,
    ...(deps.db !== undefined ? { db: deps.db } : { loadActiveUser: deps.loadActiveUser }),
  });

  const io: RealtimeServer = new Server(deps.httpServer, {
    path: SOCKET_IO_PATH,
    maxHttpBufferSize: SOCKET_MAX_HTTP_BUFFER_SIZE,
    pingInterval: SOCKET_PING_INTERVAL_MS,
    pingTimeout: SOCKET_PING_TIMEOUT_MS,
    serveClient: false,
    allowRequest: auth.allowRequest,
    cors: {
      origin: (origin, callback) => {
        callback(null, isAllowedOrigin(origin, expectedOrigin));
      },
      credentials: true,
    },
  });

  io.use((socket, next) => {
    auth.authenticate(socket, next);
  });

  return {
    io,
    loadActiveUser: auth.loadActiveUser,
    disconnectUser: (userId) => {
      let closed = 0;
      for (const socket of [...io.of('/').sockets.values()]) {
        if (socket.data.user.id === userId) {
          socket.disconnect(true);
          closed += 1;
        }
      }
      return closed;
    },
    close: async () => {
      await io.close();
      auth.close();
    },
  };
}
