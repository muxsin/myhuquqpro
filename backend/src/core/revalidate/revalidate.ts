import { setTimeout as sleep } from 'node:timers/promises';
import {
  REVALIDATE_MAX_RETRIES,
  REVALIDATE_RETRY_DELAY_MS,
  REVALIDATE_SECRET_HEADER,
  REVALIDATE_TIMEOUT_MS,
} from '../config/constants.js';
import type { Logger } from '../logger/logger.js';

export type Revalidator = {
  revalidateTags: (tags: readonly string[]) => Promise<void>;
};

export type FetchLike = (
  input: string,
  init: {
    method: string;
    headers: Record<string, string>;
    body: string;
    signal: AbortSignal;
  },
) => Promise<Response>;

export type CreateRevalidatorOptions = {
  url: string | undefined;
  secret: string | undefined;
  logger: Logger;
  fetchImpl?: FetchLike | undefined;
  timeoutMs?: number | undefined;
  maxRetries?: number | undefined;
  retryDelayMs?: number | undefined;
};

async function postTags(
  fetchImpl: FetchLike,
  url: string,
  secret: string,
  tags: readonly string[],
  timeoutMs: number,
): Promise<void> {
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      [REVALIDATE_SECRET_HEADER]: secret,
    },
    body: JSON.stringify({ tags }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  await response.body?.cancel().catch(() => undefined);
  if (!response.ok) {
    throw new Error(`Revalidation returned HTTP ${response.status}`);
  }
}

export function createRevalidator({
  url,
  secret,
  logger,
  fetchImpl = (input, init) => fetch(input, init),
  timeoutMs = REVALIDATE_TIMEOUT_MS,
  maxRetries = REVALIDATE_MAX_RETRIES,
  retryDelayMs = REVALIDATE_RETRY_DELAY_MS,
}: CreateRevalidatorOptions): Revalidator {
  const targetUrl = url?.trim();
  const targetSecret = secret?.trim();

  if (!targetUrl || !targetSecret) {
    return {
      revalidateTags: () => Promise.resolve(),
    };
  }

  return {
    revalidateTags: async (tags) => {
      const uniqueTags = [
        ...new Set(tags.map((tag) => tag.trim()).filter((tag) => tag.length > 0)),
      ];
      if (uniqueTags.length === 0) return;

      const attempts = Math.max(0, maxRetries) + 1;
      let lastError: unknown;
      for (let attempt = 0; attempt < attempts; attempt += 1) {
        if (attempt > 0 && retryDelayMs > 0) {
          await sleep(retryDelayMs);
        }
        try {
          await postTags(fetchImpl, targetUrl, targetSecret, uniqueTags, timeoutMs);
          return;
        } catch (error) {
          lastError = error;
        }
      }

      logger.error(
        { err: lastError, url: targetUrl, tags: uniqueTags },
        'front cache revalidation failed',
      );
    },
  };
}
