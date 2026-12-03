import { MemoryStore } from 'express-rate-limit';
import type { IncrementResponse, Options, Store } from 'express-rate-limit';
import { RATE_LIMIT_KEY_PREFIX, RATE_LIMIT_STORE_TIMEOUT_MS } from '../config/constants.js';
import type { Logger } from '../logger/logger.js';
import type { RedisHandle } from './redis.js';
import { withTimeout } from './with-timeout.js';

const INCREMENT_SCRIPT = `
local hits = redis.call('INCR', KEYS[1])
if hits == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {hits, ttl}
`;

const DECREMENT_SCRIPT = `
if redis.call('EXISTS', KEYS[1]) == 1 then return redis.call('DECR', KEYS[1]) end
return 0
`;

export type RateLimitStoreOptions = {
  redis: RedisHandle | null;
  logger: Logger;
  name: string;
  timeoutMs?: number;
};

function parseIncrement(reply: unknown): { hits: number; ttlMs: number } {
  if (Array.isArray(reply)) {
    const [hits, ttlMs] = reply as unknown[];
    if (typeof hits === 'number' && typeof ttlMs === 'number') return { hits, ttlMs };
  }
  throw new Error('Unexpected rate limit reply from redis');
}

export class FallbackRateLimitStore implements Store {
  readonly prefix: string;
  readonly localKeys = false;
  private readonly memory = new MemoryStore();
  private readonly redis: RedisHandle | null;
  private readonly logger: Logger;
  private readonly timeoutMs: number;
  private windowMs = 60_000;

  constructor(options: RateLimitStoreOptions) {
    this.redis = options.redis;
    this.logger = options.logger;
    this.prefix = `${RATE_LIMIT_KEY_PREFIX}${options.name}:`;
    this.timeoutMs = options.timeoutMs ?? RATE_LIMIT_STORE_TIMEOUT_MS;
  }

  init(options: Options): void {
    this.windowMs = options.windowMs;
    this.memory.init(options);
  }

  async increment(key: string): Promise<IncrementResponse> {
    const redis = this.activeRedis();
    if (redis) {
      try {
        const reply = await withTimeout(
          redis.client.eval(INCREMENT_SCRIPT, 1, this.prefix + key, this.windowMs),
          this.timeoutMs,
        );
        const { hits, ttlMs } = parseIncrement(reply);
        return { totalHits: hits, resetTime: new Date(Date.now() + ttlMs) };
      } catch (error) {
        this.logger.warn({ err: error }, 'rate limit store fell back to memory');
      }
    }
    return this.memory.increment(key);
  }

  async decrement(key: string): Promise<void> {
    const redis = this.activeRedis();
    if (redis) {
      try {
        await withTimeout(
          redis.client.eval(DECREMENT_SCRIPT, 1, this.prefix + key),
          this.timeoutMs,
        );
        return;
      } catch (error) {
        this.logger.warn({ err: error }, 'rate limit decrement fell back to memory');
      }
    }
    await this.memory.decrement(key);
  }

  async resetKey(key: string): Promise<void> {
    await this.memory.resetKey(key);
    const redis = this.activeRedis();
    if (!redis) return;
    try {
      await withTimeout(
        redis.client.eval("return redis.call('DEL', KEYS[1])", 1, this.prefix + key),
        this.timeoutMs,
      );
    } catch (error) {
      this.logger.warn({ err: error }, 'rate limit reset failed in redis');
    }
  }

  shutdown(): void {
    this.memory.shutdown();
  }

  private activeRedis(): RedisHandle | null {
    return this.redis?.isReady() ? this.redis : null;
  }
}
