---
id: 002
title: Build the backend foundation
status: idea
depends: [001]
created: 2026-12-02
updated: 2026-12-02
---

# 002 · Backend foundation

## 1. Goal

`backend/` runs an Express 5 app with validated env, logging, errors, health checks, optional Redis, rate limiting and a test setup, ready for modules.

## 2. Spec and decisions

ADR 0001, 0002, architecture/backend.md, security.md, standards/code.md, standards/testing.md.

## 3. Approach

`createApp(deps)` factory with injected logger, Redis and config so tests run without real services; `server.ts` wires real ones and graceful shutdown. Redis is optional: rate limits fall back to memory.

## 4. Steps

- [ ] Project: `package.json` (exact versions), `tsconfig.json` (strict + extra flags), ESLint flat config (no `any`, no `console`, import rules), Vitest config, `.env.example`.
- [ ] `core/config/env.ts` (Zod, fails fast, never prints values) and `core/config/constants.ts`.
- [ ] `core/logger` (pino, redaction of cookies, tokens, passwords, codes; pretty in dev).
- [ ] `core/http`: `AppError`, error handler, `validate()` middleware, 404.
- [ ] `core/cache/redis.ts` (optional client, background reconnect, ping) and `rate-limit-store.ts` (Redis with memory fallback, 300 ms timeout).
- [ ] `app.ts` pipeline: helmet, rate limit, json 100 kb, cookie-parser, pino-http (server request id), routes, 404, errors.
- [ ] `modules/health` (`/api/health/live`, `/api/health/ready`).
- [ ] `server.ts`: listen on `API_HOST:PORT`, graceful shutdown (close HTTP, Redis, DB pool).
- [ ] `docker-compose.yml` for dev Postgres + Redis; `README.md` with commands.
- [ ] Tests: env parsing, error mapping, 404, body limits (413), malformed JSON (400), rate limit 429, health with and without Redis.

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |
| `backend/package.json`, `tsconfig.json`, `eslint.config.js`, `vitest.config.ts`, `.env.example`, `docker-compose.yml` | backend | new |
| `backend/src/app.ts`, `server.ts` | backend | new |
| `backend/src/core/{config,logger,http,cache}/*` | core | new |
| `backend/src/modules/health/*` | module | new |

## 6. Acceptance criteria

- [ ] `npm run dev` serves `GET /api/health/live` 200 on port 4000.
- [ ] Missing or invalid env stops start-up with the variable name only, never its value.
- [ ] `/api/health/ready` returns 503 when Postgres is down and `redis: false` when Redis is down.
- [ ] Unknown route → 404 `{ error: { code: 'NOT_FOUND' } }`; thrown non-AppError → 500 with generic message, logged.
- [ ] Coverage ≥ 90% lines on `core/`.
- [ ] `bash scripts/verify.sh changed` passes.

## 7. Risks and notes

- Postgres health needs the DB client from plan 003; until then `ready` checks Redis only and 003 adds the DB check.
