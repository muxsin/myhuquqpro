# 10 · SEO pages and crawl files
Six hand-written static landing pages, home meta/JSON-LD, sitemap, robots, manifest, Google verification file. All URLs below must keep working after the rebuild.

## Screens
- Static landing page (all 6 share one template, 45 lines each):
  - Header: logo `/favicon-48x48.png` + "MyHuquqPro.uz" (-> `https://myhuquqpro.uz/`), button "Platformaga kirish" (-> home).
  - Article card: category pill, H1, lead paragraph, 3 blocks (H2 + paragraph).
  - Footer row: "Onlayn test ishlash va o'rganish" (-> home), "Huquqiy yordam (Telegram)" (-> t.me/Nodirbek_Jalilov).
  - Styling: Tailwind Play CDN 3.4.17 (runtime JS, not production CSS).
  - Links out: home (3x), Telegram, self canonical. No links to each other. Not linked from `index.html` (only reachable via sitemap/search).
- Pages (path, title, pill, H2 blocks):

| Path | Title | Pill |
| --- | --- | --- |
| `/huquq-milliy-sertifikat.html` | Huquqshunoslik Milliy Sertifikat Testlari 2026 — MyHuquqPro.uz | Milliy Sertifikat |
| `/aliment-undirish-tartibi.html` | Aliment Undirish Tartibi va Miqdori (Oila Kodeksi) — MyHuquqPro.uz | Oila huquqi |
| `/mehnat-tatili-va-mehnat-huquqi.html` | Mehnat Ta'tili Necha Kun? Mehnat Kodeksi va Huquqlar — MyHuquqPro.uz | Mehnat huquqi |
| `/advokat-va-yuridik-maslahat.html` | Advokat va Huquqshunos Maslahati — Onlayn Yuridik Yordam \| MyHuquqPro.uz | Yuridik yordam |
| `/qonun-va-konstitutsiya-testlari.html` | O'zbekiston Qonunlari, Konstitutsiya va Onlayn Huquq Testlari — MyHuquqPro.uz | Qonunchilik va Testlar |
| `/huquqiy-maqolalar-va-tahlil.html` | Huquqiy Maqolalar, Qonunchilik Sharhlari va Yuridik Tahlillar — MyHuquqPro.uz | Maqolalar |

- Purpose and body blocks:
  - huquq-milliy-sertifikat: exam prep. Blocks: exam structure (45 q, 90 min: 1-32 closed Y-1, 33-35 case Y-2, 36-45 open O); Rasch model + 189-point calculator (grades A+..C); 3-stage course (lecture, 15-q 80%+, 20-q 90%+).
  - aliment-undirish-tartibi: family law. Blocks: shares 1/4, 1/3, 1/2 (Oila kodeksi 99); minimum 26.5% of minimum wage per child; where to file (inter-district civil court).
  - mehnat-tatili-va-mehnat-huquqi: labor law. Blocks: annual leave min 21 calendar days; probation max 3 months (6 for managers/chief accountants); 25-question labor tests, free.
  - advokat-va-yuridik-maslahat: lawyer services. Blocks: oral/written advice; documents and contracts; direct contact via "Huquqiy yordam" button or @Nodirbek_Jalilov.
  - qonun-va-konstitutsiya-testlari: tests platform. Blocks: 12 law areas; 40 official laws (lex.uz) + cheatsheet; mistakes notebook + 1v1 duel.
  - huquqiy-maqolalar-va-tahlil: articles. Blocks: topical articles; audio library; paid article publishing + Google indexing.
- Meta descriptions (verbatim source in each file's `<meta name="description">`):
  - sertifikat: 45 questions (32/3/10), 90-min simulator, 40 laws, DTM score calculator.
  - aliment: procedure, amounts for 1-3 children, court filing, legal advice.
  - mehnat: leave min 21 days, dismissal, probation, labor tests.
  - advokat: online legal advice, contract review, claims drafting.
  - qonun: commented tests on Constitution, Criminal, Civil, Administrative codes and 40 laws.
  - maqolalar: articles, new-law commentary, Constitution analysis, article writing + Google indexing service.
- Each page also has: `lang="uz"`, keywords meta, `robots index, follow`, canonical (absolute, self), favicon links (ico, 48, 192), og:type `article`, og:title/description/url, og:image `/logo.png`. No JSON-LD, no twitter tags, no og:locale, no apple-touch-icon, no manifest link, no GA.

## Rules
- Home `index.html` head (L1-87):
  - Title "MyHuquqPro.uz — Huquq, Milliy Sertifikat Testlari, Qonun, Yuridik Maslahat va Maqolalar".
  - Canonical `https://myhuquqpro.uz/`; description (free and PRO tests for certificate/DTM, 6 law areas); keywords (14 terms incl. lex.uz, aliment, mehnat ta'tili); robots index, follow.
  - og: type website, url, title, description, locale `uz_UZ`, image `/logo.png`. twitter: card `summary`, title, description (stale: "Serversiz", "7 ta bo'lim"; site has 12 areas).
  - JSON-LD `WebApplication`: name, url, logo, description, applicationCategory EducationalApplication, inLanguage uz, operatingSystem All.
  - Icons: favicon.ico, 48, 192, apple-touch-icon 180; `<link rel="manifest">`.
  - GA4 `G-R2M82Y3YBG` via gtag (same id as Firebase measurementId).
  - No hreflang. UZ/RU/EN switcher is client-only, swaps ~7 hero strings, URL never changes.
  - All views live in one URL; only hash states exist: `#maqola=<id>` (article), `#duel=<payload>` (duel).
  - FAQ block (4 `<details>` items, L548) has no FAQPage JSON-LD.
- Article SEO export (L5044, button in reader, visible to all): builds `maqola-<slug>.html` client-side and downloads it; toast tells admin to upload to Netlify and add to sitemap by hand.
  - Slug: lowercase title, non `[a-z0-9]` -> `-`, max 60 chars (Uzbek apostrophes split words).
  - Meta: title "<title> — MyHuquqPro.uz", description = first 155 chars of body, canonical + og:url `https://myhuquqpro.uz/<file>`, og:type article, Highwire `citation_title/author/publication_date/journal_title/language`, JSON-LD `ScholarlyArticle` (headline, author Person, publisher, datePublished, mainEntityOfPage).
  - Values not HTML-escaped (only `"` replaced in some fields).
  - No `maqola-*.html` files exist in the repo today; any uploaded ones live only on the current host.
- Current host is Netlify (toasts L899, L5110). No `_redirects` or `netlify.toml` in repo.

## Data
- `sitemap.xml`: 7 URLs. `/` priority 1.0; the 6 landing pages priority 0.9. All `lastmod 2026-11-20`, `changefreq weekly`. No articles, no videos.
- `robots.txt`: `User-agent: *`, `Allow: /`, `Sitemap: https://myhuquqpro.uz/sitemap.xml`.
- `manifest.webmanifest`: name "MyHuquqPro.uz — Huquqshunoslik Test va O'quv Platformasi", short_name "MyHuquqPro", start_url `/`, display standalone, background `#F4F6F9`, theme `#1A4480`, icons `/favicon-192x192.png` 192 and `/logo.png` 512 (verified 512x512). No service worker.
- `google257f225617b7ee27.html`: one line `google-site-verification: google257f225617b7ee27.html` (Search Console HTML-file method).
- Static assets at root: `favicon.ico`, `favicon-48x48.png`, `favicon-192x192.png`, `apple-touch-icon.png` (180), `logo.png` (512).
- Contacts in landing pages: t.me/Nodirbek_Jalilov only.

## Rebuild notes
- Keep exact URLs, 200 status, no redirect: the 6 `*.html` landing pages, `/google257f225617b7ee27.html` (byte-identical, else Search Console loses verification), `/robots.txt`, `/sitemap.xml`, `/manifest.webmanifest`, all icon/logo paths.
- Landing pages: SSG in Next.js at the same `.html` paths (rewrite `/:slug.html` to a page route, or serve from `public/`). Content in DB or seed so admins can edit; ISR revalidate on edit (ADR 0006). If clean URLs are wanted later, 301 old `.html` to new and update canonical + sitemap in one change.
- Each landing page: add JSON-LD (`Article` or `WebPage` + `BreadcrumbList`; `LegalService` with Nodirbek Jalilov on advokat page), og:locale, twitter tags, hreflang once ru/en exist (ADR 0012), internal links between landing pages and to the matching app section (tests, articles, consulting).
- Home: SSR/SSG real HTML for sections; keep WebApplication JSON-LD (or switch to `EducationalOrganization` + `WebSite` with SearchAction); add FAQPage JSON-LD; fix stale twitter description.
- Articles get real URLs (see 06-content) with the ScholarlyArticle JSON-LD and citation_* meta from the legacy export.
- If any `maqola-*.html` files were uploaded to Netlify, list them from the live host before cutover and 301 each to its new article URL.
- Sitemap generated server-side: home, landing pages, published articles (lastmod = updatedAt), section index pages, per-language alternates. robots.txt keeps the Sitemap line; disallow `/admin`, `/api`, user areas.
- Hash URLs `#maqola=`, `#duel=` cannot be redirected by the server; handle in a client script on `/`.
- Replace Tailwind Play CDN with compiled CSS. GA4 id from env (ADR 0015).
- No SEO page uses Firebase, so nothing breaks there when Firebase is removed.

## Open questions
- Were any `maqola-*.html` files ever published on the live host? Need the live file list to add 301s.
- Keep `.html` suffix forever, or move to clean URLs with 301s?
- Should the 6 landing pages get ru/en versions, and under which paths?
- Is the domain staying `myhuquqpro.uz` with the same Search Console property?
