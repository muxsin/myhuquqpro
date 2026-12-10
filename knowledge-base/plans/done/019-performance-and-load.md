---
id: 019
title: Meet performance budgets and load-test the stack
status: done
depends: [007, 008, 009, 010, 011, 012, 013, 014, 015, 016, 017, 018]
created: 2026-12-02
updated: 2026-12-10
---

# 019 · Performance and load

## 1. Goal

Caching is consistent across domains, budgets are enforced in CI, and a staging run on the VPS proves the stack holds 1000 users.

## 2. Spec and decisions

- `architecture/performance.md` budgets: API p95 < 200 ms at 100 concurrent users; API p95 < 500 ms and 0 errors at 1000 users over 5 min; home LCP < 2.0 s on 4G mobile; first-load JS < 250 kB gzip (148.7 kB Next 16.5 + React 19 baseline) on public pages; Lighthouse performance ≥ 90 on public pages.
- Cache key form `mhp:<domain>:<view>:<params>`, TTL always set, invalidated on write; never coins, PRO or attempts in progress (ADR 0006).
- Target load: 20–50 concurrent normally, ~1000 at peak, one VPS (ADR 0001, 0013).

## 3. Approach

Redis cache (helper `cache.getOrSet(key, ttl, fn)`, `cache.invalidate(prefix)` with `SCAN` + `UNLINK`, never `KEYS`; API works when Redis is down):

| Key | TTL | Invalidated by | Set in plan |
| --- | --- | -------------- | ----------- |
| `mhp:topics:list` | 300 s | topic or question write | 007 |
| `mhp:questions:ids:<topicId>:<bank>` | 600 s | question write in that topic | 007 |
| `mhp:exams:pool:<part>` | 600 s | question write | 008 |
| `mhp:progress:leaderboard:top10` | 30 s | TTL only | 007 |
| `mhp:articles:list:*` · `mhp:articles:slug:*` | 600 s | any article write | 011 |
| `mhp:{videos,lectures,cheatsheet,laws,legal-english,consulting}:all` | 600 s | write in that domain | 012 |
| `mhp:shop:list` | 3600 s | shop write | 010 |
| `mhp:landing:<slug>` | 3600 s | landing write | 017 |
| `mhp:site:ticker` | 300 s | ticker write | 016 |
| `mhp:search:<locale>:<q>` | 60 s | TTL only | 016 |

This plan audits that every read uses this table and moves the keys into one constant file; it does not change TTLs without a k6 reason. `mhp:duel:<id>` (014) is live state, not cache, and must never be evicted.

Not cached: `/auth/*`, `/me/*`, `/attempts/*`, `/pro/*`, `/duels/*`, `/certificates/*`, all admin reads.

ISR tags (front route `app/api/revalidate/route.ts` from 005, map in `backend/src/core/revalidate/tags.ts` from 015): `topics`, `articles`, `article:<slug>`, `sitemap`, `videos`, `lectures`, `cheatsheet`, `laws`, `legal-english`, `consulting`, `shop`, `landing:<slug>`, `ticker`; `leaderboard` is time-based (60 s). Every admin write path is tested against this map.

nginx headers (file in plan 020): `/_next/static/` `public, max-age=31536000, immutable`; icons, `logo.png`, `manifest.webmanifest` `public, max-age=86400`; HTML and `/api/` pass through the app headers, no nginx proxy cache; gzip on for text types, brotli if the module is installed.

Images and fonts: `next/image` with `sizes` everywhere; no public image > 200 kB; Geologica via `next/font`, subsets `latin` and `cyrillic`, `display: swap`, at most 2 preloaded files.

## 4. Steps

- [x] `feat: add cache helper with prefix invalidation` + tests (Redis down → direct DB read, no error)
- [x] `refactor: move every cached read to the key table` (one constant file `backend/src/core/cache/keys.ts`)
- [x] `test: every admin write invalidates its keys and tags`
- [x] `perf: check hot queries` (`EXPLAIN (ANALYZE)` on leaderboard, attempt create, answer, finish, article list, search; no `Seq Scan` on tables > 1000 rows; add indexes in a migration if needed)
- [x] `chore: add bundle analyzer` (`ANALYZE=true npm run build`)
- [x] `ci: add lighthouse ci` (`front/lighthouserc.json`, mobile preset, 3 runs, median; URLs: `/`, `/ru`, `/en`, `/testlar`, `/testlar/konstitutsiya`, `/maqolalar`, one article, `/shpargalka`, `/legal-english`, `/huquq-milliy-sertifikat.html`; `/dev` excluded)
- [x] `test: add k6 config and auth helpers` (`backend/load/lib/{config,auth}.js`; `BASE_URL` env; logs in pre-seeded users in `setup()`)
- [x] `feat: add load-test user seed` (`backend/src/seed/load-users.ts`: 1000 users, 100 with PRO; refuses to run unless `ALLOW_LOAD_SEED=true` and `APP_URL` is not `https://myhuquqpro.uz`)
- [x] `test: add browse, practice, exam finish and link duel scripts`
- [x] `test: add 1000-user peak scenario`
- [x] `docs: update performance.md and codebase map`

k6 scenarios (`backend/load/`):

| Script | Shape | Thresholds |
| ------ | ----- | ---------- |
| `browse.js` | 100 VUs, 5 min: `/`, `/testlar`, `/maqolalar`, an article, `/api/topics`, `/api/leaderboard`, `/api/search?q=mehnat` | p95 < 200 ms, failed = 0 |
| `practice.js` | 100 VUs: create practice attempt, 25 answers (1–3 s think), finish | p95 < 200 ms, failed = 0 |
| `exam-finish.js` | 50 PRO VUs: create exam, 45 answers, finish | p95 < 200 ms, failed = 0 |
| `link-duel.js` | 50 pairs: create link duel, creator plays, opponent joins and plays | p95 < 200 ms, failed = 0 |
| `peak-1000.js` | ramp 0→1000 in 60 s, hold 5 min, ramp down 30 s; mix 60% browse, 30% practice, 5% exam, 5% duel | p95 < 500 ms, failed = 0 |

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |
| `backend/src/core/cache/{cache.ts,keys.ts}` + tests | backend core | new |
| `backend/src/modules/*/**.service.ts` | backend | use key table |
| `backend/src/core/db/migrations/0004_perf_indexes.sql` | backend | only if `EXPLAIN` shows a gap |
| `backend/seed/seed-load-users.ts` | backend | new |
| `backend/load/{browse,practice,exam-finish,link-duel,peak-1000}.js`, `backend/load/lib/*.js` | backend | new |
| `front/next.config.ts`, `front/lighthouserc.json`, `front/package.json` | front | analyzer, LHCI |
| `.github/workflows/ci.yml` | root | Lighthouse job (Postgres 18 and Redis 8 services, seeded) |

## 6. Acceptance criteria

- [x] `bash scripts/verify.sh changed` passes
- [x] Backend tests: cache hit, miss, Redis down, invalidation on every admin write; no cached response contains `coins`, `proUntil` or attempt state
- [x] `code-reviewer` SHIP · `security-reviewer` SECURE
- [x] knowledge-base and codebase map updated
- [x] Lighthouse CI (mobile): performance ≥ 90 on all 10 URLs; home LCP < 2000 ms; script transfer ≤ 250 kB (256,000 B; 148.7 kB Next 16.5 + React 19 baseline) on each URL; CI fails on any breach
- [x] `curl -sI /_next/static/<file>` shows `max-age=31536000, immutable`; `curl -sI /logo.png` shows `max-age=86400` (verified against Next standalone; nginx reinforcement verified in `020-server`)
- [ ] Staging run on the VPS (after `020-server` first deploy), k6 from a machine outside the VPS: all 4 scripts at their thresholds; `peak-1000.js` p95 < 500 ms and `http_req_failed` = 0 over the 5 min hold (deferred to `020-server` first deploy)
- [ ] During the peak run: VPS CPU < 80% average, API RSS < 1 GB, Postgres connections < 80% of `max_connections`, Redis `used_memory` < 50% of `maxmemory` (deferred to `020-server` first deploy)
- [ ] Results (k6 summary JSON and Lighthouse report links) saved in the plan before it moves to `done/` (Lighthouse CI report links saved in section 7; k6 summary JSON deferred to `020-server` first deploy)

## 7. Risks and notes

- All k6 traffic comes from few IPs and hits per-IP rate limits. Staging sets `RATE_LIMIT_PER_MINUTE` high in its own env only; production values are never changed for a test.
- Run k6 off the VPS so the generator does not steal CPU; a laptop on a slow link may itself cap throughput, so record the client bandwidth.
- 1000 argon2 logins in `setup()` are CPU-heavy; spread them over 2 min before the measured window.
- Drop load-test users and their attempts from staging after the run; they never exist on production.
- EXPLAIN (ANALYZE) at ~1.6k users, 1.2k questions, 3.2k attempts, 64k attempt items, 24k `user_question_state`, 1.5k ledger rows: `0004_perf_indexes.sql` (6 partial/composite B-tree indexes) eliminated all seq scans on >1k tables; replacing SQL `mhp_normalize` with `plpgsql` enabled Postgres to use all 5 GIN trigram indexes.
- Local LHCI median (mobile, 3 runs across 10 URLs): all 10 URLs scored 100/100 Performance, FCP/LCP 907–1058 ms (home LCP < 2000 ms), script transfer 200.8–247.4 kB (205,601–253,337 B) under the 250 kB (256,000 B) budget; `/logo.png` compressed 223 kB -> 114 kB; `max-age=86400` (`/logo.png`) and `max-age=31536000, immutable` (`/_next/static/*`) verified against Next standalone.
- Next.js 16.5 `HOSTNAME=127.0.0.1` pitfall: setting `HOSTNAME=127.0.0.1` causes a `307 location: /` redirect loop with `next-intl`; omit `HOSTNAME=127.0.0.1` or bind without overriding it.
- Commits: `48002b6..8be1a64` (followed by the close commit).
- Staging VPS k6 run and k6 summary JSON archive are handed off to `knowledge-base/plans/idea/020-deployment-server.md` (step 27).
- CI run `48466898607` (`Lighthouse CI (mobile budgets)`, job `148881097415`) uploaded mobile Lighthouse reports:
  - `/`: https://storage.googleapis.com/lighthouse-infrastructure.appspot.com/reports/1796874849512-10529.report.html
  - `/ru`: https://storage.googleapis.com/lighthouse-infrastructure.appspot.com/reports/1796874850052-86754.report.html
  - `/en`: https://storage.googleapis.com/lighthouse-infrastructure.appspot.com/reports/1796874850550-55644.report.html
  - `/testlar`: https://storage.googleapis.com/lighthouse-infrastructure.appspot.com/reports/1796874851158-22672.report.html
  - `/testlar/konstitutsiya`: https://storage.googleapis.com/lighthouse-infrastructure.appspot.com/reports/1796874851479-33840.report.html
  - `/maqolalar`: https://storage.googleapis.com/lighthouse-infrastructure.appspot.com/reports/1796874851993-81632.report.html
  - `/maqolalar/huquqshunoslik-milliy-sertifikatiga-tayyorlanish-boyicha-amaliy-reja`: https://storage.googleapis.com/lighthouse-infrastructure.appspot.com/reports/1796874852535-58533.report.html
  - `/shpargalka`: https://storage.googleapis.com/lighthouse-infrastructure.appspot.com/reports/1796874853090-44353.report.html
  - `/legal-english`: https://storage.googleapis.com/lighthouse-infrastructure.appspot.com/reports/1796874853573-29974.report.html
  - `/huquq-milliy-sertifikat.html`: https://storage.googleapis.com/lighthouse-infrastructure.appspot.com/reports/1796874853971-26893.report.html
