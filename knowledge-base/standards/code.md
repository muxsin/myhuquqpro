# Code standards

## TypeScript

- `strict` plus `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noPropertyAccessFromIndexSignature`.
- No `any` (lint error). Unknown data is `unknown`, parsed with Zod.
- `type` over `interface`. `import type` for types.

## Structure

- Front: FSD ([architecture/frontend.md](../architecture/frontend.md)). Backend: domain modules ([architecture/backend.md](../architecture/backend.md)).
- One responsibility per file; ~200 lines soft cap, 300 is a smell.
- Components render, hooks hold logic. Controllers thin, services hold rules, repositories hold queries.
- Promote to `shared`/`core` on the second use. Three similar lines beat a wrong abstraction.
- Constants in one place: `front/src/shared/config/`, `backend/src/core/config/`.

## Behaviour

- Validate all input at the boundary (Zod). Handle every failed request; no empty `catch`.
- Scores, XP, coins, PRO: only in backend services, inside a transaction, with a ledger row.
- Never mutate state in place. Clean up timers, sockets and listeners.
- List keys are stable ids.
- Every user-facing string through i18n in uz, ru, en.
- Server timestamps only (UTC). Show dates in the user's local time.
- Secrets only from env. No `console` in backend code (pino logger).

## Style

- No comments unless the reason is not obvious. No commented-out code.
- No emoji in code, strings or commit messages.
- Prettier formats; ESLint must pass with zero warnings.
