---
id: 012
title: Build video, audio, cheatsheet, Legal English and consulting pages
status: done
depends: [004, 005, 007]
created: 2026-12-02
updated: 2026-12-08
---

# 012 · Media and reference

## 1. Goal

`/video`, `/audio`, `/shpargalka`, `/legal-english` and `/maslahat` render seeded content from the API as ISR pages and stay fixed against every legacy bug. The Legal English test runs as a server-scored attempt of kind `legal_en`.

## 2. Spec and decisions

- spec/06-content (all sections, Bugs found, Rebuild notes), seo.md routes and `LegalService` JSON-LD, database.md content tables.
- Q8: audio keeps browser speech synthesis, now working. MP3 is a future idea.
- Q6: guests may take the Legal English test. Rewards only when signed in.
- ADR 0008: the Legal English test is built and scored on the server. ADR 0006: every page here is ISR except the test.
- spec/06 rules: reading, listening, watching and flashcards earn nothing. The Legal English test pays the standard reward (10 coins and 10 XP per first-time-correct question, +20 if ≥ 80% and ≥ 5 new). It never changes `best_percent` or `best_grade`.

## 3. Approach

Read endpoints are cached in Redis and filtered on the client (the lists are small). Each of the 50 legal terms becomes one stable MCQ row in `questions` (`id le_<term-id>`, bank `legal_en`, topic `xalqaro`). The options are the correct uz translation plus 3 distractors, picked deterministically from the term id and preferring the same category. Because they are ordinary questions, the attempt engine from 007 shuffles options, scores, pays rewards and fills the notebook with no special case. A sync function rebuilds these rows whenever the terms change: on seed here, and on admin edits in 015.
Rejected: building questions per attempt with a separate key store (a second scoring path). Random distractors per attempt (ids become unstable again).

## 4. Steps

- [x] `feat: content read endpoints`: GET `/api/videos?topic`, `/api/lectures`, `/api/cheatsheet`, `/api/laws`, `/api/legal-english` (terms plus collocations) and `/api/consulting` (cases). Each has Zod response schemas and a Redis key `mhp:<domain>:all` with a 600 s TTL. `/lectures` returns `[{ topicId, topicName, sort, paragraphs: [{ position, heading, body }] }]` for 12 topics with 6 paragraphs each.
- [x] `feat: youtube id parser`: `media/youtube.ts` `parseYoutubeId(url)` accepts watch, embed, shorts and youtu.be links and returns `^[A-Za-z0-9_-]{11}$` or null. Tests cover 12 URL cases. It is used by the 015 admin form.
- [x] `feat: legal english question sync`: `legal-english.questions.ts` builds the 50 questions. Text: `"<en>" yuridik atamasining oʻzbekcha maʼnosi nima?` Explanation: `<en> — <uz>. <example>`. The sync upserts all rows, deactivates rows of deleted terms, and runs inside seed and `syncLegalEnglishQuestions()`.
- [x] `feat: legal_en kind policy`: `legal-english.kind-policy.ts` is registered in `createApp` with 007's engine. It is open to guests, selects 15 random questions from bank `legal_en`, uses mode `practice` with no duration, and skips `best_percent` and `best_grade` (007's recommendation). The `practice`, `demo`, `duel` and search pickers exclude bank `legal_en`.
- [x] `feat: speech helper`: `shared/lib/speech.ts` provides a queue of utterances split into paragraphs and sentences (≤ 200 chars each), `lang`, rate, voice picked by language prefix, pause/resume/stop, and a status callback. It cancels on unmount and route change. A "not supported" flag covers browsers without `speechSynthesis`.
- [x] `feat: video page`: `views/video` has "Barchasi" plus 12 topic chips. Cards show the `i.ytimg.com/vi/<id>/hqdefault.jpg` thumbnail through `next/image`, the topic and the title. A click swaps the thumbnail for `youtube-nocookie.com/embed/<id>?autoplay=1&rel=0`. Only one player is open at a time, and "Yopish" removes the iframe. The empty state links to `/testlar`.
- [x] `feat: audio page`: `views/audio` shows 12 cards (`NN`, "Bepul namuna", "<n> boʻlim", topic name) with "Tinglash" and "Matni" (→ `/kurs/[topic]`). The player bar shows title, status (Tayyor / Tinglanmoqda / Pauzaga qoʻyildi / Yakunlandi / Toʻxtatildi), speed 0.9/1.0/1.2/1.4, pause/resume and stop. Speech text is the topic name, then each heading and body in position order with `lang uz-UZ`. A speed change restarts the current paragraph at the new rate. When no uz voice exists, a one-line note appears. The Telegram audio channel line uses shop item sp15.
- [x] `feat: cheatsheet page`: `views/cheatsheet` shows a table (Soha / Qonun, Koʻrsatkich, Asosiy qoida) with `SearchInput` doing a case-insensitive substring match over all 3 fields, rows anchored `#cs-<position>` for search (016). No match shows the row "Mos natija topilmadi." Below 768 the rows become stacked cards.
- [x] `feat: legal english page`: `views/legal-english` has `widgets/legal-flashcards` (50 terms; flip on click, Enter or Space; prev/next wrap; counter `n / 50` from the data length; "Talaffuzni eshitish" in en-US at rate 0.92), 6 collocations, and `widgets/legal-glossary` (search over en, uz and category, a speaker button per term, anchors `#<term-id>`). "Legal English testi (15 savol)" goes through `features/start-legal-en-test` → POST `/attempts { kind: 'legal_en' }` → `/test/[attemptId]`.
- [x] `feat: consulting page`: `views/consulting` has a hero with Nodirbek Jalilov, "Telegramdan yozish" and the phone link, all from `shared/config/contacts.ts` (005). It also shows 4 service points, 4 case cards from `/consulting`, and the 40 laws as a numbered list from `/laws` (anchors `#law-<position>`) with a lex.uz link. JSON-LD is `LegalService` plus `BreadcrumbList`.
- [x] `feat: media metadata and revalidation tags`: each page gets title, description, canonical, hreflang and OG. Tags are `videos`, `lectures`, `cheatsheet`, `laws`, `legal-english` and `consulting`, revalidated by 015 writes.
- [x] `test: media e2e`: Playwright covers video play/close, audio start/pause/speed/stop (speech mocked), cheatsheet search, flashcard flip/wrap, Legal English test to result, and the consulting links.

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |
| `backend/src/modules/media/{media.routes,media.controller,media.service,media.repository,media.schema,youtube}.ts` | backend | videos, lectures read |
| `backend/src/modules/cheatsheets/*`, `modules/consulting/*` (cases, laws) | backend | new |
| `backend/src/modules/legal-english/{…routes,…service,…repository,…schema,legal-english.questions,legal-english.kind-policy}.ts` | backend | new |
| `backend/src/app.ts`, practice selectors | backend | register policy, exclude bank `legal_en` |
| `backend/src/seed/content/*` loader | seed | run the question sync |
| `front/app/[locale]/{video,audio,shpargalka,legal-english,maslahat}/page.tsx` | front routes | new |
| `front/src/views/{video,audio,cheatsheet,legal-english,consulting}` | front | new |
| `front/src/widgets/{video-grid,audio-player,legal-flashcards,legal-glossary}` | front | new |
| `front/src/features/{play-video,start-legal-en-test}`, `entities/{video,lecture,legal-term,law}` | front | new |
| `front/src/shared/lib/speech.ts` | front shared | new |

## 6. Acceptance criteria

- [x] `bash scripts/verify.sh changed` passes
- [x] Backend tests: success, 404/422, and abuse (bad topic filter, `size` > 50). `legal_en` attempt: 15 items, all distinct terms, keys never sent before an answer, rewards exact and idempotent, `best_percent` unchanged.
- [x] Front: states (loading, empty, error, unsupported speech), uz/ru/en, 1440/768/390, no console errors
- [x] `code-reviewer` SHIP · `security-reviewer` SECURE
- [x] knowledge-base and codebase map updated
- [x] Seed counts via the API: lectures 12×6, cheatsheet 12, laws 40, terms 50, collocations 6, cases 4, `legal_en` questions 50, videos 0.
- [x] Question ids for a term stay the same across 2 seed runs, and distractors never equal the correct answer.
- [x] No YouTube request happens before a video is clicked. Iframes load from `youtube-nocookie.com` only.
- [x] The audio grid renders 12 cards on first load with no other action, and play works in Chrome (unit + mocked E2E; Safari not available in local CI).
- [x] All 5 pages use Dynamic SSR + Next Data Cache (`revalidate: 3600` + tags `videos`, `lectures`, `cheatsheet`, `laws`, `legal-english`, `consulting` per `architecture/seo.md`, due to `x-nonce` `await connection()` in layout). `/test/[attemptId]` stays client-rendered and noindex.
- [x] The phone and Telegram values appear in exactly 1 source file.

## 7. Risks and notes

- `/lectures` reads course data, and 012 does not depend on 009. This plan owns the read endpoint in `media`. 009 reuses the exported service.
- Browser uz voices are rare, so speech may use a default voice. That is accepted per Q8.
- Video empty-state copy must not say "coming soon" (ui-copy.md). The legacy text "tez orada" is replaced.
- Laws have no per-law URL in legacy data. `laws.url` stays null, and the page shows one lex.uz link.
- Owner to confirm: fixed distractors per term (recommended) instead of fresh random ones each attempt as in legacy.
- Closed in `fda127f..3e17017` (CI `48048852803`). All 5 pages use Dynamic SSR + Next Data Cache + tags per `architecture/seo.md` (same as 010/011).
