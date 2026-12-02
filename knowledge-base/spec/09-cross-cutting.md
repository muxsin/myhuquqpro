# 09 · Cross-cutting: Layout, Navigation, Language, Ticker, Widgets, Analytics
Global chrome on every page of the single-page app: top info bar, sticky header + nav, news ticker, footer, floating Telegram button, toasts/modal. Source refs are `index.html` line numbers.

## Screens
- Top bar (L107-123, dark navy):
  - Live date/time in Uzbek, e.g. "2 Dekabr 2026, Chorshanba • 14:05". Months/weekdays hardcoded in Uzbek; refresh every 30 s.
  - Tashkent weather "Toshkent: +N°C" (hidden < sm).
  - "Lex.uz asosida" link (md+).
  - Language switch UZ | RU | EN.
- Header (sticky, L126-210):
  - Logo (base64 JPEG inline, ~475 KB) + "MyHuquqPro.uz" + PRO/"Bepul" badge + tagline. Clicking goes to home.
  - Coins + rank chip (sm+); profile button; "Menyu" toggle below xl.
- Desktop nav (xl+), 13 items in this order: Bosh sahifa, Test ishlash, O'quv kursi, Audio kutubxona, Video darslar, 1v1 Musobaqa, Do'kon, Legal English, Konsalting, Maqolalar, Shpargalka, Natijalar, PRO / Admin. Profile is reached via the header button.
- Mobile quick tabs (below xl, horizontal scroll), 12 items:
  - Different order: Legal English before Do'kon.
  - Short labels (Test, Audio, Video, Musobaqa).
  - Profile labelled "Xatolar". No Natijalar, no PRO / Admin.
- Mobile drawer ("Menyu"): same 13 items as desktop in a 2-3 column grid; closes on any nav click.
- Navigation model:
  - `switchView(name)` toggles 14 sections: home, quiz, course, audio, video, duel, shop, legalen, consulting, blog, cheatsheet, results, profile, manage.
  - Highlights matching nav buttons and scrolls to top.
  - No URLs per view, no browser history/back support.
  - Deep links only via hash: `#maqola=<articleId>` (opens article) and `#duel=<base64 payload>` (incoming duel).
- News ticker (L213-224):
  - "Yangiliklar" label + infinite horizontal marquee (36 s loop, pauses on hover; content duplicated for seamless loop).
  - Items with a URL render as external links with "↗".
- Footer:
  - "Rasmiy huquqiy manbalar va ijtimoiy tarmoqlar" strip: Lex.uz, Huquqiyportal.uz, Regulation.gov.uz, My.gov.uz, Telegram (t.me/Nodirbek_Jalilov), Instagram (instagram.com/lex_line24).
  - Dark footer, 3 columns:
    - Brand + "Loyiha rahbari: Nodirbek Jalilov".
    - Contacts: tel +998 99 514 71 48, jnbek93@gmail.com, Telegram, Instagram.
    - Donate card 8600 3329 8588 3945 "Karta egasi: Jalilov N." with copy button.
- Floating button bottom-left "Huquqiy yordam" -> t.me/Nodirbek_Jalilov (L5520), on every view.
- Toasts: bottom-right, 3 s, variants success (dark), warning (amber), error (rose).
- Confirm modal: title, message, "Bekor qilish" / "Tasdiqlash". Used for finishing quiz, shop orders, deleting articles, resetting question bank.
- Home global search (L401-420):
  - Input + quick chips (Konstitutsiya, Mehnat, Oila, Jinoyat, muddat); min 2 chars.
  - Results: up to 5 questions, 4 cheatsheet rows, 4 of the 40 laws, 3 articles. Clicking a result only switches view (no deep target).

## Rules
- Language (L5205-5253):
  - `I18N` object with 7 keys x 3 languages = 21 strings, applied to elements with `data-i18n`.
  - Keys: hero_badge, hero_title, hero_desc, btn_demo, btn_exam, search_title, faq_title.
  - Everything else (nav, all views, toasts, questions, articles, shop) is Uzbek only.
  - The RU/EN hero_title is one line while UZ is three lines.
  - Choice persisted in localStorage `myhuquqpro_lang_v1` (default "uz").
  - `<html lang>` is not updated.
- Ticker:
  - Source order: localStorage `myhuquqpro_ticker_v1` (else defaults) on load, then replaced by Firestore `site_settings/ticker.lines` if non-empty.
  - Line format "text | url"; the URL is used only if it starts with http(s)://.
  - DEFAULT_TICKER_LINES (L4967), 4 lines:
    1. Daily online lessons on Telegram channel | t.me/Nodirbek_Jalilov
    2. 40 official laws list added to Shpargalka | lex.uz
    3. Course: 15-question midterm + 20-question final (90%+) gives a study certificate (no link)
    4. Article publishing + Google indexing service launched | t.me/Nodirbek_Jalilov
- Weather (L5127):
  - One fetch on load: `https://api.open-meteo.com/v1/forecast?latitude=41.2995&longitude=69.2401&current_weather=true`.
  - Shows rounded temperature with "+" for positive values. No refresh.
  - On error or missing data it shows a hardcoded fake "Toshkent: +14°C".
- Google Analytics:
  - GA4 gtag `G-R2M82Y3YBG` (same as Firebase measurementId) in `<head>`, default config only (one page_view on load).
  - No custom events; view switches are not tracked as page views.
  - No consent banner.
- Telegram:
  - All support/consulting/sales links point to t.me/Nodirbek_Jalilov (consulting lawyer, stays).
  - Occurrences: home experts card, audio view (2: voice chat, paid audio channel 89 000 so'm), consulting view, blog banner, footer (2), floating button, 2 default ticker lines, shop order modal text, FAQ text.
- Contact constants repeated in many places: phone +998 99 514 71 48, email jnbek93@gmail.com, card 8600 3329 8588 3945, Instagram lex_line24.
- External assets:
  - Tailwind Play CDN 3.4.17 (runtime JIT).
  - Google Fonts (Manrope 600-800, Inter 400-700).
  - Firebase compat SDK 10.14.1 (app, auth, firestore).
  - YouTube thumbnails/embeds.
- Static SEO files beside index.html:
  - 6 landing pages (huquq-milliy-sertifikat, aliment-undirish-tartibi, mehnat-tatili-va-mehnat-huquqi, advokat-va-yuridik-maslahat, qonun-va-konstitutsiya-testlari, huquqiy-maqolalar-va-tahlil).
  - sitemap.xml (home + those 6), robots.txt (allow all), Google site-verification file `google257f225617b7ee27.html`.
  - manifest.webmanifest (standalone PWA, theme #1A4480, background #F4F6F9).
  - Favicons.
  - Head has canonical, OG/Twitter, and WebApplication JSON-LD.
- Brand tokens: primary #1A4480 (hover #153666), navy #102A43, page bg #F4F6F9, text #0F172A, accent amber; fonts Manrope (display) + Inter (body).

## Data
- site_settings key 'ticker': lines[] (string "text | url" or split into {text, url}), updated_at.
- translations: either static JSON per locale in the Next.js app (recommended; 21 strings today) or a DB table if admin must edit them.
- user/session preference: locale ('uz' | 'ru' | 'en'), cookie or user column.
- No other global data; contacts and footer links can be config constants.

## Rebuild notes
- Use real routes per view (Next.js pages) so back button, sharing and GA page views work. Keep `#maqola=` and `#duel=` links working via redirect or client handler.
- Locale: put language in URL (`/uz`, `/ru`, `/en`) or cookie. Set `<html lang>`. Decide translation scope (see Open questions).
- Fetch weather server-side with caching (e.g. 15-30 min) or keep client fetch. Show nothing instead of a fake +14°C on failure.
- Ticker text and URLs are inserted with innerHTML unescaped (XSS vector if admin input is compromised). Render as text, validate URLs.
- Ship logo as an optimised static file instead of a 475 KB inline base64 (plus ~200 KB and ~29 KB inline images on home). Replace Tailwind Play CDN with build-time Tailwind.
- GA: keep G-R2M82Y3YBG unless a new property is wanted. Add route-change page views. Consider consent notice.
- Global search bugs:
  - Cheatsheet search reads fields `law`/`value` that do not exist (items have `topic`/`metric`/`rule`), so cheatsheet hits show "undefined".
  - Article search reads `a.body`, which does not exist (articles have `paragraphs`).
  - Search should run server-side over Postgres.
- Duplicate listeners: the leaderboard "Yangilash" handler also re-renders audio, video and ticker (L4954-4961). This is a misplaced init block, not a feature.
- Centralise the contact constants (phone, email, card, Telegram) in one config.

## Open questions
- Translation scope: RU/EN today cover only 21 hero/search/FAQ strings. Should the rebuild translate the whole UI, or keep this partial scope? Content (questions, articles, lectures) is Uzbek-only either way unless decided otherwise.
- Keep the donate card block in footer/home/articles?
- Keep the 6 static SEO landing pages as-is (migrate to Next.js routes with same URLs)?
- Keep Instagram lex_line24 and the "Ekspertlar jamoasi" placeholder slots on home?

## FAQ (home, 4 items, legacy L548)
1. How many questions in the national certificate exam: 45 tasks, 90 min; 1–32 closed (Y-1), 33–35 case (Y-2), 36–45 short open answers (O), per the BMBA guide.
2. How to get the course certificate: per law area, read the lecture, score ≥ 80% on the 15-question midterm, ≥ 90% on the 20-question final.
3. Can I redo my mistakes later: yes, wrong answers go to the mistakes notebook automatically; "Saqlash" stars any question.
4. How to activate PRO: legacy says "enter a promo code in PRO / Admin, or write to @Nodirbek_Jalilov". Rebuild: "enter the code you get from @Nodirbek_Jalilov on the PRO page" (no public codes, Q2).
Rebuild: keep the 4 items, translated, with FAQPage JSON-LD (plan 016).
