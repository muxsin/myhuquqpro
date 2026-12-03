---
name: new-endpoint
description: Adds a secured Express endpoint to the MyHuquqPro backend — Zod schema, route with rate limit + auth + validation, thin controller, service, Drizzle repository, audit for admin writes, and Supertest tests including 401/403/422 and abuse cases. Use for any new API route.
argument-hint: <METHOD /path and what it does>
---

# New endpoint

Layout: `backend/src/modules/<domain>/`. Contract table: `knowledge-base/architecture/api.md`.

- `<domain>.schema.ts` — Zod request (body, query, params) and response. The contract the front mirrors.
- `<domain>.routes.ts` — `router.<method>(path, [rateLimit], requireAuth | requireAdmin, validate(schema), controller.x)`. Public reads have no auth but still validate and limit.
- `<domain>.controller.ts` — read `req`, call the service, send the response. No logic.
- `<domain>.service.ts` — rules; throws `AppError('NOT_FOUND' | 'CONFLICT' | …)`. Ownership checks here.
- `<domain>.repository.ts` — Drizzle queries only; filters `deleted_at is null`; parameterised always.
- Mount under `/api/<domain>` in `src/app.ts`.

Rules:

- Lists: `page`, `size` (≤ 50) or a cursor; return `{ items, total, page, size }`. Index every filter and sort.
- Cookie-auth writes pass the same-origin check (`require-same-origin.ts`).
- Admin writes call `write-audit.ts` in the same transaction; content deletes are soft. Public content writes trigger revalidation tags (`core/revalidate/tags.ts`).
- Scores, XP, coins, PRO → `core-developer`.
- Constants in `src/core/config/`. No `any`, no `console`.

Tests (`<domain>.routes.test.ts`, Supertest + real Postgres):

- 200/201; 422 invalid input; 401 no session; 403 wrong role or not owner; 404; 409 duplicate.
- Abuse: other users' ids, unknown fields stripped, oversized values, double submit, SQL-looking input.

Then: `sync-types` for the front, update `api.md` if the contract table changed, and the codebase map.
