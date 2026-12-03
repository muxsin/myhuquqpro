---
name: new-table
description: Adds a Postgres table to the MyHuquqPro backend with Drizzle — typed schema, constraints, indexes, soft delete, a generated migration and tests. Use when a new table or column from the spec is needed.
argument-hint: <table name and its columns from the spec>
---

# New table

1. Take columns exactly from `knowledge-base/architecture/database.md` and the spec (names, types, null, unique, enums). A table not listed there → architect first, then update `database.md`.
2. File: `backend/src/core/db/schema/<area>.ts` (one file per area). Export the table and its inferred types (`$inferSelect`, `$inferInsert`).
3. Conventions:
   - Ids: UUID v7 by default; seeded legacy content keeps its text id.
   - Translatable text: `jsonb` typed as `I18nText` (`uz` required).
   - `created_at`, `updated_at` default `now()`, set by the server. Users and content get `deleted_at`.
   - Money is integer UZS; coins and XP are integers with check constraints (`coins >= 0`).
   - Enums as `text` with a check or `pgEnum`, shared with the Zod schema.
   - Foreign keys with explicit `on delete`.
4. Indexes: every foreign key, every list filter and sort, partial unique indexes `where deleted_at is null` for business keys.
5. Migration: `npx drizzle-kit generate` from `backend/`; review the SQL; never edit an applied migration.
6. Tests: constraints reject bad rows, unique keys hold, soft-deleted rows are not returned by repositories, the migration applies on an empty database.
7. Update `database.md` and the codebase map.
