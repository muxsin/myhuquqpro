import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { useTestDb } from '../../../tests/setup/db.js';

const t = useTestDb();

describe('createDb', () => {
  it('applies the statement and idle-in-transaction timeouts to its connections', async () => {
    const result = await t.db.execute<{ statement: string; idle: string }>(
      sql`select current_setting('statement_timeout') as statement,
        current_setting('idle_in_transaction_session_timeout') as idle`,
    );
    expect(result.rows[0]).toEqual({ statement: '5s', idle: '10s' });
  });
});
