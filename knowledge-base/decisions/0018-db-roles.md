# 0018 Database roles: owner migrates, app has DML only

Status: accepted (plan 020)

## Context

Migrations ran as the app role `myhuquqpro`, which owned every table. A compromised API or SQL injection could `ALTER TABLE audit_log DISABLE TRIGGER`, drop tables or truncate them.

## Decision

- Two roles in the `myhuquqpro` cluster:
  - `myhuquqpro_owner`: LOGIN, no password, not superuser. Owns database `myhuquqpro`, schema `drizzle` and every table, sequence and function. Runs migrations. Connects only over the Unix socket with peer auth mapped from OS user `deploy` (`pg_ident` map `mhp_migrate`); `host ... reject` for it on TCP.
  - `myhuquqpro`: LOGIN, scram password in `api.env`. Owns nothing.
- App grants: `CONNECT` on the database (revoked from `PUBLIC`), `USAGE` on schema `public`, `SELECT, INSERT, UPDATE, DELETE` on tables, `USAGE, SELECT` on sequences. No `TRUNCATE`, `TRIGGER`, `REFERENCES`, `CREATE`, `TEMPORARY`. No access to schema `drizzle`.
- `ALTER DEFAULT PRIVILEGES FOR ROLE myhuquqpro_owner IN SCHEMA public` grants the same table and sequence rights, so new tables need no manual step.
- `audit_log`: app keeps `SELECT, INSERT` only (`UPDATE, DELETE` revoked). The trigger stays; the app cannot disable it (not owner) or skip it (`session_replication_role` is superuser-only).
- Extensions (`citext`, `pgcrypto`, `pg_trgm`, `pg_stat_statements`) are created by `postgres` before the first migration; the `IF NOT EXISTS` lines in migrations become no-ops.
- One idempotent file `deploy/postgres/roles.sql` (run as `postgres`) holds the grants, default privileges and the `audit_log` revoke. Run it at setup, after the first deploy, and after any ownership move.
- Migrator URL: `MIGRATION_DATABASE_URL` in `/etc/myhuquqpro/migrate.env` (`root:deploy`, 640, no secret): `postgresql:///myhuquqpro?host=/var/run/postgresql&user=myhuquqpro_owner`. `release.sh` loads this file, not `api.env`.
- `migrate.ts` uses its own small env schema (`NODE_ENV`, `LOG_LEVEL`, `MIGRATION_DATABASE_URL`, `DATABASE_URL`), not `parseEnv`. URL = `MIGRATION_DATABASE_URL ?? DATABASE_URL`; in production `MIGRATION_DATABASE_URL` is required. `drizzle.config.ts` uses the same fallback.
- Dev and tests keep one superuser URL; nothing changes there.

## Alternatives rejected

- NOLOGIN owner plus a LOGIN migrator that `SET ROLE`s: a third role and a `SET ROLE` in the migrator for no gain on one VPS.
- Owner with a password in `migrate.env`: a secret to store and rotate; peer auth has none, and OS user `myhuquqpro` cannot map to the owner.

## Consequences

- Seeds (`seed:content`, `seed:owner`, `seed:load-users`) run as the app role and must stay DML-only.
- Any migration that needs a superuser (new untrusted extension) is a manual `postgres` step before the release.
- A new append-only table needs its revoke added to `roles.sql` and a rerun.
- Deploy-key holders can still run DDL through a migration; they could already ship any code.
