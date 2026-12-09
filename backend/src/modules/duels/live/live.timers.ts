export type LiveTimerKey =
  'expiry' | 'countdown' | 'round_end' | 'next_round' | 'reconnect:1' | 'reconnect:2';

export type LiveTimersOptions = {
  now?: (() => Date) | undefined;
  unref?: boolean | undefined;
  onError?: ((error: unknown, duelId: string, key: LiveTimerKey) => void) | undefined;
};

export type LiveTimers = {
  schedule: (
    duelId: string,
    key: LiveTimerKey,
    fireAtMs: number,
    callback: () => void | Promise<void>,
  ) => void;
  cancel: (duelId: string, key: LiveTimerKey) => boolean;
  cancelAllForDuel: (duelId: string) => number;
  clearAll: () => void;
  has: (duelId: string, key: LiveTimerKey) => boolean;
  count: (duelId?: string) => number;
};

export function createLiveTimers(options: LiveTimersOptions = {}): LiveTimers {
  const now = options.now ?? (() => new Date());
  const shouldUnref = options.unref ?? true;
  const timersByDuel = new Map<string, Map<LiveTimerKey, ReturnType<typeof setTimeout>>>();

  function cancel(duelId: string, key: LiveTimerKey): boolean {
    const duelTimers = timersByDuel.get(duelId);
    const existing = duelTimers?.get(key);
    if (!duelTimers || existing === undefined) return false;
    clearTimeout(existing);
    duelTimers.delete(key);
    if (duelTimers.size === 0) {
      timersByDuel.delete(duelId);
    }
    return true;
  }

  function schedule(
    duelId: string,
    key: LiveTimerKey,
    fireAtMs: number,
    callback: () => void | Promise<void>,
  ): void {
    cancel(duelId, key);

    let duelTimers = timersByDuel.get(duelId);
    if (!duelTimers) {
      duelTimers = new Map();
      timersByDuel.set(duelId, duelTimers);
    }

    const delayMs = Math.max(0, fireAtMs - now().getTime());
    const handle = setTimeout(() => {
      const activeTimers = timersByDuel.get(duelId);
      if (activeTimers?.get(key) === handle) {
        activeTimers.delete(key);
        if (activeTimers.size === 0) {
          timersByDuel.delete(duelId);
        }
      }

      Promise.resolve()
        .then(() => callback())
        .catch((error: unknown) => {
          options.onError?.(error, duelId, key);
        });
    }, delayMs);

    if (shouldUnref) {
      handle.unref();
    }

    duelTimers.set(key, handle);
  }

  function cancelAllForDuel(duelId: string): number {
    const duelTimers = timersByDuel.get(duelId);
    if (!duelTimers) return 0;
    const removed = duelTimers.size;
    for (const handle of duelTimers.values()) {
      clearTimeout(handle);
    }
    timersByDuel.delete(duelId);
    return removed;
  }

  function clearAll(): void {
    for (const duelTimers of timersByDuel.values()) {
      for (const handle of duelTimers.values()) {
        clearTimeout(handle);
      }
    }
    timersByDuel.clear();
  }

  function has(duelId: string, key: LiveTimerKey): boolean {
    return timersByDuel.get(duelId)?.has(key) ?? false;
  }

  function count(duelId?: string): number {
    if (duelId !== undefined) {
      return timersByDuel.get(duelId)?.size ?? 0;
    }
    let total = 0;
    for (const duelTimers of timersByDuel.values()) {
      total += duelTimers.size;
    }
    return total;
  }

  return {
    schedule,
    cancel,
    cancelAllForDuel,
    clearAll,
    has,
    count,
  };
}
