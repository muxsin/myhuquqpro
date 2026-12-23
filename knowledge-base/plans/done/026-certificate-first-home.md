---
id: 026
title: Lead with a certificate level check that sells materials
status: done
depends: [007, 010, 011, 016]
created: 2026-12-23
updated: 2026-12-23
---

# 026 · Certificate level check, visible articles and shop

## 1. Goal

A visitor opens the site, sees it is about the national certificate in law, and checks their level for free. The result names their weak topics and offers the matching test, article and paid material. Shop and articles are one tap away on every page.

## 2. Spec and decisions

- Owner, 2026-12-23: shop and articles are hidden and should earn more; certificate prep is the main purpose and must be visible on entry. A first draft that only rearranged blocks was rejected: a stronger idea is needed.
- Today: shop is under "Koʻproq" and in the hub near the bottom, not in the tab bar or footer. The article service (149 000 soʻm) is a grey line. The result page ends with the review and offers nothing.
- Exists already: the demo is open to guests (Q6) and returns `grade` and `topicBreakdown`; articles have `relatedTopicId`; the DTM calculator maps grades to points.
- Demo questions are drawn at random from the whole bank, so a topic can be missing.
- Spec 07 catalogue, manual ordering and PRO gate stay as they are.
- `standards/ui-copy.md`: real data only. The level is called approximate ("taxminiy").

## 3. Approach

- **Level check = demo.** Same kind, 25 questions, free, guests included. The policy now draws evenly: 2 per topic, the 25th from any topic; unseen first within a topic.
- **Hero, new visitor:** `h1` "Huquqshunoslik milliy sertifikatiga tayyorlaning", button "Darajamni aniqlash", second link to the exam. Beside it the grade scale with DTM points, from the calculator constants moved to `shared/config`.
- **Hero, signed in with a result:** `level` (best demo or exam) on the same scale, points to the next grade, buttons to repeat the check and to open the exam.
- **Result page (demo, practice, exam):** "Keyingi qadam" under the summary: up to 3 weakest topics under 70% with a topic test button each and the related article if there is one; then 3 materials (`Test bazasi`, `Kitob`, by position) with price and `OrderDialog`.
- **Article page:** the same materials block at the end, since search visitors land there.
- **Home order:** hero, stats, materials, topics, latest articles with the paid service card, search, DTM and leaderboard, hub, FAQ. The service card also replaces the grey line on `/maqolalar`.
- **Nav:** Imtihon, Testlar, Kurs, Maqolalar, Doʻkon, Koʻproq (Duel, Video, Audio, Shpargalka, Legal English, Maslahat). Tab bar: Bosh sahifa, Testlar, Maqolalar, Doʻkon, Profil. Footer adds Imtihon and Doʻkon.
- Failed shop or article fetch hides that block only.
- Not chosen: entry popup (annoying, hurts mobile SEO); a new attempt kind (migration for no gain); a 12-question check (too few for a grade).

## 4. Steps

- [x] `feat: draw demo questions evenly from topics` (core-developer)
- [x] `feat: show exam and shop in navigation`
- [x] `feat: add certificate level to session user` (best demo or exam; `bestGrade` also counts single-topic practice)
- [x] `feat: lead home with level check` (hero states, scale, metadata)
- [x] `feat: add materials block` (`widgets/shop-picks`: home, article page)
- [x] `feat: suggest next steps on results`
- [x] `feat: show articles and paid service on home`
- [x] `test: cover level check flow` (guest: home, check, result, order dialog)
- [x] `docs: describe level check and materials`

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |
| `modules/practice/policies/demo.ts`, `lib/select-questions.ts`, `core/attempts/question-pool.ts` | backend | even draw, tests |
| `widgets/{site-header,mobile-tab-bar,site-footer,home-test-entry}/` | front | edit |
| `widgets/{shop-picks,result-next-steps,home-articles}/` | front | new |
| `entities/article/ui/article-service-card.tsx` | front | new |
| `views/{home,result,article,articles}/`, `app/[locale]/(public)/page.tsx` | front | edit |
| `shared/config`, `features/dtm-calculator/`, `messages/{uz,ru,en}.json` | front | edit |
| `e2e/{home,shell,articles,practice}.spec.ts`, `spec-map.txt` | front | edit |

## 6. Acceptance criteria

- [x] `bash scripts/verify.sh changed` passes
- [x] Every demo has at least 2 questions from each topic with enough active questions; short topics are topped up from others
- [x] A guest gets from home to a grade, weak topics and an order dialog without signing in
- [x] `h1` and the level check button visible without scrolling at 1440 and 390
- [x] Shop and articles in one tap from every public page; header fits at 1024 in uz, ru, en
- [x] No weak topics: next steps point to the exam; no related article: that link is absent
- [x] uz/ru/en, 1440/768/390, no console errors, within the Lighthouse budget
- [x] `code-reviewer` SHIP · `security-reviewer` SECURE
- [x] knowledge-base and codebase map updated

## 7. Risks and notes

- Only 3 articles exist, for 2 of 12 topics. The article link on results stays rare until the other 10 topics have one.
- Two questions per topic is a hint, not a measurement; copy must not claim more.
- Follow-up, low: `DeferredSelect` ignores printable keys before its first opening.
- Shipped in `e3205cd..27414b0`; checked on the live site 2026-12-23.
