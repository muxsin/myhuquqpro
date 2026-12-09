# Backend architecture

Express 5 app built by `createApp(deps)` in `src/app.ts`; `src/server.ts` wires Postgres, Redis, Socket.IO and graceful shutdown. Dependencies are injected so tests run without real services.

## Layout

```
backend/
  src/
    app.ts, server.ts
    core/
      config/        env.ts (Zod, fails fast, never prints values), constants
      logger/        pino with redaction
      http/          AppError, error handler, validate(), async handler, require-same-origin.ts
      db/            drizzle client, schema/, migrations/, transaction helper
      cache/         redis client (optional), cache helpers, rate-limit store
      auth/          sessions, tokens, cookies, requireAuth, requireAdmin, password, google
      audit/         write-audit.ts (audit_log row inside the write's transaction)
      revalidate/    revalidate.ts (posts tags to the front), tags.ts (entity → tags)
      mail/          SMTP sender and templates
      realtime/      Socket.IO server, auth handshake
    modules/<domain>/
      <domain>.routes.ts · .controller.ts · .service.ts · .repository.ts · .schema.ts · tests
  seed/              content/ (JSON, from legacy), schemas, seed-content.ts, seed-owner.ts, seed-dev.ts
  scripts/           extract-legacy.ts, e2e-server.ts (local E2E API with mocked mail/Google)
```

Domains: `auth`, `users`, `topics`, `questions`, `practice`, `exams`, `course`, `duels`, `progress` (xp, coins, leaderboard), `pro`, `shop`, `articles`, `media` (video, audio), `cheatsheets`, `legal-english`, `consulting`, `site` (ticker, settings), `search`, `admin`.

Modules never import each other's internals. Shared needs move to `core/`. A module may call another module's exported service.

## Request pipeline

`helmet` (API headers only; page CSP is in Next, [security.md](security.md)) → rate limit (Redis store, memory fallback) → `express.json` (100 kb default; per route: question import 5 MB, admin articles 256 kb; the global parser skips those paths and each route parses its body only after auth, admin, same-origin and the limiter) → `cookie-parser` → `pino-http` (server-generated request id) → routes → 404 → error handler.

## Errors

`AppError(code, message, details?)` maps to status. Response: `{ error: { code, message, details? } }`. Anything else is a logged 500 with a generic message.

## Data rules

- Postgres is the source of truth. Redis is optional: the API starts and serves without it, slower. Live duels need it (503 `LIVE_UNAVAILABLE` without it).
- Coins, XP and PRO change only inside a transaction that writes a `ledger` or `pro_events` row (one `ledger` table for coins and XP).
- Soft delete for users and content. `created_at`/`updated_at` from the server.
- Admin writes are logged in `audit_log` (actor, action, entity, before/after).

## Env

Every var is validated in `core/config/env.ts` and listed in `.env.example`. Env files load via Node `--env-file-if-exists=.env` (`dev`, `start`).

Current (`core/config/env.ts`, `.env.example`): `NODE_ENV`, `PORT`, `API_HOST`, `DATABASE_URL`, `REDIS_URL`, `TRUST_PROXY`, `LOG_LEVEL`, `RATE_LIMIT_PER_MINUTE`, `JWT_ACCESS_SECRET`, `ACCESS_TOKEN_TTL_MINUTES`, `REFRESH_TOKEN_TTL_DAYS`, `COOKIE_SECURE`, `GOOGLE_CLIENT_ID`, `APP_URL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`, `OWNER_EMAIL`, `OWNER_PASSWORD`.

Later plans add: `REVALIDATE_URL`, `REVALIDATE_SECRET`.

## Tests

Shared fakes (test app, fake Redis, captured logger) live in `backend/tests/helpers/`; see [codebase-map/backend.md](../codebase-map/backend.md).

## Health

`GET /api/health/live` (process up), `GET /api/health/ready` (Postgres and Redis booleans, 503 if Postgres is down).
