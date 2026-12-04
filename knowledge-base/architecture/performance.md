# Performance and caching

Target: 20–50 concurrent users normally, ~1000 at peak, on one VPS. Budgets are checked before launch (plan 019).

## Budgets

| Measure                                   | Budget         |
| ----------------------------------------- | -------------- |
| API p95 at 100 concurrent users (k6)      | < 200 ms       |
| API p95 at 1000 users over 5 min (k6)     | < 500 ms, 0 errors |
| Home page LCP on 4G mobile (Lighthouse)   | < 2.0 s        |
| JS on first load, public pages            | < 150 kB gzip  |
| Lighthouse performance, public pages      | ≥ 90           |

## How

- Public pages use Dynamic SSR + Data Cache ([ADR 0016](../decisions/0016-dynamic-ssr-nonce-csp.md)); nginx caches `/_next/static/` for a year (hashed names) and never caches HTML.
- Redis cache (`mhp:<domain>:<view>:<params>`, TTL always set, invalidated on write): topic list, question ids per topic, article lists, leaderboards (30 s). Never coins, PRO, or attempts in progress.
- Postgres: indexes for every list filter and every foreign key; the leaderboard is an index scan on `users (xp desc)`, cached 30 s.
- Pagination everywhere (keyset for long lists). No unbounded queries.
- Question sets for a quiz are picked in one query (`ORDER BY random()` replaced by precomputed shuffles or `TABLESAMPLE` for large tables).
- Fonts self-hosted with `display: swap`; images through `next/image`; no client-side Tailwind CDN.
- Node: one API process is enough; Next runs `next start` with output `standalone`.

## Load testing

k6 scripts in `backend/load/`: browse public pages, run a practice session, finish an exam, play a link duel. Run against staging (`staging.myhuquqpro.uz`) after the first deploy (plan 020-server), before launch and after big changes.
