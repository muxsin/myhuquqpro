import type { RedisHandle } from '../../core/cache/redis.js';
import type { LiveResponse, ReadyResponse } from './health.schema.js';

export type HealthService = {
  live: () => LiveResponse;
  ready: () => Promise<ReadyResponse>;
};

export function createHealthService(redis: Pick<RedisHandle, 'ping'> | null): HealthService {
  return {
    live: () => ({ status: 'ok' }),
    ready: async () => ({ status: 'ok', redis: redis ? await redis.ping() : false }),
  };
}
