import type { RedisHandle } from '../../../core/cache/redis.js';
import { withTimeout } from '../../../core/cache/with-timeout.js';
import { CACHE_OP_TIMEOUT_MS } from '../../../core/config/constants.js';
import {
  DUEL_LIVE_STATE_KEY_PREFIX,
  DUEL_LIVE_STATE_TTL_SECONDS,
  DUEL_LIVE_USER_KEY_PREFIX,
} from '../../../core/config/duels.js';
import { AppError } from '../../../core/http/app-error.js';
import type { Logger } from '../../../core/logger/logger.js';
import { liveDuelStateSchema } from './live.engine.js';
import type { LiveDuelState } from './live.engine.js';

export const CLAIM_USER_ACTIVE_DUEL_SCRIPT = `
local current = redis.call('GET', KEYS[1])
if not current then
  redis.call('SET', KEYS[1], ARGV[1], 'EX', tonumber(ARGV[2]))
  return 1
end
if current == ARGV[1] then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[2]))
  return 1
end
return 0
`;

export const RELEASE_USER_ACTIVE_DUEL_SCRIPT = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
`;

export type LiveStateStore = {
  isAvailable: () => boolean;
  get: (duelId: string) => Promise<LiveDuelState | null>;
  set: (state: LiveDuelState, ttlSeconds?: number) => Promise<boolean>;
  delete: (duelId: string) => Promise<void>;
  getUserActiveDuel: (userId: string) => Promise<string | null>;
  claimUserActiveDuel: (userId: string, duelId: string, ttlSeconds?: number) => Promise<boolean>;
  releaseUserActiveDuel: (userId: string, duelId: string) => Promise<void>;
};

export type RedisLiveStateStoreOptions = {
  logger?: Logger | undefined;
  timeoutMs?: number | undefined;
};

export type MemoryLiveStateStoreOptions = {
  now?: (() => Date) | undefined;
};

function stateKey(duelId: string): string {
  return `${DUEL_LIVE_STATE_KEY_PREFIX}${duelId}`;
}

function userKey(userId: string): string {
  return `${DUEL_LIVE_USER_KEY_PREFIX}${userId}`;
}

function activeRedis(redis: RedisHandle | null): RedisHandle | null {
  return redis?.isReady() ? redis : null;
}

function unavailableError(): AppError {
  return new AppError('LIVE_UNAVAILABLE', 'Live duels are currently unavailable');
}

export function createRedisLiveStateStore(
  redis: RedisHandle | null,
  options: RedisLiveStateStoreOptions = {},
): LiveStateStore {
  const timeoutMs = options.timeoutMs ?? CACHE_OP_TIMEOUT_MS;
  const logger = options.logger;

  function requireActiveRedis(): RedisHandle {
    const active = activeRedis(redis);
    if (!active) {
      throw unavailableError();
    }
    return active;
  }

  return {
    isAvailable: () => activeRedis(redis) !== null,

    async get(duelId) {
      const active = requireActiveRedis();
      const key = stateKey(duelId);
      let raw: string | null;
      try {
        raw = await withTimeout(active.client.get(key), timeoutMs);
      } catch (error) {
        logger?.warn({ err: error, key }, 'live duel state read failed');
        throw unavailableError();
      }
      if (raw === null) return null;

      try {
        const parsedJson: unknown = JSON.parse(raw);
        const result = liveDuelStateSchema.safeParse(parsedJson);
        if (!result.success) {
          logger?.warn(
            { key, issues: result.error.issues },
            'live duel state failed schema validation',
          );
          return null;
        }
        return result.data;
      } catch (error) {
        logger?.warn({ err: error, key }, 'live duel state JSON parse failed');
        return null;
      }
    },

    async set(state, ttlSeconds = DUEL_LIVE_STATE_TTL_SECONDS) {
      const active = requireActiveRedis();
      const key = stateKey(state.duelId);
      try {
        const reply = await withTimeout(
          active.client.set(key, JSON.stringify(state), 'EX', ttlSeconds),
          timeoutMs,
        );
        return reply === 'OK';
      } catch (error) {
        logger?.warn({ err: error, key }, 'live duel state write failed');
        throw unavailableError();
      }
    },

    async delete(duelId) {
      const active = activeRedis(redis);
      if (!active) return;
      const key = stateKey(duelId);
      try {
        await withTimeout(active.client.del(key), timeoutMs);
      } catch (error) {
        logger?.warn({ err: error, key }, 'live duel state delete failed');
      }
    },

    async getUserActiveDuel(userId) {
      const active = requireActiveRedis();
      const key = userKey(userId);
      try {
        return await withTimeout(active.client.get(key), timeoutMs);
      } catch (error) {
        logger?.warn({ err: error, key }, 'live duel user index read failed');
        throw unavailableError();
      }
    },

    async claimUserActiveDuel(userId, duelId, ttlSeconds = DUEL_LIVE_STATE_TTL_SECONDS) {
      const active = requireActiveRedis();
      const key = userKey(userId);
      try {
        const reply = await withTimeout(
          active.client.eval(CLAIM_USER_ACTIVE_DUEL_SCRIPT, 1, key, duelId, ttlSeconds),
          timeoutMs,
        );
        return reply === 1;
      } catch (error) {
        logger?.warn({ err: error, key }, 'live duel user claim failed');
        throw unavailableError();
      }
    },

    async releaseUserActiveDuel(userId, duelId) {
      const active = activeRedis(redis);
      if (!active) return;
      const key = userKey(userId);
      try {
        await withTimeout(
          active.client.eval(RELEASE_USER_ACTIVE_DUEL_SCRIPT, 1, key, duelId),
          timeoutMs,
        );
      } catch (error) {
        logger?.warn({ err: error, key }, 'live duel user release failed');
      }
    },
  };
}

export function createMemoryLiveStateStore(
  options: MemoryLiveStateStoreOptions = {},
): LiveStateStore {
  const now = options.now ?? (() => new Date());
  const states = new Map<string, { state: LiveDuelState; expiresAtMs: number }>();
  const userDuels = new Map<string, { duelId: string; expiresAtMs: number }>();

  function getActiveStateEntry(duelId: string): LiveDuelState | null {
    const entry = states.get(duelId);
    if (!entry) return null;
    if (now().getTime() >= entry.expiresAtMs) {
      states.delete(duelId);
      return null;
    }
    return structuredClone(entry.state);
  }

  function getActiveUserEntry(userId: string): string | null {
    const entry = userDuels.get(userId);
    if (!entry) return null;
    if (now().getTime() >= entry.expiresAtMs) {
      userDuels.delete(userId);
      return null;
    }
    return entry.duelId;
  }

  return {
    isAvailable: () => true,

    get(duelId) {
      return Promise.resolve(getActiveStateEntry(duelId));
    },

    set(state, ttlSeconds = DUEL_LIVE_STATE_TTL_SECONDS) {
      const expiresAtMs = now().getTime() + ttlSeconds * 1_000;
      states.set(state.duelId, { state: structuredClone(state), expiresAtMs });
      return Promise.resolve(true);
    },

    delete(duelId) {
      states.delete(duelId);
      return Promise.resolve();
    },

    getUserActiveDuel(userId) {
      return Promise.resolve(getActiveUserEntry(userId));
    },

    claimUserActiveDuel(userId, duelId, ttlSeconds = DUEL_LIVE_STATE_TTL_SECONDS) {
      const current = getActiveUserEntry(userId);
      const expiresAtMs = now().getTime() + ttlSeconds * 1_000;
      if (current === null || current === duelId) {
        userDuels.set(userId, { duelId, expiresAtMs });
        return Promise.resolve(true);
      }
      return Promise.resolve(false);
    },

    releaseUserActiveDuel(userId, duelId) {
      const current = getActiveUserEntry(userId);
      if (current === duelId) {
        userDuels.delete(userId);
      }
      return Promise.resolve();
    },
  };
}
