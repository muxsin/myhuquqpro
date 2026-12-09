import { Redis } from 'ioredis';
import type { RedisOptions } from 'ioredis';
import {
  HEALTH_PING_TIMEOUT_MS,
  REDIS_CONNECT_TIMEOUT_MS,
  REDIS_RETRY_BASE_MS,
  REDIS_RETRY_MAX_MS,
} from '../config/constants.js';
import type { Logger } from '../logger/logger.js';
import { withTimeout } from './with-timeout.js';

export type RedisClient = {
  readonly status: string;
  on: (event: string, listener: (...args: unknown[]) => void) => unknown;
  ping: () => Promise<string>;
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string, secondsToken: 'EX', seconds: number) => Promise<'OK' | null>;
  del: (...keys: string[]) => Promise<number>;
  unlink: (...keys: string[]) => Promise<number>;
  scan: (
    cursor: number | string,
    patternToken: 'MATCH',
    pattern: string,
    countToken: 'COUNT',
    count: number | string,
  ) => Promise<[cursor: string, elements: string[]]>;
  eval: (script: string, numkeys: number, ...args: (string | number)[]) => Promise<unknown>;
  quit: () => Promise<unknown>;
  disconnect: () => void;
};

export type RedisHandle = {
  readonly client: RedisClient;
  isReady: () => boolean;
  ping: () => Promise<boolean>;
  close: () => Promise<void>;
};

export type RedisClientOptions = Pick<
  RedisOptions,
  'enableOfflineQueue' | 'maxRetriesPerRequest' | 'connectTimeout' | 'retryStrategy'
>;

export type RedisFactory = (url: string, options: RedisClientOptions) => RedisClient;

const defaultFactory: RedisFactory = (url, options) => new Redis(url, options);

export function redisRetryDelay(attempt: number): number {
  return Math.min(attempt * REDIS_RETRY_BASE_MS, REDIS_RETRY_MAX_MS);
}

export function redisOptions(): RedisClientOptions {
  return {
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: REDIS_CONNECT_TIMEOUT_MS,
    retryStrategy: redisRetryDelay,
  };
}

export type CreateRedisOptions = {
  url: string;
  logger: Logger;
  factory?: RedisFactory;
};

export function createRedis({
  url,
  logger,
  factory = defaultFactory,
}: CreateRedisOptions): RedisHandle {
  const client = factory(url, redisOptions());
  let ready = false;
  let reportedDown = false;

  client.on('ready', () => {
    ready = true;
    reportedDown = false;
    logger.info('redis connected');
  });
  client.on('close', () => {
    if (ready) logger.warn('redis disconnected, reconnecting in the background');
    ready = false;
  });
  client.on('error', (error) => {
    if (reportedDown) return;
    reportedDown = true;
    logger.warn({ err: error }, 'redis unavailable, continuing without it');
  });

  return {
    client,
    isReady: () => ready,
    ping: async () => {
      if (!ready) return false;
      try {
        return (await withTimeout(client.ping(), HEALTH_PING_TIMEOUT_MS)) === 'PONG';
      } catch {
        return false;
      }
    },
    close: async () => {
      ready = false;
      if (client.status === 'end') return;
      try {
        await withTimeout(client.quit(), HEALTH_PING_TIMEOUT_MS);
      } catch {
        client.disconnect();
      }
    },
  };
}
