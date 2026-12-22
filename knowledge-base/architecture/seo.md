# SEO and URLs

## Routes (uz has no prefix; ru and en add `/ru`, `/en`)

| Path | Page | Render |
| ---- | ---- | ------ |
| `/` | Home | Dynamic SSR + Data Cache |
| `/testlar`, `/testlar/[topic]` | Topics, topic page | Dynamic SSR + Data Cache |
| `/imtihon` | National exam intro | Dynamic SSR + Data Cache |
| `/test/[attemptId]`, `/natija/[attemptId]` | Quiz, result | client, noindex |
| `/kurs`, `/kurs/[topic]` | Course list, workspace | Dynamic SSR shell + client progress |
| `/duel`, `/duel/[slug]` | Duel | client, noindex |
| `/maqolalar`, `/maqolalar/[slug]` | Articles | Dynamic SSR + Data Cache |
| `/video`, `/audio`, `/shpargalka`, `/legal-english`, `/maslahat`, `/dokon`, `/pro` | Sections | Dynamic SSR + Data Cache |
| `/profil`, `/profil/xatolar`, `/profil/natijalar` | Account | client, noindex |
| `/sertifikat/[code]` | Certificate check | Dynamic SSR, noindex |
| `/kirish`, `/royxatdan-otish`, `/parol-tiklash` | Auth | Dynamic SSR, noindex |
| `/dev` | Owner page frame | Dynamic SSR |
| `/landing/[slug]` | Legacy `.html` rewrite target (uz only, `dynamicParams = false`) | ISR (3600 s, tag `landing:<slug>`) |
| `/admin/*` | Admin | client, noindex, disallowed |
| `/[...rest]` | Localized catch-all `notFound()` | Dynamic SSR, noindex |

## Legacy URLs (must answer 200, same path)

- The 6 landing pages `/<slug>.html`: `next.config.ts` `afterFiles` rewrite `/:slug(<6 slugs>).html` → `/uz/landing/:slug` rendered by `LandingView` from `GET /api/landing/:slug` (ISR 3600 s, tag `landing:<slug>`). `proxy.ts` skips `handleI18nRouting` for `*.html` (keeping CSP + `x-nonce`) and matcher skips static/metadata extensions; unknown `*.html` hits `[...rest]` → 404.
- `/google257f225617b7ee27.html` byte-identical in `front/public/`.
- `/robots.txt` (`front/app/robots.ts`), `/sitemap.xml` (`front/app/sitemap.ts`), `/manifest.webmanifest` (`front/app/manifest.ts`), `/favicon.ico`, `/favicon-48x48.png`, `/favicon-192x192.png`, `/apple-touch-icon.png`, `/logo.png`.
- Hash links on `/`: `LegacyHashRedirect` in `HomeView` maps `#maqola=art1|art2|art3` → `/maqolalar/<slug>` (`front/src/shared/config/legacy.ts`), other `#maqola=…` → `/maqolalar`, `#duel`/`#duel=…` → `/duel?legacy=1` (expiry note).
- Any `maqola-*.html` found on the live host before Plan 021 cutover gets a 301 via `LEGACY_MAQOLA_REDIRECTS` + `buildLegacyRedirects` (`front/src/shared/config/legacy-redirects.ts`) in `next.config.ts` `redirects()`.
- Live check script: `scripts/seo/check-legacy-urls.sh <base-url>`.

## Metadata

- `buildMetadata()` (`front/src/shared/lib/seo/build-metadata.ts`) + `buildPublicPageMetadata()` (`metadata.ts`): title (`<page> — MyHuquqPro.uz`), description, absolute canonical, `alternates.languages` (`uz`, `ru`, `en`, `x-default` → `uz`; landing `.html` `uz` + `x-default`), Open Graph (`og:locale` `uz_UZ`/`ru_RU`/`en_US`, `/logo.png` 512), Twitter `summary`, `robots` (`noindex` on `/test/*`, `/natija/*`, `/duel*`, `/profil*`, `/sertifikat/*`, auth, `/admin/*`, `[...rest]`). Enforced across all `app/**/page.tsx` by `front/app/page-metadata.test.ts`.
- JSON-LD (`JsonLd` / `serializeJsonLd`, builders in `json-ld-builders.ts`): `WebSite` (`SearchAction` `/?q={search_term_string}`) + `EducationalOrganization` on home; `FAQPage` in `HomeFaq`; `ScholarlyArticle` + `BreadcrumbList` + `citation_*` on articles; `BreadcrumbList` on `/testlar/[topic]`, `/kurs/[topic]`, `/maslahat`, `/landing/[slug]`; `LegalService` on `/maslahat` and `/advokat-va-yuridik-maslahat.html`; `WebPage` on other landing pages.
- Sitemap (`front/app/sitemap.ts`, rendered per request, API fetches cached 3600 s with tag `sitemap`): home, 12 public sections (incl. `/dev`), `/testlar/[topic]`, published articles (cap 200, `lastmod` `updatedAt`), 6 `.html` landing URLs (`uz` + `x-default`, `lastmod` `updatedAt`), with language alternates.
- robots.txt (`front/app/robots.ts`): `Allow: /`, `Disallow: /api/` plus `/admin`, `/admin/`, `/profil`, `/profil/`, `/test/`, `/natija`, `/natija/`, `/duel`, `/duel/` across `''`, `/ru`, `/en` (`/testlar` stays allowed); `Sitemap: https://myhuquqpro.uz/sitemap.xml`.
