import { EventEmitter } from 'node:events';
import type { RedisClient, RedisHandle } from '../../src/core/cache/redis.js';

type Mode = 'ok' | 'fail' | 'hang';

export class FakeRedisClient extends EventEmitter implements RedisClient {
  status = 'connecting';
  mode: Mode = 'ok';
  quitMode: Mode = 'ok';
  readonly counters = new Map<string, number>();
  readonly calls: string[] = [];

  connect(): void {
    this.status = 'ready';
    this.emit('ready');
  }

  drop(error = new Error('connect ECONNREFUSED')): void {
    this.status = 'reconnecting';
    this.emit('close');
    this.emit('error', error);
  }

  ping(): Promise<string> {
    this.calls.push('ping');
    return this.reply('PONG');
  }

  eval(script: string, _numkeys: number, ...args: (string | number)[]): Promise<unknown> {
    const key = String(args[0]);
    const windowMs = Number(args[1]);
    this.calls.push(`eval:${key}`);
    if (script.includes('INCR')) {
      const hits = (this.counters.get(key) ?? 0) + 1;
      this.counters.set(key, hits);
      return this.reply([hits, windowMs]);
    }
    if (script.includes('DECR')) {
      const hits = Math.max((this.counters.get(key) ?? 0) - 1, 0);
      this.counters.set(key, hits);
      return this.reply(hits);
    }
    this.counters.delete(key);
    return this.reply(1);
  }

  quit(): Promise<unknown> {
    this.calls.push('quit');
    if (this.quitMode === 'ok') this.status = 'end';
    return this.reply('OK', this.quitMode);
  }

  disconnect(): void {
    this.calls.push('disconnect');
    this.status = 'end';
  }

  private reply<T>(value: T, mode: Mode = this.mode): Promise<T> {
    if (mode === 'fail') return Promise.reject(new Error('redis command failed'));
    if (mode === 'hang') return new Promise<T>(() => undefined);
    return Promise.resolve(value);
  }
}

export function fakeRedisHandle(client: FakeRedisClient, ready = true): RedisHandle {
  return {
    client,
    isReady: () => ready,
    ping: () => Promise.resolve(ready),
    close: () => Promise.resolve(),
  };
}
