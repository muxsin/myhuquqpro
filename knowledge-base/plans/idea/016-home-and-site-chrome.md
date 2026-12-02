---
id: 016
title: Build the home page and site chrome
status: idea
depends: [007, 011, 012]
created: 2026-12-02
updated: 2026-12-02
---

# 016 · Home and site chrome

## 1. Goal

`/` shows real, server-rendered sections (test entry, topics, DTM calculator, leaderboard, FAQ, sections hub, global search), and every public page has the final header, ticker, footer and Telegram help button.

## 2. Spec and decisions

- Spec 03 "Home test entry points": timer select 0/15/30 (default)/45/90 min for demo and topic practice only; demo 25 questions; national exam 45 q / 90 min (PRO); quick stats; 12-topic grid; DTM calculator; leaderboard top 10; sections hub.
- DTM rules (spec 03 L13): grade A+ = 93, A = 93, B+ = 79, B = 70, C+ = 60, C = 51; 2nd subject clamped 0–63; mandatory subjects (one field, sum of 3) clamped 0–33; total with 1 decimal, max 189. Not linked to user results.
- Spec 09: ticker from `site_settings.ticker`, URL used only if `http(s)://`; floating "Huquqiy yordam" bottom-left to t.me/Nodirbek_Jalilov; footer sources strip and contacts; search min 2 chars, 5 questions, 4 cheatsheet rows, 4 laws, 3 articles.
- Spec 11 fixed list: no fake leaderboard rows, no fake weather, no stale counts. ui-copy.md: no invented numbers, no placeholder blocks ("Ekspertlar jamoasi" slots are not built).
- Q2: no demo code printed in quick stats. Q4: all UI strings in uz/ru/en. Q6: personal stats only when signed in. Q15: no top bar clock or weather. Q16: donate card in footer only.
- ADR 0006 (home ISR), ADR 0008 (no answers or explanations in search results), ADR 0012 (locales).
- Components: `SiteHeader`, `SiteFooter`, `MobileTabBar`, `TopicCard`, `LeaderboardList`, `SearchInput` (500 ms debounce), `EmptyState`, `ErrorState`, `Skeleton`. Nav per `design-system/patterns.md`.

## 3. Approach

- Home is an ISR server component (`revalidate` via tags `topics`, `leaderboard`, `ticker`). Client islands only where needed: timer select + start buttons, quick stats (session), search, DTM calculator, "my place" row.
- Search is a new backend module `search` (Postgres `pg_trgm` over normalised text, apostrophe variants `' ʻ ʼ ‘ ’ \`` folded). It returns ids, titles and deep links only. Questions: bank `practice` and `is_active` only (no `cert_*` per plan 008, no `legal_en` per plan 012), linked to `/testlar/<topicId>`; articles to `/maqolalar/<slug>`; cheatsheet to `/shpargalka#cs-<position>`; laws to `/maslahat#law-<position>`; terms to `/legal-english#<id>` (anchors from plan 012). Home reads `?q=` so `WebSite` SearchAction (plan 017) can target it.
- Ticker: `GET /ticker` returns `{ lines: { text, url | null }[] }`; URLs re-validated on read with `new URL()` and scheme `https:`/`http:` only. Rendered as text nodes; links `target="_blank" rel="noopener noreferrer nofollow"`. CSS marquee at about 40 px/s, pauses on hover and focus, has a pause button; `prefers-reduced-motion: reduce` shows a static, wrapped list. Hidden when empty.
- All contacts (phone, email, Telegram, Instagram, card, card holder) live in `front/src/shared/config/contacts.ts`.
- Alternatives: client-only home (fails LCP and SEO); search in the browser over a dump (the legacy bug, leaks content size).

## 4. Steps

- [ ] `feat(backend): add search module with trigram indexes` (migration: `pg_trgm`, `mhp_normalize()` SQL function, GIN indexes; `GET /search?q=` Zod: q 2–100 chars after trim; limits 5/4/4/3/4; rate limit 30/min per IP; Redis `mhp:search:<locale>:<q>` 60 s)
- [ ] `test(backend): search success, 422, rate limit, no answer fields`
- [ ] `feat(backend): add ticker read endpoint` in `site` module with `parseTickerLine()` shared with admin write (plan 015); Redis `mhp:site:ticker` 300 s, invalidated on write
- [ ] `feat(front): finish site footer` (contacts only from `shared/config/contacts.ts` of plan 005, add Instagram and card holder there if missing; sources strip: Lex.uz, Huquqiyportal.uz, Regulation.gov.uz, My.gov.uz, Telegram, Instagram; columns: brand + "Huquqiy maslahatchi: Nodirbek Jalilov", contacts, donate card with copy button; "Developed by Muxsinjon" link to `/dev`)
- [ ] `feat(front): finish site header` (nav per patterns.md, `LanguageSwitch`, `CoinBalance` + rank chip when signed in, sheet below 1024)
- [ ] `feat(front): add news ticker widget with reduced-motion fallback`
- [ ] `feat(front): add telegram help button` (bottom-left, 16 px above `MobileTabBar` on < 768, hidden on `/admin/*` and `/dev`)
- [ ] `feat(front): add dtm calculator` (`calcDtmScore()` pure function + unit tests, then UI)
- [ ] `feat(front): add home test entry, quick stats and topic grid`
- [ ] `feat(front): add global search feature`
- [ ] `feat(front): add home leaderboard, faq with FAQPage json-ld, sections hub`
- [ ] `test(front): home and chrome states, e2e at 1440/768/390`
- [ ] `docs: update spec 09, architecture/api.md and codebase map`

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |
| `backend/src/modules/search/search.{routes,controller,service,repository,schema}.ts`, `search.test.ts` | backend | new |
| `backend/src/core/db/migrations/<n>_search_trgm.sql` | backend | new |
| `backend/src/modules/site/ticker.{routes,service,lib}.ts`, `ticker.test.ts` | backend | new or extend |
| `front/app/[locale]/page.tsx` | route | home, metadata via plan 017 helper |
| `front/src/views/home/ui/*.tsx` | views | sections layout |
| `front/src/widgets/{site-header,site-footer,news-ticker,help-button,home-test-entry,quick-stats,topic-grid,home-faq,sections-hub}/` | widgets | new or extend |
| `front/src/features/{global-search,dtm-calculator}/` | features | new |
| `front/src/entities/site/api/get-ticker.ts` | entities | new |
| `front/src/shared/config/contacts.ts` | shared | extend (from 005) |
| `front/src/shared/lib/seo/json-ld.tsx` | shared | new (escapes `<`; reused by 017) |
| `front/src/shared/i18n/messages/{uz,ru,en}.json` | shared | home, footer, search, ticker, faq keys |
| `front/e2e/home.spec.ts` | e2e | new |

## 6. Acceptance criteria

- [ ] `bash scripts/verify.sh changed` passes
- [ ] Backend tests: success, 404 unknown route, 422 (q of 1 char, q of 101 chars, unknown param stripped), abuse (31st request in a minute gets 429, `%` and `_` in q are literal)
- [ ] Front: states (loading, empty, error, locked), uz/ru/en, 1440/768/390, no console errors
- [ ] `code-reviewer` SHIP · `security-reviewer` SECURE
- [ ] knowledge-base and codebase map updated
- [ ] `calcDtmScore`: (A+, 63, 33) = 189.0; (B+, 40, 20) = 139.0; (C, 70, -5) = 114.0 (clamped to 63 and 0); (C, 12.34, 0) = 63.3
- [ ] Search never returns `cert_*` or `legal_en` questions; response has no `correctIndex`, `options`, `explanation`, `acceptedAnswers` keys; "mehnat" returns at most 5/4/4/3/4 items, each with a working link
- [ ] Ticker line `x | javascript:alert(1)` renders as plain text with no anchor; text `<img src=x onerror=alert(1)>` renders literally; with reduced motion the track has `animation-name: none`
- [ ] Timer select defaults to 30; demo start sends `{ kind: 'demo', timerMinutes }`; exam button shows `ProLock` for non-PRO users
- [ ] Quick stats show topic count from `GET /topics` (12 after seed); no PRO code text anywhere on the page
- [ ] Leaderboard with 0 ranked users shows `EmptyState`, never placeholder rows
- [ ] FAQ shows exactly 4 items; FAQPage JSON-LD has 4 `Question` entries and passes the Rich Results test
- [ ] `rg "514 71 48|jnbek93|8600 3329|lex_line24" front/src` matches only `shared/config/contacts.ts`
- [ ] No request to `api.open-meteo.com`; no clock element; no "Ekspertlar" block
- [ ] Home first-load JS < 150 kB gzip; help button `href` is exactly `https://t.me/Nodirbek_Jalilov` and does not overlap `MobileTabBar` at 390

## 7. Risks and notes

- docs change needed: `api.md` `GET /auth/me` must also return `attempts_count`, `best_percent`, `best_grade` (columns exist in `users`) for quick stats.
- docs change needed: `backend.md` L24 domain list lacks `search`.
- docs change needed: spec 09 does not list the 4 FAQ texts; take them from legacy L548 (grep that range only), drop stale counts and demo codes, owner reviews in plan 021.
- Question hits match question text only, not explanations, so search cannot hint answers (ADR 0008 over spec 03 L11).
- Plan 015 validates ticker writes (`url` https only); this plan owns `GET /ticker` and re-checks URLs on read (http and https, per spec 09), so old rows stay safe.
- Footer label for Nodirbek Jalilov changes from "Loyiha rahbari" to his real role per `standards/ui-copy.md`.
