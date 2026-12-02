---
id: 007
title: Build the attempt engine and practice tests
status: idea
depends: [004, 006]
created: 2026-12-02
updated: 2026-12-02
---

# 007 · Practice tests

## 1. Goal

One server-side attempt engine used by every quiz kind, plus demo and topic practice, the mistakes notebook, results history, rewards, ranks and the leaderboard, with the topics, quiz, results and notebook screens.

## 2. Spec and decisions

- spec/03 (modes, answering, scoring, side effects of finish, rebuild notes), spec/02 (coins, XP, ranks, stats, notebook, leaderboard), ADR 0008 (server scoring), security.md (cheating and abuse).
- Selection: unseen ids first, then seen, each group shuffled (Fisher-Yates, `crypto.randomInt`); ids marked seen at selection.
- Options shuffled per attempt; permutation stored in `attempt_items.option_order`; keys never sent before an answer.
- Practice: first answer locks the item and returns correct option + explanation. Unanswered = wrong. `percent = round(correct / total * 100)`.
- Grades (spec/02 L40, Q10): >= 90 A+, >= 80 A, >= 70 B+, >= 60 B, >= 50 C+, >= 40 C, else `not_ready` ("Tayyor emas").
- Rewards: +10 coins and +10 XP per question answered correctly for the first time ever (`user_question_state.solved_at` was null); +20 bonus when percent >= 80 and new correct >= 5. XP never decreases. One ledger row per attempt, unique `(user_id, 'quiz_reward', attempt_id)`.
- Ranks (spec/02 L38): 0 Talaba, 200 Stajyor, 500 Huquqshunos, 800 Yuriskonsult, 1200 Notarius, 1700 Advokat, 2300 Tergovchi, 3000 Prokuror, 4000 Sudya, 5000 Oliy sud sudyasi, 6500 Konstitutsiyaviy sud sudyasi, 8000 Huquq akademigi. lucide icons, no emoji.
- Demo: 25 from the whole practice bank (incl. open). Topic practice: 25 from the topic's practice bank. Timer 0 / 15 / 30 (default) / 45 / 90 min; at 0 the attempt auto-finishes.
- Q5: results history kept (list of finished attempts in profile). Q6: guests practise demo and topics; coins, XP, notebook (wrong and saved) and history only when signed in; no import on login.
- Leaderboard: top 10 by XP, all time, + my place; no fake rows.

## 3. Approach

`modules/practice` owns `/attempts` and the engine. Each kind is a `KindPolicy` (gate, select, mode `practice | exam`, duration, onFinish hook) injected by `createApp`, so `exams` and `course` (plans 008, 009) register policies without circular imports. Finish runs in one transaction with `SELECT ... FOR UPDATE` on the attempt: score, grade, notebook, `solved_at`, ledger, user stats. A deadline passed by more than the grace is finalised lazily on the next read or write. Starting a new attempt marks the user's other active attempt `expired` (unscored, no rewards, as today). Guests are identified by an httpOnly random `mhp_guest` cookie stored as `guest_token_hash`.
Alternatives: client-side timer or scoring (ADR 0008 forbids); a separate `attempts` module (not in backend.md domain list; practice already owns the flow).

## 4. Steps

- [ ] migration: `attempts.source` (`wrong | saved`, notebook only), `attempts.retry_of`, `attempts.timer_minutes`; verify indexes `attempts (user_id, finished_at desc)`, `user_question_state (user_id, wrong_at)`, `(user_id, saved_at)`
- [ ] core: `backend/src/core/config/constants.ts` (DEMO_SIZE 25, PRACTICE_SIZE 25, NOTEBOOK_SIZE 25, TIMER_CHOICES, ATTEMPT_DEADLINE_GRACE_SECONDS 10, REWARD_PER_NEW 10, BONUS 20, BONUS_MIN_PERCENT 80, BONUS_MIN_NEW 5) and `core/config/ranks.ts`
- [ ] practice lib: `shuffle.ts`, `select-questions.ts` (unseen-first), `normalize-answer.ts` (trim, lower case, collapse spaces, apostrophes ' ʻ ʼ ‘ ’ ` to one, Cyrillic to Latin Uzbek, strip trailing . , ; !), `grade.ts`, unit tests for each
- [ ] practice repository + service: create, get (resume state), answer, flag, finish, lazy deadline finalisation, guest cookie
- [ ] policies: `demo`, `practice`, `notebook` (wrong or saved, up to 25, no timer; correct answers in a `wrong` run clear `wrong_at`)
- [ ] progress module: `rewards.service.ts` (ledger + coins/xp + attempts_count + best_percent/best_grade), `rank.ts`, `leaderboard.*` (Redis `mhp:progress:leaderboard:top10`, 30 s), rank in `GET /auth/me`
- [ ] routes + schema: `POST /attempts`, `GET /attempts/active`, `GET /attempts/:id`, `POST /attempts/:id/answers`, `/flag`, `/finish`; rate limits (create 20/min, answers 60/min per user or guest token)
- [ ] notebook + results routes: `GET /me/notebook?tab`, `PUT/DELETE /me/notebook/saved/:questionId`, `DELETE /me/notebook/wrong/:questionId`, `DELETE /me/notebook?tab`, `GET /me/results` (cursor)
- [ ] backend tests: per route 401/403/404/422; replayed answer, double finish, concurrent finish, late answer, other user's attempt, guest token mismatch, exact rewards, rollback
- [ ] front entities: `entities/attempt` (Zod models, api, query keys, Zustand position store), `entities/question` (`AnswerOption`), `entities/user` (`CoinBalance`, `RankBadge`, `shared/config/ranks.ts` key to lucide icon), `entities/topic` api
- [ ] front features: `start-attempt` (timer select), `answer-question` (keys 1-4 / A-D, Enter next, retry kept offline), `toggle-flag`, `toggle-saved`, `finish-attempt` (confirm with unanswered count), `clear-notebook` (`ConfirmDialog`)
- [ ] front widgets: `question-card`, `exam-bar` (`ExamBar`, `QuestionMap`; timer hidden at 0), `result-summary` (ring, c / t, grade, coins/XP, topic bars green >= 70, amber >= 50, red < 50), `attempt-review` (All / Only wrong), `leaderboard`, `notebook-list`
- [ ] front views: `views/topics` (`/testlar`, demo button, leaderboard), `views/topic` (`/testlar/[topic]`), `views/quiz` (`/test/[attemptId]`), `views/result` (`/natija/[attemptId]`), `views/notebook` (`/profil/xatolar`), `views/results-history` (`/profil/natijalar`); header user menu shows `CoinBalance` and `RankBadge` (final header in 016)
- [ ] e2e `front/e2e/practice.spec.ts`: guest demo, signed-in topic practice to results, refresh resume, notebook practice
- [ ] docs: api.md, database.md, security.md (guest cookie), codebase map

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |
| `backend/src/core/db/schema/activity.ts` + migration | backend core | attempt columns |
| `backend/src/core/config/{constants,ranks}.ts` | backend core | quiz and rank constants |
| `backend/src/modules/practice/{attempts,notebook,results}.{routes,controller,service,repository,schema}.ts` | backend module | engine and routes |
| `backend/src/modules/practice/{policies,lib}/*.ts` | backend module | kind policies, shuffle, select, normalise, grade |
| `backend/src/modules/progress/{rewards.service,rank,leaderboard.routes,leaderboard.service}.ts` | backend module | rewards, ranks, leaderboard |
| `backend/src/app.ts` | backend | inject policies |
| `front/src/entities/{attempt,question,topic,user}/` | front entities | models, api, small UI |
| `front/src/features/{start-attempt,answer-question,toggle-flag,toggle-saved,finish-attempt,clear-notebook}/` | front features | actions |
| `front/src/widgets/{question-card,exam-bar,result-summary,attempt-review,leaderboard,notebook-list}/` | front widgets | blocks |
| `front/src/views/{topics,topic,quiz,result,notebook,results-history}/` + `front/app/[locale]/...` | front views | screens, routes |
| `front/src/shared/i18n/messages/{uz,ru,en}.json` | front shared | strings |

## 6. Acceptance criteria

- [ ] `bash scripts/verify.sh changed` passes
- [ ] Backend tests: success, 401/403/404/422, abuse cases
- [ ] Front: states (loading, empty, error, locked), uz/ru/en, 1440/768/390, no console errors
- [ ] `code-reviewer` SHIP · `security-reviewer` SECURE
- [ ] knowledge-base and codebase map updated
- [ ] Demo has 25 items, topic practice 25 from one topic; unseen ids are picked before seen ones (test with 60 seen of 72)
- [ ] `GET /attempts/:id` and `POST /attempts` never contain `correct_index`, `accepted_answers` or explanations for unanswered items
- [ ] Across 1 000 shuffles each original option lands in each position 20-30% of the time
- [ ] Second answer to a practice item → 409; answer after `deadline_at + 10 s` → 409 and the attempt is finished
- [ ] `"Oʻzbekiston "`, `"o'zbekiston"` and `"ўзбекистон."` all match accepted answer `O'zbekiston`
- [ ] 20 / 25 with 6 new correct → 80%, grade A, +80 coins (60 + 20) and +80 XP; repeating the same quiz → +0; replayed or concurrent finish → one ledger row
- [ ] Rank boundary: 199 XP Talaba, 200 Stajyor, 8 000 Huquq akademigi with no next rank
- [ ] Guest attempt: score shown, no ledger row, no notebook rows; star and history need sign-in
- [ ] Notebook: wrong/unanswered items appear after finish (incl. exam banks); a correct answer in a `wrong` run removes it; clear asks to confirm
- [ ] Leaderboard returns at most 10 rows by XP desc + my place when I am 11th or lower; cached 30 s
- [ ] Results history lists finished attempts newest first, 20 per page

## 7. Risks and notes

- docs change needed: api.md `GET /attempts/active`, `DELETE /me/notebook/wrong/:questionId`, `DELETE /me/notebook?tab`, `POST /attempts` body `source` and `retryOf`, `/flag` body `{ position }`.
- docs change needed: database.md `attempts.source`, `retry_of`, `timer_minutes`; status `expired` means abandoned, not timed out.
- docs change needed: backend.md L39 names `coin_ledger`, `xp_ledger`; database.md has one `ledger` table. This plan uses `ledger`.
- docs change needed: security.md guest cookie `mhp_guest` (httpOnly, 30 days); guest attempts deleted after 7 days (job in plan 020).
- Owner question: which attempts update best % and grade? Recommend demo, practice, exam, course_s2, course_s3; not notebook, duel, legal_en (a 1-question notebook run gives 100% today).
- Retry ("Qayta ishlash") creates a new attempt with `retryOf`: same question ids, new option order, the original timer.
- Rank icon mapping (graduation-cap, notebook-pen, scale, briefcase, stamp, shield, search, shield-check, gavel, landmark, scroll-text, award) needs design review.
- Leaderboard shows the profile name as entered; blocked and deleted users excluded.
