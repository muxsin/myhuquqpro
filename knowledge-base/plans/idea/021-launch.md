---
id: 021
title: Launch the new site and retire the legacy host
status: idea
depends: [020]
created: 2026-12-02
updated: 2026-12-02
---

# 021 · Launch

## 1. Goal

`myhuquqpro.uz` is served by the VPS, every legacy URL and Search Console property still works, and users know to sign up again. DNS and TLS steps are in [021-launch-server.md](021-launch-server.md).

## 2. Spec and decisions

- ADR 0015: no data migration; users register again; the announcement says so. GA4 `G-R2M82Y3YBG` stays, id from env.
- Spec 10 rebuild notes: legacy URLs 200 at the same path, verification file byte-identical, `maqola-*.html` 301s, same Search Console property.
- Plans 017 (`scripts/seo/check-legacy-urls.sh`), 018 (`scripts/check-dev-frame.sh`), 019 (budgets), 020 (deploy, rollback, alerts).
- Owner defaults that change user-facing behaviour and belong in the announcement: Q2 (demo codes removed), Q6 (coins and progress need an account), Q11 (no same-device duel), Q15, Q16.

## 3. Approach

1. Staging (`staging.myhuquqpro.uz`, `noindex`): full check, load test (plan 019), content review by the owner.
2. Reset staging data, then point the apex DNS at the VPS (server plan). Netlify site `myhuquqprouz` stays untouched for 30 days as the rollback target.
3. Verify in the first hour, watch for 14 days.

Smoke tests are Playwright specs tagged `@smoke` that run against any `BASE_URL`, read-only except one guest demo attempt. They do not create accounts on production; the owner does the signed-in pass by hand.

## 4. Steps

- [ ] `test(e2e): add smoke suite for uz, ru, en` (`front/e2e/smoke/`: home, `/testlar`, a topic, `/maqolalar` and one article, `/shpargalka`, `/legal-english`, `/maslahat`, `/dokon`, `/pro`, `/dev`, the 6 landing pages, `/kirish`; per locale: `<html lang>`, title, hreflang count, no console errors, no 4xx/5xx requests; guest demo starts and the first answer gets feedback)
- [ ] `feat(scripts): add launch preflight` (`scripts/launch/preflight.sh <base-url>`: TLS valid > 30 days, HSTS present, `http://` → 301 `https://`, `www` → 301 apex, `check-legacy-urls.sh`, `check-dev-frame.sh`, robots has no `Disallow: /` line, sitemap URLs all on `https://myhuquqpro.uz`, `/api/health/ready` 200)
- [ ] `feat(deploy): add staging noindex snippet` (`deploy/nginx/snippets/staging-noindex.conf`: `X-Robots-Tag: noindex, nofollow` and `location = /robots.txt` returning `Disallow: /`; included only in the staging server block)
- [ ] `feat(front): add maqola 301s from the live host list` (fills `legacy-redirects.ts` from plan 017; skip if the list is empty)
- [ ] Staging gate (no commit): smoke suite and preflight green on staging; plan 019 staging run green; owner content review signed below.
- [ ] Owner content review (no commit): home copy and FAQ in uz/ru/en; 4 ticker lines; 6 landing pages; 3 articles; 15 shop items and prices; 4 consulting cases; footer contacts and card; PRO offer text; no demo codes, no "Coming soon", no counts that differ from the database.
- [ ] Data reset on the VPS (no commit): drop and recreate the database, migrate, seed content and owner; remove load-test users and attempts.
- [ ] Cutover per 021-launch-server.md, then set GitHub variable `NEXT_PUBLIC_GA_ID=G-R2M82Y3YBG` and redeploy.
- [ ] Post-cutover checks (no commit): preflight and smoke suite on `https://myhuquqpro.uz`; owner signed-in pass (register by email, Google sign-in, practice, notebook star, PRO code from admin, national exam start, link duel between 2 accounts, live duel, course read + stage test, certificate verify page); GA4 Realtime shows page views from 3 routes.
- [ ] Search Console (no commit): property still verified; resubmit `sitemap.xml`; URL Inspection live test on `/` and the 6 landing pages; then daily for 14 days: no rise in 404 or 5xx in the Pages report.
- [ ] `docs: record launch date, release sha and results in this plan and deploy/README.md`

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |
| `front/e2e/smoke/*.spec.ts`, `front/playwright.smoke.config.ts` | e2e | new |
| `scripts/launch/preflight.sh` | root | new |
| `deploy/nginx/snippets/staging-noindex.conf` | deploy | new |
| `front/src/shared/config/legacy-redirects.ts` | shared | filled |
| `deploy/README.md` | deploy | launch record |

## 6. Acceptance criteria

- [ ] `bash scripts/verify.sh changed` passes
- [ ] `code-reviewer` SHIP · `security-reviewer` SECURE
- [ ] knowledge-base and codebase map updated
- [ ] Smoke suite: 0 failures in uz, ru and en on staging and on production
- [ ] `preflight.sh https://myhuquqpro.uz` exits 0 within 1 hour of the DNS switch
- [ ] All 6 landing pages, `/google257f225617b7ee27.html`, `/robots.txt`, `/sitemap.xml`, `/manifest.webmanifest`, 5 icon paths answer 200 on production; every live `maqola-*.html` answers 301 to an existing page
- [ ] Search Console shows the property verified 24 h and 7 days after cutover
- [ ] Uptime monitor: ≥ 99.9% over the first 14 days; no rollback alert unanswered for > 15 min
- [ ] Owner signed-in pass: all 10 flows work, written as a checklist result in this plan
- [ ] Announcement posted in uz, ru, en after the checks pass

## 7. Risks and notes

Rollback: trigger if within 24 h the site is down > 10 min, login or test start fails for all users, or legacy URLs 404. Action: restore the recorded Netlify DNS records (server plan); with TTL 300 most users return in ≤ 10 min. Accounts and attempts made on the VPS in the meantime stay in its database and come back on the next cutover.

Announcement guidance (Telegram channel, site ticker line, 3 languages, owner writes the final words):
- Plain and short, no emoji, no buzzwords (`standards/ui-copy.md`).
- Say what changed: new site at the same address; sign up again (email or Google), old progress, coins and PRO from the old site do not carry over (ADR 0015); old duel links have expired.
- Say what stayed: tests, course, articles, legal help via t.me/Nodirbek_Jalilov.
- Say how to get PRO now: codes from the admin through Telegram; legacy demo codes no longer work (Q2).
- One link to `https://myhuquqpro.uz`, no tracking parameters.

- docs change needed: no doc says how legacy paying PRO users are treated after the reset.
- Staging keeps `APP_URL=https://staging.myhuquqpro.uz` so admin `Origin` checks pass there; it changes to the apex at cutover (server plan).
