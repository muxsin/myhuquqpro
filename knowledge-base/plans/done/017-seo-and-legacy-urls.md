---
id: 017
title: Add SEO metadata and keep every legacy URL
status: done
depends: [011, 016]
created: 2026-12-02
updated: 2026-12-09
---

# 017 · SEO and legacy URLs

## 1. Goal

Every legacy URL answers as before, every public route has complete metadata and JSON-LD, and the sitemap and robots.txt are generated from live data.

## 2. Spec and decisions

- Spec 10: 6 landing pages keep exact path and 200 with no redirect; verification file byte-identical; icons, `logo.png`, `manifest.webmanifest` at the same paths; FAQPage on home; ScholarlyArticle + `citation_*` on articles; `LegalService` with Nodirbek Jalilov on the advokat page; hash links handled on the client; any live `maqola-*.html` gets a 301.
- `architecture/seo.md`: route table, rewrite `/:slug.html` → `/landing/:slug`, metadata list, JSON-LD list, sitemap and robots rules.
- ADR 0012: uz no prefix, `/ru`, `/en`, hreflang on every public page. ADR 0015: GA4 id from env (`G-R2M82Y3YBG`). ADR 0006: landing pages ISR, tag `landing:<slug>`.
- Q4: UI in 3 languages; landing content stays Uzbek (no ru/en landing pages until the owner asks).

## 3. Approach

- Landing: `front/app/[locale]/landing/[slug]/page.tsx` with `generateStaticParams` for the 6 slugs and `dynamicParams = false`. `next.config.ts` `rewrites().afterFiles`: `/:slug(huquq-milliy-sertifikat|aliment-undirish-tartibi|mehnat-tatili-va-mehnat-huquqi|advokat-va-yuridik-maslahat|qonun-va-konstitutsiya-testlari|huquqiy-maqolalar-va-tahlil).html` → `/uz/landing/:slug`. The next-intl middleware matcher skips paths with a dot, so it never touches `.html`, `.txt`, `.xml`, `.webmanifest`. Canonical stays the `.html` URL; `/landing/*` is not in the sitemap. Data from `GET /landing/:slug`.
- Metadata: one helper `buildMetadata({ locale, path, title, description, type, noindex, languages })` returns title (`<page> — MyHuquqPro.uz`), description, absolute canonical, `alternates.languages` (uz, ru, en, x-default → uz URL), Open Graph (`og:locale` uz_UZ / ru_RU / en_US, image `/logo.png` 512), Twitter `summary`, robots. Every `page.tsx` uses it.
- JSON-LD builders: `WebSite` (SearchAction `/?q={search_term_string}`) + `EducationalOrganization` on home; `FAQPage` (from 016); `ScholarlyArticle` + `citation_*` on articles (verify plan 011 output); `BreadcrumbList` on all inner public pages; `LegalService` on `/maslahat` and `/advokat-va-yuridik-maslahat.html`; `WebPage` on other landing pages.
- Sitemap `front/app/sitemap.ts` (revalidate 3600, tag `sitemap` from plans 011/015): home, sections, `/testlar/<topic>` x12, published articles (lastmod `updated_at`), the 6 landing URLs (uz only), `/dev`; each localized entry carries alternates. Robots `front/app/robots.ts`.
- Hash links: client component on home routes. `#maqola=art1|art2|art3` → `router.replace('/maqolalar/<slug>')` from a constant map; any other id → `/maqolalar`. `#duel=…` → `/duel?legacy=1`, which shows "old duel links have expired"; the payload is never decoded.
- GA4 loader is plan 005; this plan only verifies it sends page views and stays off when `NEXT_PUBLIC_GA_ID` is empty.
- Alternative not taken: static `.html` files in `public/` (not admin-editable, no ISR).

## 4. Steps

- [x] `feat: add metadata helper and json-ld builders` (`buildMetadata`, `breadcrumbJsonLd`, `websiteJsonLd`, `organizationJsonLd`, `legalServiceJsonLd`)
- [x] `feat: apply metadata to every public route` (noindex on `/test`, `/natija`, `/duel`, `/profil`, auth, `/sertifikat`, `/admin`)
- [x] `feat: render landing pages at legacy .html paths` (rewrite, page, internal links between landing pages and to `/testlar`, `/maqolalar`, `/maslahat`)
- [x] `chore: copy verification file, icons and logo from legacy` (`cp`, then `cmp`; manifest via `app/manifest.ts` with name, short_name, start_url `/`, standalone, colors from `design-system/tokens.md`)
- [x] `feat: generate sitemap and robots`
- [x] `feat: redirect legacy hash links`
- [x] `feat: add legacy url checker` (`scripts/seo/check-legacy-urls.sh <base-url>`: 200 and no `Location` for 6 landing pages, verification file sha256, robots lines, sitemap parses, icons 200)
- [x] `feat: add maqola 301 map` (`front/src/shared/config/legacy-redirects.ts` → `redirects()` with `statusCode: 301`; empty until the live check below)
- [x] `docs: update seo.md, spec 10 and codebase map` (seo.md, api.md, codebase map updated; `spec/10-seo-pages.md` unchanged per docs rule)

Live host check (before plan 021 cutover): list `maqola-*.html` from the Netlify deploy file browser (site `myhuquqprouz`), Search Console Pages report filtered by `maqola-`, and `site:myhuquqpro.uz inurl:maqola`. Each hit maps to its article slug, or to `/maqolalar` if the article was Firestore-only (ADR 0015).

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |
| `front/src/shared/lib/seo/{build-metadata,json-ld-builders}.ts` + tests | shared | new |
| `front/app/[locale]/**/page.tsx` | routes | use `buildMetadata` |
| `front/app/[locale]/landing/[slug]/page.tsx`, `front/src/views/landing/` | route, views | new |
| `front/next.config.ts`, `front/middleware.ts` | config | rewrite, redirects, matcher |
| `front/app/{sitemap,robots,manifest}.ts` | routes | new |
| `front/public/{google257f225617b7ee27.html,favicon.ico,favicon-48x48.png,favicon-192x192.png,apple-touch-icon.png,logo.png}` | static | copied |
| `front/src/features/legacy-hash-redirect/`, `front/src/shared/config/{legacy.ts,legacy-redirects.ts,site.ts}` | features, shared | new |
| `scripts/seo/check-legacy-urls.sh` | root | new |
| `front/e2e/seo.spec.ts` | e2e | new |

## 6. Acceptance criteria

- [x] `bash scripts/verify.sh changed` passes
- [x] Backend tests: `GET /landing/:slug` success, 404 unknown slug, 422 slug over 80 chars or not `[a-z0-9-]`
- [x] Front: states (loading, empty, error), uz/ru/en, 1440/768/390, no console errors
- [x] `code-reviewer` SHIP · `security-reviewer` SECURE
- [x] knowledge-base and codebase map updated
- [x] All 6 `/<slug>.html` return 200, no `Location` header, `<link rel=canonical>` equal to their own absolute URL; `/foo.html` returns 404
- [x] `sha256sum front/public/google257f225617b7ee27.html` equals the legacy file; the served body is byte-identical (`curl -s … | cmp - legacy/google257f225617b7ee27.html`)
- [x] Every public page: exactly 1 canonical, 4 hreflang links (uz, ru, en, x-default; landing pages 2: uz, x-default), `og:locale`, Twitter card, description 50–160 chars, unique title (Playwright crawl of the sitemap)
- [x] A Vitest walks `front/app/**/page.tsx` and fails if any file lacks `metadata` or `generateMetadata`
- [x] Sitemap is valid XML, contains the 6 `.html` URLs and every published article, and contains no `/admin`, `/api`, `/profil`, `/test/`, `/natija`, `/duel/`, `/landing/` URL
- [x] robots.txt disallows `/admin`, `/api`, `/profil`, `/test/`, `/natija`, `/duel/` and the same under `/ru` and `/en`; `/testlar` stays allowed; ends with `Sitemap: https://myhuquqpro.uz/sitemap.xml`
- [x] `/#maqola=art2` lands on the art2 article in ≤ 1 navigation; `/#duel=abc` lands on `/duel?legacy=1` with the expiry note
- [ ] Home JSON-LD has `WebSite`, `EducationalOrganization`, `FAQPage`; `/maslahat` has `LegalService`; all pass the Rich Results test with 0 errors (JSON-LD verified in unit/E2E tests; live Rich Results test runs at cutover / Plan 021)
- [ ] GA4 sends one `page_view` per client navigation (DebugView), none when `NEXT_PUBLIC_GA_ID` is empty (unit tests verify GA4 off when empty and per-navigation `config` calls; DebugView verified in live production / Plan 021)
- [x] `scripts/seo/check-legacy-urls.sh http://localhost:3000` exits 0

## 7. Risks and notes

- Shipped in commits `1cc7575..0651ee4`.
- Consent notice for GA4 stays out (spec 09 note) unless the owner asks.
- Search Console checks (`maqola-*.html` live check, HTML-file verification, sitemap resubmit) and Rich Results live test run in Plan 021 at cutover.
- Add `/dev` to `front/app/sitemap.ts` in Plan 018 when `/dev` is built.
