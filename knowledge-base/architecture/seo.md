# SEO and URLs

## Routes (uz has no prefix; ru and en add `/ru`, `/en`)

| Path | Page | Render |
| ---- | ---- | ------ |
| `/` | Home | ISR |
| `/testlar`, `/testlar/[topic]` | Topics, topic page | ISR |
| `/imtihon` | National exam intro | ISR |
| `/test/[attemptId]`, `/natija/[attemptId]` | Quiz, result | client, noindex |
| `/kurs`, `/kurs/[topic]` | Course list, workspace | ISR shell + client progress |
| `/duel`, `/duel/[slug]` | Duel | client, noindex |
| `/maqolalar`, `/maqolalar/[slug]` | Articles | ISR |
| `/video`, `/audio`, `/shpargalka`, `/legal-english`, `/maslahat`, `/dokon`, `/pro` | Sections | ISR |
| `/profil`, `/profil/xatolar`, `/profil/natijalar` | Account | client, noindex |
| `/sertifikat/[code]` | Certificate check | SSR, noindex |
| `/kirish`, `/royxatdan-otish`, `/parol-tiklash` | Auth | static, noindex |
| `/dev` | Owner page frame | static |
| `/admin/*` | Admin | client, noindex, disallowed |

## Legacy URLs (must answer 200, same path)

- The 6 landing pages `/<slug>.html`: rendered from `landing_pages` through a rewrite `/:slug.html` → `/landing/:slug`.
- `/google257f225617b7ee27.html` byte-identical in `front/public/`.
- `/robots.txt`, `/sitemap.xml` (generated), `/manifest.webmanifest`, `/favicon.ico`, `/favicon-48x48.png`, `/favicon-192x192.png`, `/apple-touch-icon.png`, `/logo.png`.
- Hash links on `/`: `#maqola=art1..art3` → article slug (map in `front/src/shared/config/legacy.ts`, slugs from the article seed); `#duel=…` → `/duel` with a note that old links expired. Handled by a tiny client script.
- Any `maqola-*.html` found on the live host before cutover gets a 301 to its article.

## Metadata

- Every public page: title, description, canonical, `hreflang` (uz, ru, en, x-default), Open Graph, Twitter card, `og:locale`.
- JSON-LD: `WebSite` + `EducationalOrganization` on home, `FAQPage` for the FAQ, `Article`/`ScholarlyArticle` + `citation_*` on articles, `BreadcrumbList` on inner pages, `LegalService` on consulting.
- Sitemap: home, sections, topics, published articles, landing pages, with language alternates and `lastmod`.
- robots.txt: allow all, disallow `/admin`, `/api`, `/profil`, `/test/`, `/natija`, `/duel/` and the same under `/ru/` and `/en/` (`/testlar` stays allowed); sitemap line.
