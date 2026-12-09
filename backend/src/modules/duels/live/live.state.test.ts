import { describe, expect, it } from 'vitest';
import { FakeRedisClient, fakeRedisHandle } from '../../../../tests/helpers/fake-redis.js';
import { LEVEL, captureLogger } from '../../../../tests/helpers/capture-logger.js';
import { DUEL_LIVE_STATE_TTL_SECONDS } from '../../../core/config/duels.js';
import { AppError } from '../../../core/http/app-error.js';
import { createInitialLiveState } from './live.engine.js';
import type { LiveDuelState } from './live.engine.js';
import {
  CLAIM_USER_ACTIVE_DUEL_SCRIPT,
  RELEASE_USER_ACTIVE_DUEL_SCRIPT,
  createMemoryLiveStateStore,
  createRedisLiveStateStore,
} from './live.state.js';

function makeState(duelId = 'duel-1'): LiveDuelState {
  return createInitialLiveState({
    duelId,
    slug: 'AbCd2345Xy',
    creatorId: '11111111-1111-4111-8111-111111111111',
    creatorName: 'Player 1',
    questions: [
      {
        questionId: 'q_1',
        topicName: { uz: 'Konstitutsiya' },
        scenarioText: null,
        text: { uz: 'Savol 1' },
        options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
        correctIndex: 0,
      },
    ],
    createdAtMs: 1_000,
    expiresAtMs: 901_000,
  });
}

class LiveFakeRedisClient extends FakeRedisClient {
  override eval(script: string, _numkeys: number, ...args: (string | number)[]): Promise<unknown> {
    const key = String(args[0]);
    this.calls.push(`eval:${key}`);
    if (this.mode !== 'ok') {
      return this.mode === 'fail'
        ? Promise.reject(new Error('redis command failed'))
        : new Promise(() => undefined);
    }

    if (script === CLAIM_USER_ACTIVE_DUEL_SCRIPT) {
      const duelId = String(args[1]);
      const ttlSeconds = Number(args[2]);
      const current = this.values.get(key);
      if (current === undefined || current === duelId) {
        this.values.set(key, duelId);
        this.ttlExArgs.set(key, ttlSeconds);
        return Promise.resolve(1);
      }
      return Promise.resolve(0);
    }

    if (script === RELEASE_USER_ACTIVE_DUEL_SCRIPT) {
      const duelId = String(args[1]);
      if (this.values.get(key) === duelId) {
        this.values.delete(key);
        this.ttlExArgs.delete(key);
        return Promise.resolve(1);
      }
      return Promise.resolve(0);
    }

    return super.eval(script, _numkeys, ...args);
  }
}

describe('createMemoryLiveStateStore', () => {
  it('stores, clones, expires, deletes and atomically claims/releases user active duels', async () => {
    let nowMs = 1_000;
    const store = createMemoryLiveStateStore({ now: () => new Date(nowMs) });
    expect(store.isAvailable()).toBe(true);

    const state = makeState('duel-1');
    expect(await store.get('duel-1')).toBeNull();
    expect(await store.set(state, 60)).toBe(true);

    const loaded = await store.get('duel-1');
    expect(loaded).toEqual(state);
    loaded!.phase = 'abandoned';
    expect((await store.get('duel-1'))?.phase).toBe('lobby');

    expect(await store.claimUserActiveDuel('u1', 'duel-1', 60)).toBe(true);
    expect(await store.getUserActiveDuel('u1')).toBe('duel-1');
    expect(await store.claimUserActiveDuel('u1', 'duel-1', 120)).toBe(true);
    expect(await store.claimUserActiveDuel('u1', 'duel-2', 60)).toBe(false);

    await store.releaseUserActiveDuel('u1', 'duel-2');
    expect(await store.getUserActiveDuel('u1')).toBe('duel-1');

    await store.releaseUserActiveDuel('u1', 'duel-1');
    expect(await store.getUserActiveDuel('u1')).toBeNull();

    const concurrent = await Promise.all([
      store.claimUserActiveDuel('u2', 'duel-a', 60),
      store.claimUserActiveDuel('u2', 'duel-b', 60),
    ]);
    expect(concurrent.filter(Boolean)).toHaveLength(1);

    nowMs = 62_000;
    expect(await store.get('duel-1')).toBeNull();
    expect(await store.getUserActiveDuel('u2')).toBeNull();

    await store.set(state, 60);
    await store.delete('duel-1');
    expect(await store.get('duel-1')).toBeNull();
  });
});

describe('createRedisLiveStateStore', () => {
  it('reads/writes mhp:duel:<id> with 3600s TTL and atomic mhp:duel:user:<userId> locks', async () => {
    const client = new LiveFakeRedisClient();
    const captured = captureLogger();
    const store = createRedisLiveStateStore(fakeRedisHandle(client, true), {
      logger: captured.logger,
      timeoutMs: 20,
    });
    expect(store.isAvailable()).toBe(true);

    const state = makeState('duel-9');
    expect(await store.set(state)).toBe(true);
    expect(client.ttlExArgs.get('mhp:duel:duel-9')).toBe(DUEL_LIVE_STATE_TTL_SECONDS);
    expect(await store.get('duel-9')).toEqual(state);

    expect(await store.claimUserActiveDuel('u1', 'duel-9')).toBe(true);
    expect(client.values.get('mhp:duel:user:u1')).toBe('duel-9');
    expect(client.ttlExArgs.get('mhp:duel:user:u1')).toBe(DUEL_LIVE_STATE_TTL_SECONDS);
    expect(await store.getUserActiveDuel('u1')).toBe('duel-9');

    expect(await store.claimUserActiveDuel('u1', 'duel-9', 120)).toBe(true);
    expect(client.ttlExArgs.get('mhp:duel:user:u1')).toBe(120);
    expect(await store.claimUserActiveDuel('u1', 'duel-other')).toBe(false);

    await store.releaseUserActiveDuel('u1', 'duel-other');
    expect(await store.getUserActiveDuel('u1')).toBe('duel-9');

    await store.releaseUserActiveDuel('u1', 'duel-9');
    expect(await store.getUserActiveDuel('u1')).toBeNull();

    await store.delete('duel-9');
    expect(await store.get('duel-9')).toBeNull();
  });

  it('rejects with LIVE_UNAVAILABLE when Redis is down, fails, or times out, and warns on corrupt data', async () => {
    const downStore = createRedisLiveStateStore(null);
    expect(downStore.isAvailable()).toBe(false);
    await expect(downStore.get('d1')).rejects.toMatchObject({ code: 'LIVE_UNAVAILABLE' });
    await expect(downStore.set(makeState('d1'))).rejects.toMatchObject({
      code: 'LIVE_UNAVAILABLE',
    });
    await expect(downStore.getUserActiveDuel('u1')).rejects.toMatchObject({
      code: 'LIVE_UNAVAILABLE',
    });
    await expect(downStore.claimUserActiveDuel('u1', 'd1')).rejects.toMatchObject({
      code: 'LIVE_UNAVAILABLE',
    });
    await downStore.delete('d1');
    await downStore.releaseUserActiveDuel('u1', 'd1');

    const client = new LiveFakeRedisClient();
    const captured = captureLogger();
    const store = createRedisLiveStateStore(fakeRedisHandle(client, true), {
      logger: captured.logger,
      timeoutMs: 15,
    });

    client.values.set('mhp:duel:bad-json', '{bad');
    expect(await store.get('bad-json')).toBeNull();

    client.values.set('mhp:duel:bad-schema', JSON.stringify({ nope: true }));
    expect(await store.get('bad-schema')).toBeNull();

    client.mode = 'fail';
    await expect(store.get('d1')).rejects.toBeInstanceOf(AppError);
    await expect(store.set(makeState('d1'))).rejects.toMatchObject({ code: 'LIVE_UNAVAILABLE' });
    await expect(store.getUserActiveDuel('u1')).rejects.toMatchObject({ code: 'LIVE_UNAVAILABLE' });
    await expect(store.claimUserActiveDuel('u1', 'd1')).rejects.toMatchObject({
      code: 'LIVE_UNAVAILABLE',
    });
    await store.delete('d1');
    await store.releaseUserActiveDuel('u1', 'd1');

    client.mode = 'hang';
    await expect(store.claimUserActiveDuel('u1', 'd1')).rejects.toMatchObject({
      code: 'LIVE_UNAVAILABLE',
    });
    expect(captured.lines.filter((line) => line.level === LEVEL.warn).length).toBeGreaterThan(0);
  });
});
