import { EventEmitter } from 'node:events';
import type { RedisClient, RedisHandle } from '../../src/core/cache/redis.js';

type Mode = 'ok' | 'fail' | 'hang';

function globToRegex(pattern: string): RegExp {
  let regex = '^';
  for (let i = 0; i < pattern.length; i += 1) {
    const ch = pattern[i]!;
    if (ch === '\\' && i + 1 < pattern.length) {
      const next = pattern[i + 1]!;
      regex += next.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      i += 1;
    } else if (ch === '*') {
      regex += '.*';
    } else if (ch === '?') {
      regex += '.';
    } else {
      regex += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  regex += '$';
  return new RegExp(regex);
}

export class FakeRedisClient extends EventEmitter implements RedisClient {
  status = 'connecting';
  mode: Mode = 'ok';
  quitMode: Mode = 'ok';
  readonly counters = new Map<string, number>();
  readonly values = new Map<string, string>();
  readonly ttlExArgs = new Map<string, number>();
  readonly calls: string[] = [];
  private readonly scanCursors = new Map<string, string[]>();
  private scanSeq = 0;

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

  get(key: string): Promise<string | null> {
    this.calls.push(`get:${key}`);
    return this.reply(this.values.get(key) ?? null);
  }

  set(key: string, value: string, _secondsToken: 'EX', seconds: number): Promise<'OK' | null> {
    this.calls.push(`set:${key}`);
    if (this.mode === 'ok') {
      this.values.set(key, value);
      this.ttlExArgs.set(key, seconds);
    }
    return this.reply<'OK' | null>('OK');
  }

  del(...keys: string[]): Promise<number> {
    return this.removeKeys('del', keys);
  }

  unlink(...keys: string[]): Promise<number> {
    return this.removeKeys('unlink', keys);
  }

  private removeKeys(command: 'del' | 'unlink', keys: string[]): Promise<number> {
    this.calls.push(`${command}:${keys.join(',')}`);
    if (this.mode !== 'ok') return this.reply(0);
    let removed = 0;
    for (const key of keys) {
      if (this.values.delete(key)) removed += 1;
      this.ttlExArgs.delete(key);
    }
    return this.reply(removed);
  }

  scan(
    cursor: number | string,
    _patternToken: 'MATCH',
    pattern: string,
    _countToken: 'COUNT',
    count: number | string,
  ): Promise<[cursor: string, elements: string[]]> {
    const cursorStr = String(cursor);
    this.calls.push(`scan:${cursorStr}:${pattern}:${count}`);
    if (this.mode !== 'ok') return this.reply(['0', []]);

    const batchSize = Math.max(1, Number(count) || 100);
    let pool: string[];
    if (cursorStr === '0') {
      const regex = globToRegex(pattern);
      pool = [...this.values.keys()].filter((key) => regex.test(key)).sort();
    } else {
      pool = this.scanCursors.get(cursorStr) ?? [];
      this.scanCursors.delete(cursorStr);
    }

    const slice = pool.slice(0, batchSize);
    const rest = pool.slice(batchSize);
    if (rest.length === 0) {
      return this.reply(['0', slice]);
    }
    this.scanSeq += 1;
    const nextCursor = String(this.scanSeq);
    this.scanCursors.set(nextCursor, rest);
    return this.reply([nextCursor, slice]);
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
