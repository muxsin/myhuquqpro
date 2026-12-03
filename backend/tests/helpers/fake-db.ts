import type { DbHandle } from '../../src/core/db/client.js';

export function fakeDb(up = true): Pick<DbHandle, 'ping'> {
  return { ping: () => Promise.resolve(up) };
}
