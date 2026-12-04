import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import type { Database } from '../db/client.js';
import { auditLog } from '../db/schema/audit.js';
import type { Tx } from '../db/tx.js';
import { writeAudit } from './write-audit.js';

describe('writeAudit', () => {
  it('accepts only a transaction handle, not the root database', () => {
    expectTypeOf(writeAudit).parameter(0).toEqualTypeOf<Tx>();
    expectTypeOf<Database>().not.toExtend<Tx>();
  });

  it('inserts an audit entry using the caller transaction', async () => {
    const inserted = {
      id: 'audit-1',
      actorId: 'user-1',
      action: 'auth.login',
      entity: 'user',
      entityId: 'user-1',
      before: null,
      after: { method: 'email' },
      ip: '127.0.0.1',
      createdAt: new Date(),
    };
    const returning = vi.fn().mockResolvedValue([inserted]);
    const values = vi.fn().mockReturnValue({ returning });
    const insert = vi.fn().mockReturnValue({ values });
    const tx = { insert } as unknown as Tx;

    const result = await writeAudit(tx, {
      actorId: 'user-1',
      action: 'auth.login',
      entity: 'user',
      entityId: 'user-1',
      after: { method: 'email' },
      ip: '127.0.0.1',
    });

    expect(insert).toHaveBeenCalledWith(auditLog);
    expect(values).toHaveBeenCalledWith({
      actorId: 'user-1',
      action: 'auth.login',
      entity: 'user',
      entityId: 'user-1',
      before: undefined,
      after: { method: 'email' },
      ip: '127.0.0.1',
    });
    expect(result).toEqual(inserted);
  });

  it('throws if insert returns no row', async () => {
    const tx = {
      insert: () => ({ values: () => ({ returning: () => Promise.resolve([]) }) }),
    } as unknown as Tx;
    await expect(writeAudit(tx, { action: 'auth.logout', entity: 'user' })).rejects.toThrow(
      'Failed to write audit entry',
    );
  });
});
