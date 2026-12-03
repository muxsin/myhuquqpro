import type { RedisHandle } from '../../core/cache/redis.js';
import type { DbHandle } from '../../core/db/client.js';
import type { LiveResponse, ReadyResponse } from './health.schema.js';

export type HealthService = {
  live: () => LiveResponse;
  ready: () => Promise<ReadyResponse>;
};

export function createHealthService(
  redis: Pick<RedisHandle, 'ping'> | null,
  db: Pick<DbHandle, 'ping'>,
): HealthService {
  return {
    live: () => ({ status: 'ok' }),
    ready: async () => {
      const [postgres, redisUp] = await Promise.all([db.ping(), redis ? redis.ping() : false]);
      return { status: postgres ? 'ok' : 'unavailable', redis: redisUp, postgres };
    },
  };
}
