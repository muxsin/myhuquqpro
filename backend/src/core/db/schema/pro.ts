import { index, integer, pgEnum, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { createdAt, id, timestamptz } from '../types.js';
import { users } from './accounts.js';

export const proEventSource = pgEnum('pro_event_source', ['code', 'coins', 'admin']);

export const proCodes = pgTable(
  'pro_codes',
  {
    id: id(),
    codeHash: text('code_hash').notNull().unique(),
    codeHint: text('code_hint').notNull(),
    durationDays: integer('duration_days').notNull(),
    maxUses: integer('max_uses').notNull().default(1),
    usesCount: integer('uses_count').notNull().default(0),
    expiresAt: timestamptz('expires_at'),
    note: text(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    revokedAt: timestamptz('revoked_at'),
  },
  (t) => [index('pro_codes_created_by_idx').on(t.createdBy)],
);

export const proEvents = pgTable(
  'pro_events',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    source: proEventSource().notNull(),
    codeId: uuid('code_id').references(() => proCodes.id, { onDelete: 'restrict' }),
    days: integer().notNull(),
    proUntilAfter: timestamptz('pro_until_after').notNull(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [
    index('pro_events_user_created_idx').on(t.userId, t.createdAt.desc()),
    index('pro_events_code_id_idx').on(t.codeId),
    index('pro_events_created_by_idx').on(t.createdBy),
  ],
);

export type ProCode = typeof proCodes.$inferSelect;
export type NewProCode = typeof proCodes.$inferInsert;
export type ProEvent = typeof proEvents.$inferSelect;
export type NewProEvent = typeof proEvents.$inferInsert;
