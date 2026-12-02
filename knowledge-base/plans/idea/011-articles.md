---
id: 011
title: Build articles list, reader and admin endpoints
status: idea
depends: [004, 005]
created: 2026-12-02
updated: 2026-12-02
---

# 011 · Articles

## 1. Goal

Published articles live at `/maqolalar` and `/maqolalar/[slug]` as ISR pages with full SEO meta. Admins create, edit, publish and delete them through audited API endpoints; the admin UI comes in 015.

## 2. Spec and decisions

- spec/06-content (Articles), spec/10-seo-pages (legacy export meta), architecture/seo.md, security.md (sanitize), database.md `articles`.
- Q7: admins only write articles; paid guest articles stay a Telegram service. No public editor, no responsibility checkbox.
- Q16: donate card only in the footer. The article page has no donate block and no card number.
- ADR 0006: ISR plus on-demand revalidation. ADR 0007: the 3 built-in articles are seed data.
- Not ported: "Google SEO (.html) yuklash" export, client-side delete, stored XSS, 4-of-11 filter chips.

## 3. Approach

The body is stored as Markdown per locale (`I18nText`, uz required). The backend renders it with `markdown-it` (`html: false`) and runs the output through `sanitize-html` with an allowlist, so the API returns safe HTML and a table of contents. The admin preview uses the same renderer, so the preview matches the live page exactly. The front never parses Markdown, which keeps the library out of the browser bundle. Category filtering runs in the browser over the ISR list (few articles, admins only), with the choice kept in `?kategoriya=`.
Rejected: a rich-text editor storing HTML (larger attack surface). Parsing Markdown in Next (two renderers to keep in sync). Separate routes per category (more pages for a list this small).

## 4. Steps

- [ ] `feat: article categories and constants`: 11 category keys (`milliy-sertifikat`, `konstitutsiya`, `davlat-va-huquq-nazariyasi`, `fuqarolik-huquqi`, `oila-huquqi`, `mehnat-huquqi`, `mamuriy-huquq`, `jinoyat-huquqi`, `ekologiya-huquqi`, `xalqaro-huquq`, `huquqiy-maslahat`), default related topic per category, words per minute 120, in `backend/src/core/config/` and `front/src/shared/config/`. uz/ru/en labels.
- [ ] `feat: markdown renderer`: `articles.markdown.ts` turns Markdown into `{ html, toc, readingMinutes }`. Allowlist: p, h2–h4, ul, ol, li, blockquote, strong, em, a, code, pre, hr, table, thead, tbody, tr, th, td, br. h1 becomes h2. Headings get slug ids. Links allow http, https and mailto only and get `rel="noopener noreferrer nofollow"`. Reading time is `max(1, ceil(words / 120))`. Unit tests include XSS payloads (script, `javascript:`, onerror, data URIs, raw HTML).
- [ ] `feat: public article endpoints`: GET `/api/articles?category&page&size` (published, not deleted, `published_at desc`, cards without body) and GET `/api/articles/:slug` (html, toc, readingMinutes, up to 3 related articles from the same category). Content falls back to uz when the requested locale is missing. Redis keys `mhp:articles:list:*` and `mhp:articles:slug:*` with a 600 s TTL.
- [ ] `feat: admin article endpoints`: GET `/api/admin/articles?status&q&page`, GET `/api/admin/articles/:id`, POST `/api/admin/articles`, PATCH `/api/admin/articles/:id`, POST `/api/admin/articles/:id/publish`, POST `/api/admin/articles/:id/unpublish`, DELETE `/api/admin/articles/:id` (soft delete), POST `/api/admin/articles/preview`. All require `requireAuth`, `requireAdmin` and the Origin check. Every write adds an `audit_log` row with before and after in the same transaction and clears the Redis keys.
- [ ] `feat: revalidation client`: `core/revalidate/revalidate.ts` posts tags to `REVALIDATE_URL` with `REVALIDATE_SECRET` to the front route from 005, with a 2 s timeout and 1 retry. If it fails, the error is logged and the write still succeeds. Tags: `articles`, `article:<slug>`, `sitemap`.
- [ ] `feat: seed legacy articles`: art1–art3 become Markdown (paragraphs joined by a blank line), keep `legacy_id`, get fixed slugs, status published, `published_at` = legacy date, author "Nodirbek Jalilov". In art1, "35 ta" is corrected to 40. The seed is idempotent and upserts by `legacy_id`.
- [ ] `feat: article entity`: `entities/article` holds the Zod schemas, server fetchers with `next: { tags }`, `ArticleCard`, `ArticleMeta` and `CategoryBadge`.
- [ ] `feat: articles list page`: `views/articles` at `app/[locale]/maqolalar/page.tsx`, ISR with revalidate 3600 and tag `articles`. Chips are "Barchasi" plus all 11 categories (`features/filter-articles`). Empty state "Bu bo'limda hozircha maqolalar yo'q." has a link to all articles. A paid-service line links to Telegram (shop item sp14).
- [ ] `feat: article reader`: `views/article` at `app/[locale]/maqolalar/[slug]/page.tsx`, ISR. Reading width 720. Meta line shows author, `DD.MM.YYYY` and reading time. TOC appears at ≥ 1024. `widgets/article-body` is the only `dangerouslySetInnerHTML` in the front and has a lint exception. `features/copy-link` copies the canonical URL. "Mavzu bo'yicha test" posts `POST /attempts { kind: 'practice', topicId }`, and guests are allowed (Q6). Related articles appear at the end. Unknown slugs return `notFound()`.
- [ ] `feat: article seo meta`: `generateMetadata` sets title, description (summary, max 155 chars), canonical, hreflang, OG `article` and Twitter. Highwire tags: `citation_title`, `citation_author`, `citation_publication_date` (YYYY/MM/DD), `citation_journal_title` "MyHuquqPro.uz", `citation_language`. JSON-LD is `ScholarlyArticle` plus `BreadcrumbList`, serialized with `<` escaped.
- [ ] `test: articles e2e`: Playwright covers list → filter → reader → copy link → start practice at 1440, 768 and 390.

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |
| `backend/src/modules/articles/articles.{routes,admin.routes,controller,service,repository,schema,markdown}.ts` | backend module | new |
| `backend/src/modules/articles/*.test.ts` (public, admin, markdown) | backend tests | new |
| `backend/src/core/revalidate/revalidate.ts`, `core/config/articles.ts` | backend core | new |
| `backend/src/seed/content/articles.json` | seed | slugs, Markdown, the 35 → 40 fix |
| `front/app/[locale]/maqolalar/page.tsx`, `[slug]/page.tsx` | front routes | new |
| `front/src/views/{articles,article}`, `widgets/{article-body,related-articles}` | front | new |
| `front/src/features/{filter-articles,copy-link}`, `entities/article`, `shared/config/article-categories.ts` | front | new |
| `front/src/shared/i18n/messages/{uz,ru,en}.json` | front | article strings |

## 6. Acceptance criteria

- [ ] `bash scripts/verify.sh changed` passes
- [ ] Backend tests: success, 401/403/404/409/422, and abuse (non-admin write, wrong Origin, raw HTML or `javascript:` in body, oversized body, duplicate slug, draft fetched by slug)
- [ ] Front: states (loading, empty, error), uz/ru/en, 1440/768/390, no console errors
- [ ] `code-reviewer` SHIP · `security-reviewer` SECURE
- [ ] knowledge-base and codebase map updated
- [ ] 3 seeded articles return 200 at their slugs. Drafts and deleted articles return 404 publicly.
- [ ] 12 chips render (Barchasi + 11), each filters correctly, and the choice survives reload through `?kategoriya=`.
- [ ] Limits enforced: title uz 3–200 chars, summary uz 10–400, body ≤ 50 000 chars per locale, slug `^[a-z0-9]+(-[a-z0-9]+)*$` ≤ 120 chars. Slug is locked after the first publish (422).
- [ ] Reading time for a 1 200-word body is 10 min. An empty-ish body gives 1 min.
- [ ] Publish, edit or delete makes the change visible on the public page within 5 s (revalidation), and each writes exactly 1 `audit_log` row.
- [ ] The reader page passes Google Rich Results test for Article and has all 5 `citation_*` tags. The page has no donate block (Q16).
- [ ] Reader JS on first load < 150 kB gzip. There is no Markdown library in the front bundle.

## 7. Risks and notes

- Admin routes need `requireAdmin` (006 `core/auth/guards.ts`). This plan adds `core/http/require-same-origin.ts` and `core/audit/write-audit.ts`, and 015 reuses them. ROADMAP lists 011 → [004, 005] only. docs change needed: add 006 to 011's dependencies.
- docs change needed: security.md:29 says rich text is sanitized before storage. This plan stores Markdown and sanitizes the rendered HTML. Update the line.
- docs change needed: backend.md core layout lacks `core/revalidate/` and `core/audit/`. backend.md:30 sets a 100 kb JSON limit, and the admin article routes need 300 kb.
- docs change needed: api.md should list the admin article paths and `/articles/preview`.
- spec/08-admin.md:84 says `/maqola/<slug>`. seo.md and this plan use `/maqolalar/[slug]`.
- The `#maqola=art1..3` → slug client redirect is plan 017. This plan provides the slugs.
- Cover images (`cover_path`, uploads in security.md:30) are out of scope. Cards show a category tile. Owner to confirm.
- Owner to confirm the 3 slugs from the uz titles before seeding.
