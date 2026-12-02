# 08 · Admin
One hardcoded admin email unlocks a few hidden panels. Several "admin" tools are actually visible to every visitor, and every check runs only in the browser. Source refs are `index.html` line numbers.

## Screens
- Nav item "PRO / Admin" -> view `manage` (L1442-1611). Order on page:
  1. PRO panel (user-facing, see 07). Visible to all.
  2. "Savollar bazasini boshqarish" card (L1490-1512). Visible to ALL:
     - "Bazani JSON yuklab olish" (download).
     - "JSON fayldan yuklash" (upload).
     - "Boshlang'ich holatga qaytarish" (reset, with confirm modal).
     - Monetisation tips text.
  3. "Admin Panel — Obunachilarni boshqarish" (L1516-1553), hidden unless admin:
     - Users table: Ism, Email, Coin, Holat (PRO/Bepul), Amal ("PRO yoqish" / "O'chirish"); "Yangilash" button.
     - Ticker editor: textarea (one item per line, optional "text | https://url"); "Lentani saqlash (Barchaga ko'rinadi)"; "Standart holatga qaytarish".
  4. "Yangi test savoli qo'shish" form (L1556-1610). Visible to ALL.
     - Fields: topic (12 TOPICS), correct option A-D, question text, options A-D, legal explanation; all required.
- Video view `video` (L883-929):
  - "+ Video dars qo'shish (Admin)" button shown only to admin.
  - Form: title, topic (12), YouTube URL.
  - Each card gets "O'chirish" for admin only.
- Blog view `blog` (L1213-1341). Visible to ALL:
  - "Yangi maqola qo'shish" opens form: title, author (required), category (11 options), responsibility checkbox (required), summary, body (one paragraph per line).
  - Reader shows "Maqolani o'chirish (Admin)" and "Google SEO (.html) yuklash".
- Profile: "Admin" badge next to name for admin.

## Rules
- Who is admin: `ADMIN_EMAIL = 'jnbek93@gmail.com'` (L4512). Check is `currentUser.email.toLowerCase() === ADMIN_EMAIL`, client-side only. No roles in data.
- Admin is always PRO (set on sign-in when no cloud doc exists or cloud `isPro` is boolean).
- Users table: `users` collection, `limit(50)`, no ordering, search or paging. Toggle writes `users/{uid}.isPro = !current` (merge). User sees it on their next sign-in/page load.
- Ticker save:
  - Requires >= 1 non-empty line.
  - Always saves to localStorage and re-renders.
  - Writes `site_settings/ticker` {lines[], updatedAt ISO} only if admin.
  - Reset restores the 4 DEFAULT_TICKER_LINES (see 09) locally and in cloud (if admin).
- Videos:
  - URL must match a YouTube pattern (watch?v=, embed/, shorts/, youtu.be) with an 11-char id.
  - Save: local cache + `videos/{id}` {id: 'vid_<ms>', title, topic, url, createdAt ISO} if admin.
  - Delete: removes local and the cloud doc if admin.
  - Public list: `videos` orderBy createdAt desc, limit 50.
  - Playback: YouTube embed with autoplay; thumbnail from img.youtube.com.
- Articles (NO admin check anywhere):
  - Add: id 'art_<ms>', date = today, readTime = ceil(words/120) min, author defaults "Nodirbek Jalilov".
  - relatedTopic map: Milliy sertifikat/Konstitutsiya -> konstitutsiya, Mehnat huquqi -> mehnat, Huquqiy maslahat -> fuqarolik, others -> konstitutsiya.
  - Writes `articles/{id}` {id, category, relatedTopic, title, author, summary, date, readTime, paragraphs[], createdAt ms} for any visitor when Firestore is up.
  - Delete removes `articles/{id}` for any visitor.
  - Public list: `articles` orderBy createdAt desc, limit 30, merged with 3 built-in DEFAULT_ARTICLES (art1-art3).
  - Blog filter chips cover only 4 of 11 categories.
- SEO export (L5044): builds a standalone `maqola-<slug>.html` with canonical `https://myhuquqpro.uz/<file>`, OG tags, Google Scholar `citation_*` meta and ScholarlyArticle JSON-LD; downloaded for manual upload and manual sitemap.xml edit.
- Question bank tools (any visitor; affect only that browser's localStorage `huquqtest_questions_v3`):
  - Add question: MCQ only, id 'custom_<ms>'. Cannot add open/Y-2 types.
  - Export: downloads `huquq_test_bazasi.json`.
  - Import: replaces the whole bank. Validation only checks that item[0] has `text` and an `options` array.
  - Reset: restores the built-in bank. Confirm text says "21 ta savol"; the built-in bank actually has 800 (729 MCQ, 71 open).
  - Nothing reaches other users; publishing questions today means editing the HTML file.

## Data
- Firestore collections written by admin flows:
  - `users/{uid}.isPro` (boolean).
  - `site_settings/ticker`: lines[], updatedAt.
  - `videos/{id}`: id, title, topic, url, createdAt.
  - `articles/{id}`: fields above (written by anyone).
- Rebuild tables:
  - users.role ('user' | 'admin').
  - site_settings (key, value jsonb, updated_at, updated_by), e.g. key 'ticker'.
  - videos (id, title, topic_id, youtube_url, youtube_id, created_at, created_by).
  - articles (id, slug, category, related_topic_id, title, author_name, summary, paragraphs or body, published_at, created_at, created_by).
  - questions (id, topic_id, type mcq|open|y1|y2, text, scenario_text, options[], correct_index, accepted_answers[], display_answer, explanation, is_active).
  - pro_codes (see 07).
  - audit_log (recommended: who toggled PRO, edited ticker, deleted content).

## Rebuild notes
- Admin authorisation must be server-side (role on user, checked by Express middleware on every admin route). Seed jnbek93@gmail.com as admin.
- Firestore security rules are not in the repo. Every protection today depends on rules nobody can see. If rules are open:
  - Any visitor can write `users/*.isPro` (self-grant PRO).
  - Any visitor can create/delete articles.
  - Any visitor can read all user emails.
- Stored XSS (all via innerHTML without escaping):
  - Article title/summary/category/author on blog cards (anyone can write).
  - Video title.
  - Ticker text/URL.
  - Admin users table `name`/`email` (name comes from self-chosen registration name).
  - Escape or sanitise in the rebuild.
- Gate article create/delete, question bank editing and SEO export to admin. Questions should live in Postgres and be editable by admin for all users (today's local-only editing has no real effect).
- SEO export becomes unnecessary: Next.js can server-render `/maqola/<slug>` pages with the same meta (canonical, OG, citation_*, JSON-LD) and add them to a generated sitemap.
- Users table needs paging/search; 50-row cap will break.
- Bugs to not port:
  - Video list is fetched (`loadCloudVideos`) only when someone clicks the home leaderboard "Yangilash" button (L4954-4961). Same for initial render of video grid/chips (non-admins) and the audio grid. Visitors normally see an empty video/audio page.
  - Ticker can be edited and "saved" locally by anyone with devtools; harmless but confusing.

## Open questions
- Should articles be admin-only, or should guest authors submit for approval? (The responsibility checkbox and the paid "publish your article" service sp14 hint at guest authors.)
- Keep SEO export button, or replace fully with server-rendered article pages?
- Is a second admin/editor role needed (e.g. for the consulting lawyer)?
- Should admin be able to adjust user coins or revoke PRO codes? Not present today ("add nothing" suggests no).
