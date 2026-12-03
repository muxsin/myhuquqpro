---
id: 003
title: Create the database schema and migrations
status: done
depends: [002]
created: 2026-12-02
updated: 2026-12-03
---

# 003 · Database foundation

## 1. Goal

Every table in architecture/database.md exists through committed Drizzle migrations, with indexes, constraints and a test database per test worker.

## 2. Spec and decisions

ADR 0004, 0008, 0009; architecture/database.md; spec 02–10 data sections.

## 3. Approach

One schema file per area under `core/db/schema/`. A shared `I18nText` column type (jsonb with Zod validation, `uz` required). Transaction helper used by every money-like write. Tests run against real Postgres (testcontainers), one database per Vitest worker, migrated once.

## 4. Steps

- [x] `drizzle.config.ts`, `core/db/client.ts` (pool 10, statement timeout 5 s), `core/db/tx.ts`, health ready check for Postgres (503 when down), DB pool added to `server.ts` shutdown closers.
- [x] `core/db/types.ts`: `I18nText`, UUID v7 default, timestamps helper, soft-delete helper.
- [x] Schema: `accounts.ts` (users, refresh_tokens, password_resets).
- [x] Schema: `content.ts` (topics, questions, scenario_sets, lectures, cheatsheet_items, laws, legal_terms, collocations, consulting_cases, articles, videos, landing_pages, shop_items, site_settings).
- [x] Schema: `activity.ts` (attempts, attempt_items, user_question_state, ledger, course_progress, certificates, duels, duel_participants).
- [x] Schema: `pro.ts` (pro_codes, pro_events) and `audit.ts` (audit_log, append-only via trigger that rejects UPDATE/DELETE).
- [x] Constraints: `coins >= 0`, unique ledger (user_id, reason, ref_id), unique pro_events (code_id, user_id), unique certificates.attempt_id, enums as Postgres enums.
- [x] Indexes from database.md.
- [x] Generate and commit the first migration; `npm run db:migrate`, `db:generate`, `db:studio` scripts.
- [x] Test setup: testcontainers Postgres, per-worker database, truncate helper.
- [x] Tests: constraints reject negative coins, duplicate ledger rows, audit updates; I18nText rejects missing `uz`.
- [x] Update database.md with anything that changed.

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |
| `backend/drizzle.config.ts` | backend | new |
| `backend/src/core/db/{client,tx,types}.ts` | core | new |
| `backend/src/core/db/schema/*.ts` | core | new |
| `backend/src/core/db/migrations/*` | core | generated |
| `backend/tests/setup/*` | tests | new |

## 6. Acceptance criteria

- [ ] (not run, no Docker) `npm run db:migrate` on an empty database creates all tables; running it twice is a no-op.
- [ ] (not run, no Docker) Schema tests listed above pass.
- [x] (unit-tested with a mocked pool) `/api/health/ready` reports `postgres: true`.
- [ ] (DB project skipped by owner) Full backend tests run in parallel workers without cross-talk.

## 7. Risks and notes

- Tables for later features exist from the start; plans 006–015 may add columns through new migrations, never by editing old ones.
- `citext` and `pgcrypto` extensions enabled in the first migration.
- Known gaps: DB tests (`npm run test:db`) not yet run, no Docker on the dev machine; the logger filters only the `err` key; some Postgres error messages can echo input values.
- Closed 2026-12-03 by owner decision without DB tests; commits 8ac488f..5e80a19. Run `npm run test:db` once a container runtime exists.
