---
id: 024
title: Fix issues found on the live domain
status: inprogress
depends: [020]
created: 2026-12-22
updated: 2026-12-22
---

# 024 · Live fixes

## 1. Goal

Every issue found while testing `https://myhuquqpro.uz` on 2026-12-22 (release `58ea24c`) is fixed, shipped and retested.

## 2. Tested

18 public routes in uz, ru and en at 1920 and 390 (108 loads): no console errors, no failed requests, no horizontal overflow, no raw translation keys. All sitemap URLs 200. Guest flows in Chrome: search, demo start, answer, resume, finish, result review, login validation, guards on `/profil` and `/admin`. Signed-in flows are covered by the local E2E suite, not on production (plan 021: no test accounts there).

## 3. Issues

- [x] Deploy blocked since 2026-12-14: shellcheck SC2174 in `release.sh`
- [x] `NEXT_PUBLIC_API_URL` variable without `/api` would break every browser API call in a GitHub build: now fixed to `/api` in `deploy.yml`, socket is same-origin
- [x] API sent a second HSTS policy with `includeSubDomains`
- [x] Port 80 and `www` answers show the nginx version (needs the new config installed on the server)
- [x] Actions run took 7 min and repeated local checks: only build and ship stay
- [x] Container max width 1520 px (owner request)
- [x] 404 page and other single-message screens have no `h1`
- [x] uz menu says "Cheatsheet", the page says "Shpargalka"
- [x] Help pill covers card text on phones and the footer logo at 1440
- [x] Sitemap built in Actions had no topic or article URLs for up to an hour after a deploy: now rendered per request
- [x] Live duel forfeit notice vanished when the finished duel was refetched: the live room now stays mounted after a live finish (a reload still loses the notice, the API returns no finish reason)

## 4. Open, owner

- Deploys from GitHub work since 2026-12-22 (first release `488a6b6`, 1m14s).
- Rate limits: server-side rendering shares one API bucket (120/min) and nginx `location /` has no `limit_req`; needs an architect decision.
- Database content (topics, ticker, articles) is Uzbek only, so ru and en pages show Uzbek content.
- `/video` is empty; Google sign-in is hidden until `NEXT_PUBLIC_GOOGLE_CLIENT_ID` is set.

## 5. Acceptance criteria

- [x] `scripts/gate.sh changed` passes
- [x] `code-reviewer` SHIP · `security-reviewer` SECURE
- [x] knowledge-base and codebase map updated
- [x] Live retest after the release is clean (`8164765`)
