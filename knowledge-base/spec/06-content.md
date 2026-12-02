# 06 · Content sections
Blog, video, audio, cheatsheet, Legal English and consulting: mostly hard-coded arrays in `index.html`, plus Firestore `articles` and `videos`. Source refs are `index.html` line numbers.

## Screens
- Blog `view-blog` (L1213-1341):
  - Header "Maqolalar va huquqiy tahlillar" + "Yangi maqola qo'shish" button (visible to everyone).
  - Paid-service banner: article writing + Google indexing, "Buyurtma berish (Telegram)" -> t.me/Nodirbek_Jalilov (shop item sp14, 149 000 so'm).
  - Editor panel (collapsible): title, author, category (11 options), required disclaimer checkbox (author is responsible for content), summary ("anons"), body textarea (one paragraph per line).
  - Filter chips: Barchasi, Milliy sertifikat, Konstitutsiya, Mehnat huquqi, Huquqiy maslahat (only 4 of 11 categories).
  - Card: category, readTime, title, summary, "author • date", "O'qish" button. Empty: "Bu bo'limda hozircha maqolalar yo'q."
  - Reader: back, "Havolani nusxalash" (copies `<url>#maqola=<id>`), category, title, meta "Muallif: X • date • O'qish vaqti: N daqiqa", paragraphs, donation card 8600 3329 8588 3945 (Jalilov N.) with copy button, "Google SEO (.html) yuklash", "Maqolani o'chirish (Admin)", "Mavzu bo'yicha test ishlash".
- Video `view-video` (L883-929):
  - "+ Video dars qo'shish (Admin)" button, shown only to admin email.
  - Admin form: title, topic (12 TOPICS), YouTube URL.
  - Player card: title + iframe `youtube.com/embed/<id>?autoplay=1`, "Yopish" clears src.
  - Topic chips (Barchasi + 12). Cards: `img.youtube.com/vi/<id>/hqdefault.jpg` thumb, topic, title, "Darsni ko'rish", admin "O'chirish".
  - Empty: "Video darslar tez orada joylanadi".
- Audio `view-audio` (L824-880):
  - Player bar: now-playing title, status (Tayyor / Tinglanmoqda / Pauzaga qo'yildi / Yakunlandi / To'xtatildi), speed select 0.9/1.0/1.2/1.4, "Pauza / Davom", "To'xtatish".
  - Paid upsell: closed Telegram audio channel, MP3 summaries of 40 laws, "Audio-Kanalga ulanish (89 000 so'm)" -> t.me/Nodirbek_Jalilov (also shop item sp15).
  - Grid meant to show 12 cards (one per TOPIC): "NN • Bepul namuna", "<n> bo'lim", topic name, lecture title, "Tinglash", "Matni".
- Cheatsheet `view-cheatsheet` (L1078-1103): table "Soha / Qonun | Ko'rsatkich | Asosiy qoida" + search box; empty row "Mos natija topilmadi."
- Legal English `view-legalen` (L1106-1163):
  - "Legal English Testi (15 savol)" button.
  - Flashcard: category, English term; click flips to Uzbek + example; prev/next (wraps); "Talaffuzni eshitish".
  - 6 static collocation tips (Pursuant to, Shall, Hereinafter referred to as, Null and void, Beyond a reasonable doubt, Force majeure).
  - Searchable glossary grid: category, speaker button, term, Uzbek, example.
- Consulting `view-consulting` (L1166-1210):
  - Hero "Yurist Nodirbek Jalilovdan maslahat oling": "Telegramdan yozish" (t.me/Nodirbek_Jalilov), "tel:+998995147148".
  - 4 service bullets: oral/written advice, claims and complaints, contract review, individual certificate prep.
  - 4 case cards (badge, question, solution).
  - "40 ta Rasmiy Qonunchilik Hujjati" list (plain numbered strings), link to lex.uz.
- Floating "Huquqiy yordam" button on every view -> t.me/Nodirbek_Jalilov (L5520).
- Global search (home, L5147): questions (5), cheatsheet (4), 40 laws (4), articles (3).

## Rules
- PRO gating: none on any content section. Only "Bepul namuna" labels and paid Telegram upsells.
- Contact flow: plain links only (Telegram, phone). No form, no request record, no tracking. Payment is manual card transfer + receipt in Telegram (shop modal L4219).
- Articles:
  - Order: cloud articles (Firestore `orderBy createdAt desc limit 30`) first, then DEFAULT_ARTICLES not overridden by id (L4655). Local-only: newest added on top (unshift).
  - New article: id `art_<ms>`, date = today, readTime = ceil(words/120) min, author default "Nodirbek Jalilov", relatedTopic from 4-entry map, else `konstitutsiya` (L3333).
  - Add, delete and SEO export have NO admin check in code (L3325, L4226, L5044); Firestore writes happen for any visitor; only Firestore rules (not in repo) could stop them.
  - Defaults cannot be deleted for good: they are re-merged on every cloud load.
  - Practice button: quiz with all questions of `relatedTopic`, mode practice, no timer.
  - Deep link `#maqola=<id>` opens the reader if the id exists (L4495).
- Videos: admin = email `jnbek93@gmail.com` (client check). URL must match YouTube watch/embed/shorts/youtu.be with 11-char id. Firestore `orderBy createdAt desc limit 50`.
- Audio is produced by the browser Web Speech API (`speechSynthesis`, lang `uz-UZ`, L5289): text = topic name + lecture title + 6 lecture paragraphs. No audio files. Most browsers have no uz voice and read with a default voice. Speed applies only at start.
- Legal English pronunciation: `speechSynthesis`, lang `en-US`, rate 0.92 (L4360). No audio files.
- Legal English test (L4414): 15 random of 50 terms; question "\"<en>\" yuridik atamasining o'zbekcha ma'nosi nima?"; 4 options (correct uz + 3 random uz); practice mode, no timer, topic `xalqaro`; explanation shows term + example.
- Coins/XP: reading, listening, watching, flashcards earn nothing. Quizzes started from blog or Legal English use the normal quiz award: 10 coins/XP per first-time-correct question id, +20 if >= 80% and >= 5 new (L2771).
- Cheatsheet search: case-insensitive substring over topic, metric, rule.
- Glossary search: substring over en, uz, cat.

## Data
- Article: id, category, relatedTopic, title, author, summary, date (YYYY-MM-DD), readTime (text), paragraphs[] (plain text), createdAt (ms, Firestore only). Built-in: 3 (`art1`-`art3`, L3177). Uzbek only.
- Article categories (editor): Milliy sertifikat, Konstitutsiya, Davlat va huquq nazariyasi, Fuqarolik huquqi, Oila huquqi, Mehnat huquqi, Ma'muriy huquq, Jinoyat huquqi, Ekologiya huquqi, Xalqaro huquq, Huquqiy maslahat (11).
- Video: id `vid_<ms>`, title, topic (TOPIC id), url, createdAt (ISO string). Built-in: 0 (a placeholder sample is dead code, L5351).
- Audio lecture: reuses TOPICS (12) and LECTURES (12 topics x 6 paragraphs, L3852; shared with the course, see course spec).
- Cheatsheet item: topic (law + article), metric, rule. Built-in: 12 (L3410).
- 40 official laws: 40 strings with number prefix (L3448).
- Legal English term: en, uz, cat, ex. Built-in: 50 (L4276). Categories: Criminal 10, Civil 9, Constitutional 8, Business 6, Procedure 6, Contract 5, International 3, Labor 2, Family 1.
- Collocation tips: 6 static (L1144).
- Consulting case: badge, title, solution. Built-in: 4 (L4437).
- Contacts: Telegram @Nodirbek_Jalilov, phone +998 99 514 71 48, email jnbek93@gmail.com (shop modal), card 8600 3329 8588 3945.
- localStorage: `myhuquqpro_articles_v1`, `myhuquqpro_videos_v1`.

## Bugs found (do not port)
- Audio library never renders: `renderAudioLibrary` is called only inside the leaderboard "Yangilash" click handler (L4954-4963), and it throws because LECTURES values are arrays but the code reads `lec.paragraphs` / `lec.title` (L5264, L5299). Play would throw the same way.
- Videos never load from Firestore: `loadCloudVideos` sits in the same handler after the throw. Non-admins never get the grid or chips rendered; admin sees only videos in their own localStorage.
- "Matni" calls `openCourseTopic`, which does not exist; it only switches to the course view.
- Global search reads `c.law`, `c.value` (cheatsheet) and `a.body` (articles); real fields are topic/metric and paragraphs, so those matches are mostly broken (L5160, L5166). 40-law hits navigate to cheatsheet, but the list lives in consulting.
- Stored XSS: article title, summary, category, author and video title are injected with `innerHTML` (L3244, L5405), while anyone can write articles.
- Legal English quiz ids are positional (`le_q_0..14`): coins are paid once per position, not per term; wrong answers add unknown ids to the mistakes notebook; result can raise the user's global best percent/grade.
- 7 of 11 article categories have no filter chip. Flashcard counter HTML says "1 / 30" and a comment says 30 terms; real count is 50. art1 says "35 ta qonunchilik hujjati"; elsewhere 40.

## Rebuild notes
- Server-side: articles, videos, cheatsheet, 40 laws, Legal English terms, collocations, consulting cases as Postgres tables, seeded from built-ins (ADR 0007). Admin CRUD behind role check + Zod; Firestore content is not migrated (ADR 0015).
- Articles: add `slug` (unique), `status` (draft/published), `publishedAt`, `updatedAt`, `authorName`, per-language fields (uz required). Body as sanitized rich text or Markdown rendered server-side; never raw HTML from input.
- Article pages SSG/ISR at a real URL (e.g. `/maqolalar/<slug>`), with ScholarlyArticle JSON-LD and citation_* meta (what the legacy export did, see 10-seo-pages). Replaces the "download .html and upload to Netlify" flow.
- Legacy `#maqola=<id>`: hash never reaches the server; add a small client redirect on `/` mapping `art1`-`art3` to their slugs.
- Video: store YouTube id, not raw URL; validate on server; use `youtube-nocookie.com` embed; lazy-load iframe on click.
- Audio: decide between real MP3 files (stored on VPS, served by nginx) or keep browser TTS. Uzbek TTS is poor in browsers.
- Pronunciation: browser TTS `en-US` is acceptable; optional pre-generated MP3 per term.
- Legal English test: server builds and scores (ADR 0008); stable question ids per term; decide coin policy; do not touch exam best score.
- Consulting: keep Telegram + phone links in config (one place). Optional "request" form is new scope.
- Search: server-side over questions, articles, cheatsheet, laws, terms.

## Open questions
- Should article authoring stay open to any signed-in user (with moderation) or admin only? Legacy UI is open to all.
- Audio: real MP3 recordings, server TTS, or browser TTS? Is the 89 000 so'm Telegram audio channel still sold?
- Do Legal English quizzes award coins/XP in the new system?
- Keep the donation card and shop card number on article pages?
- Are any admin-added Firestore articles worth re-entering by hand as seed content?
