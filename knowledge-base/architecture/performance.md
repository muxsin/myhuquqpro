# Performance and caching

Target: 20–50 concurrent users normally, ~1000 at peak, on one VPS. Budgets are checked before launch (plan 019).

## Budgets

| Measure | Budget |
| --- | --- |
| API p95 at 100 concurrent users (k6) | < 200 ms |
| API p95 at 1000 users over 5 min (k6) | < 500 ms, 0 errors |
| Home page LCP on 4G mobile (Lighthouse) | < 2.0 s |
| JS on first load, public pages | < 250 kB gzip (baseline: 148.7 kB Next 16.5 + React 19 App Router) |
| Lighthouse performance, public pages | ≥ 90 |

## How

- Public pages use Dynamic SSR + Data Cache ([ADR 0016](../decisions/0016-dynamic-ssr-nonce-csp.md)); nginx caches `/_next/static/` for a year (hashed names) and never caches HTML; Next sets `public, max-age=86400` on `logo.png`/icons/manifest.
- Redis cache (`createCache` in `backend/src/core/cache/cache.ts`, keys/TTLs in `keys.ts`): `mhp:<domain>:<view>:<params>`, TTL always set, invalidated on write via `SCAN` + `UNLINK` (never `KEYS`; `mhp:duel:` live state protected), direct DB fallback when Redis is down. Never cache coins, PRO, or attempts in progress.
- Postgres: indexes for every list filter and every foreign key (`0004_perf_indexes.sql`); the leaderboard is an index scan on `users (xp desc, created_at, id)`, cached 30 s.
- Pagination everywhere (keyset for long lists). No unbounded queries.
- Question sets for a quiz are picked in one query (`loadCachedQuestionPool` + Fisher-Yates shuffle in app memory).
- Fonts self-hosted/subsetted (`latin`, `cyrillic`) with `display: swap`; images through `next/image`; no client-side Tailwind CDN; `next/dynamic` for deferred UI (`Toaster`, header user/mobile menus).
- `GATE=full git push` runs Lighthouse CI through `scripts/lighthouse.sh` (`front/lighthouserc.json`, mobile preset, 3-run median across 10 public URLs; local production builds, throwaway seeded database).
- Node: one API process is enough; Next runs `next start` with output `standalone`.

## Load testing

`backend/seed/seed-load-users.ts` (`npm run seed:load-users`, `--clean` to remove) seeds 1000 users (100 PRO), gated by `ALLOW_LOAD_SEED=true` and non-production `APP_URL`. k6 scripts in `backend/load/` (`browse.js`, `practice.js`, `exam-finish.js`, `link-duel.js`, `peak-1000.js`; plus `live-duel.ts` for Socket.IO) run against staging (`staging.myhuquqpro.uz`) after the first deploy (plan 020-server), before launch and after big changes.
