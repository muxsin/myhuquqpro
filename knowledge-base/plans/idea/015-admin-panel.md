---
id: 015
title: Build the admin panel for users, PRO codes and content
status: idea
depends: [007, 008, 009, 010, 011, 012, 013, 014]
created: 2026-12-02
updated: 2026-12-02
---

# 015 · Admin panel

## 1. Goal

Admins manage users, PRO codes and every content table from `/admin/*` in the reference-kit shell. Each change is enforced by the API, written to `audit_log`, and visible on public pages through revalidation.

## 2. Spec and decisions

- spec/08-admin (Rebuild notes), api.md Admin, security.md (Origin, audit), database.md, design-system patterns "Admin shell" and components `Sidebar`, `Toolbar`, `FilterPanel`, `DataTable`.
- Q14: admins are the owner plus jnbek93@gmail.com, both seeded. There is no role editor in the UI. The owner (`is_owner`) cannot be blocked, and no admin can block themselves.
- Q1: a new code defaults to 30 days. Q3: max uses defaults to 1, and the admin can raise it. Q2: no public demo codes.
- Q7: articles are admin-only. 015 adds the UI over 011's endpoints.
- Legacy "admin is always PRO" is handled by 010's `isActive` (role admin).
- "Shop and coins stay as they are": shop items are editable but there are no new shop features. No coin adjustment by admin.

## 3. Approach

`modules/admin/admin.router.ts` mounts every `<domain>.admin.routes.ts` under `/api/admin` behind `requireAuth`, `requireAdmin`, `requireSameOrigin` (writes) and an admin rate limit of 300 per minute. Each domain keeps its own admin routes and calls its own service. Every write runs in a transaction with `writeAudit(tx, { action, entity, entityId, before, after, ip })` and then calls `revalidate(tags)`. Simple lists (cheatsheet, laws, collocations, cases, videos) share one front pattern: `DataTable` plus a side `Sheet` form plus drag reorder that posts the ordered ids.
Rejected: one big admin module that reaches into other modules' repositories (breaks module rules). A generic schema-driven CRUD engine (harder to validate per table).

## 4. Steps

- [ ] `feat: admin router and guards`: `admin.router.ts`, `core/http/require-same-origin.ts` (403 if `Origin` ≠ `APP_URL` on POST, PUT, PATCH or DELETE), and `core/audit/write-audit.ts` (secrets and code plaintext never stored). Both come from 011, and this step mounts them for all admin routes.
- [ ] `feat: admin shell`: `widgets/admin-shell` has a 270 px sidebar with all sections, a header card with the user menu, and a toolbar slot. `app/[locale]/admin/layout.tsx` uses `RequireAdmin`, noindex, and `/admin` redirects to `/admin/users`.
- [ ] `feat: admin users`: GET `/admin/users?q&role&status&page&size` searches name or email (ILIKE, min 2 chars). POST `/admin/users/:id/block` and `/unblock`: block sets `blocked_at` and revokes refresh families. POST `/admin/users/:id/pro { action: 'grant' | 'revoke', days 1–3650 }`: grant does `pro_until = greatest(pro_until, now) + days`, revoke lowers it but never below now, and both write a `pro_events` row with source `admin`. `views/admin-users` shows a `DataTable` (name, email, role, coins, PRO until, status, created) with block and PRO dialogs.
- [ ] `feat: admin pro codes`: POST `/admin/pro-codes { durationDays = 30, maxUses = 1, expiresAt?, note? }` returns the plaintext code once. GET `/admin/pro-codes?status&page` lists hint, days, uses, expiry and state. POST `/admin/pro-codes/:id/revoke`. In `views/admin-pro-codes` the create dialog shows the code with copy and the warning "Kod faqat hozir koʻrinadi".
- [ ] `feat: admin questions`: GET `/admin/questions?topic&bank&type&q&active&page`, then GET, POST, PATCH and DELETE (soft) on `:id`. Zod is discriminated by type. `mcq` needs 4 options with uz and `correct_index` 0–3. `open` needs ≥ 1 `accepted_answers` and `display_answer`. `cert_y2` needs `scenario_set_id` and `scenario_text`. Bank `legal_en` is read-only here. Questions are invalidated in the Redis caches.
- [ ] `feat: question import and export`: POST `/admin/questions/import?dryRun` (route JSON limit 5 MB, max 2 000 items, 5 per hour) validates every item, checks that ids are unique in the file, and checks that topics and scenario sets exist. It returns `{ create, update, errors: [{ index, path, message }] }` and writes all or nothing, upserting by id. GET `/admin/questions/export?topic&bank` downloads JSON in the same schema, and the round trip gives identical data. `features/admin-import-questions` does the dry run first and then confirms.
- [ ] `feat: admin topics and lectures`: topics support create and PATCH (name, description, icon, sort). DELETE is 409 while questions or lectures exist. Lectures get CRUD and reorder per topic. Tags: `topics`, `lectures`.
- [ ] `feat: admin articles ui`: `views/admin-articles` lists by status. `features/admin-edit-article` has a Markdown textarea, a preview through POST `/admin/articles/preview` (debounced 500 ms), uz/ru/en tabs, a category select (11), a topic select (12), a slug locked after publish, and publish/unpublish/delete with `ConfirmDialog`.
- [ ] `feat: admin simple content`: videos (YouTube URL parsed by 012's `parseYoutubeId`, 422 when invalid), cheatsheet, laws, legal terms (each write runs `syncLegalEnglishQuestions()`), collocations, and consulting cases. Each has CRUD plus POST `/reorder { ids }`. Tables without `deleted_at` hard-delete with a `before` snapshot.
- [ ] `feat: admin landing pages, shop and ticker`: landing pages (6, PATCH only, slugs fixed by legacy URLs, `blocks` checked by `landing.schema.ts`). Shop items: PATCH, active toggle and reorder, with `price_uzs` an integer from 0 to 100 000 000. Ticker: PUT `/admin/ticker { lines: 1–10 of { text 1–200, url? https } }` and POST `/admin/ticker/reset` (restores the 4 defaults).
- [ ] `feat: admin audit log`: GET `/admin/audit-log?actorId&entity&action&from&to&cursor` is keyset, 50 per page. `views/admin-audit-log` shows a table and a detail `Sheet` with before/after as escaped JSON.
- [ ] `feat: revalidation map`: `core/revalidate/tags.ts` maps entities to tags: article → `articles`, `article:<slug>`, `sitemap`; video → `videos`; lecture → `lectures`; cheatsheet; laws; legal term/collocation → `legal-english`; case → `consulting`; topic → `topics`; landing → `landing:<slug>`, `sitemap`; shop → `shop`; ticker → `ticker`.
- [ ] `test: admin e2e`: Playwright as admin covers block user → user refresh fails, create code → redeem as user, import 3 questions, edit ticker → home shows it, publish article → public page. As a normal user, `/admin` shows 403.

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |
| `backend/src/modules/admin/{admin.router,audit-log.routes,audit-log.service,audit-log.repository,audit-log.schema}.ts` | backend | new |
| `backend/src/core/{http/require-same-origin,audit/write-audit,revalidate/tags}.ts` | backend core | new or extend |
| `backend/src/modules/{users,pro,questions,topics,course,media,cheatsheets,consulting,legal-english,site,shop}/<domain>.admin.routes.ts` + schema/service additions + tests | backend | new |
| `front/app/[locale]/admin/**` | front routes | new |
| `front/src/widgets/admin-shell` | front | new |
| `front/src/views/admin-{users,pro-codes,questions,topics,lectures,articles,videos,cheatsheet,laws,legal-english,consulting,landing-pages,shop,ticker,audit-log}` | front | new |
| `front/src/features/admin-{block-user,grant-pro,create-pro-code,edit-question,import-questions,edit-article,edit-content,edit-ticker}` | front | new |
| `front/src/entities/{pro-code,audit-entry}` | front | new |

## 6. Acceptance criteria

- [ ] `bash scripts/verify.sh changed` passes
- [ ] Backend tests for every admin route: success, 401 (guest), 403 (user role, wrong or missing Origin), 404, 409, 422, and abuse (block owner, block self, grant 0 or 3 651 days, unknown fields, oversized import, duplicate ids in import, XSS strings stored and returned as plain text)
- [ ] Front: states (loading, empty, error, forbidden), uz/ru/en, 1440/768/390, no console errors
- [ ] `code-reviewer` SHIP · `security-reviewer` SECURE
- [ ] knowledge-base and codebase map updated
- [ ] Every successful admin write creates exactly 1 `audit_log` row, and a failed write creates 0 (test per route).
- [ ] A PRO code plaintext appears in exactly 1 response. The list, audit log and logs show only the last 4 chars.
- [ ] Granting 30 days to a user with `pro_until` in the past gives now + 30 d. Revoking 400 days from 30 left gives now.
- [ ] Importing the full exported bank (876 questions) as a dry run reports 0 errors and 0 creates. A file with 1 bad item writes nothing.
- [ ] A blocked user's next API call returns 401 or 403 within 1 access-token lifetime, and refresh fails at once.
- [ ] A public page reflects an admin edit within 5 s (revalidation).
- [ ] `/admin` and `/api/admin` are absent from the sitemap and disallowed in robots.

## 7. Risks and notes

- docs change needed: api.md lists admin areas without paths. Add the paths above.
- docs change needed: database.md `pro_events.days` must allow negative values for admin revoke (or add source `admin_revoke`).
- docs change needed: backend.md:30 sets JSON at 100 kb. The import route needs 5 MB and the articles route 300 kb.
- docs change needed: backend.md:39 names `coin_ledger`/`xp_ledger`, but database.md:41 has one `ledger`.
- The landing pages' public rendering is plan 017, after this plan. The block schema is defined here, and 017 reuses it.
- Article admin routes come from 011, and `pro.service.createCode` comes from 010. This plan adds `pro.admin.routes.ts` and the UI.
- Editing a question's key changes the review of old attempts but not their stored scores. The UI warns about this.
- User search uses ILIKE without a trigram index. That is fine for thousands of users, so add an index only if k6 shows a need.
