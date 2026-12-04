import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { expectPgError, insertUser } from '../../../tests/helpers/db-fixtures.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { PG_ERROR } from '../db/errors.js';
import { auditLog } from '../db/schema/audit.js';
import { withTx } from '../db/tx.js';
import { writeAudit } from './write-audit.js';

const t = useTestDb();

describe('writeAudit (postgres)', () => {
  it('writes an audit row inside the caller transaction', async () => {
    const actor = await insertUser(t.db, { email: 'admin@example.uz', role: 'admin' });

    const entry = await withTx(t.db, (tx) =>
      writeAudit(tx, {
        actorId: actor.id,
        action: 'user.role_change',
        entity: 'user',
        entityId: actor.id,
        before: { role: 'user' },
        after: { role: 'admin' },
        ip: '203.0.113.10',
      }),
    );

    expect(entry.actorId).toBe(actor.id);
    expect(entry.action).toBe('user.role_change');
    expect(entry.before).toEqual({ role: 'user' });
    expect(entry.after).toEqual({ role: 'admin' });

    const rows = await t.db.select().from(auditLog).where(eq(auditLog.id, entry.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.ip).toBe('203.0.113.10');
  });

  it('supports null actorId for anonymous failed logins', async () => {
    const entry = await withTx(t.db, (tx) =>
      writeAudit(tx, {
        action: 'auth.login_failed',
        entity: 'auth',
        after: { reason: 'unknown_email' },
        ip: '127.0.0.1',
      }),
    );

    expect(entry.actorId).toBeNull();
    expect(entry.before).toBeNull();
  });

  it('rolls back the audit entry if the outer transaction fails', async () => {
    const actor = await insertUser(t.db);

    await expect(
      withTx(t.db, async (tx) => {
        await writeAudit(tx, {
          actorId: actor.id,
          action: 'auth.password_change',
          entity: 'user',
          entityId: actor.id,
        });
        throw new Error('simulated failure');
      }),
    ).rejects.toThrow('simulated failure');

    expect(await t.db.select().from(auditLog)).toHaveLength(0);
  });

  it('remains append-only in Postgres', async () => {
    const entry = await withTx(t.db, (tx) =>
      writeAudit(tx, { action: 'auth.login', entity: 'user' }),
    );
    await expectPgError(
      t.db.update(auditLog).set({ action: 'tampered' }).where(eq(auditLog.id, entry.id)),
      PG_ERROR.raiseException,
    );
    await expectPgError(
      t.db.delete(auditLog).where(eq(auditLog.id, entry.id)),
      PG_ERROR.raiseException,
    );
  });
});
