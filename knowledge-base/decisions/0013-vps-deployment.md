# 0013 · VPS deployment

**Context.** One plain Ubuntu VPS at Contabo. No containers needed at this size.

**Decision.**
- Host services: PostgreSQL, Redis, nginx (TLS by certbot), two systemd units (`myhuquqpro-api`, `myhuquqpro-web`).
- Releases: GitHub Actions builds on push to `main`, uploads a release, switches a `current` symlink, runs migrations, restarts units. Deploy over SSH with a forced-command key.
- Nightly `pg_dump` with 14-day retention, plus a weekly copy off the server.
- Firewall: only 22, 80, 443. Postgres and Redis bind to localhost.

**Consequences.** `deploy/` holds configs and the runbook. Server-only steps are `-server` plans.
