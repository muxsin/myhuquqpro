# 03 · Tests: practice, national-certificate exam, results, mistakes
Single client-side quiz engine (`startQuiz` / `finishQuiz` in `index.html`) shared by demo, topic practice, national exam, notebook, course (04) and duel (05).

## Screens
### Home (`view-home`) test entry points
- Practice timer select `practice-timer-select`: 0 (unlimited), 15, 30 (default), 45, 90 min. Applies only to demo and topic practice.
- Button "Bepul Demo Test (25 savol)" -> demo practice.
- Button "Milliy Sertifikat Imtihoni (45 savol • 90 daq)" -> national exam (PRO).
- Quick stats: "Huquq sohalari" = `TOPICS.length` (12); attempts; best % and best grade; plan (Bepul / PRO Faol) with the PRO demo code `HUQUQ2026` printed in plain text.
- Sections hub: nav buttons to course, duel, legalen, shop, consulting, blog, cheatsheet, profile ("Mening xatolarim" = notebook).
- Global search (min 2 chars): top 5 matches over question text+explanation, plus cheatsheet, 40 laws, articles. A "Test" hit only navigates to home (no deep link to the question or topic).
- Topic grid: 12 cards (name, desc, fixed badge "25 savol / mashq"; per-topic count is computed but not shown) -> "Batafsil / Mashq" starts topic practice.
- DTM calculator: cert grade select (A+/A = 93, B+ = 79, B = 70, C+ = 60, C = 51) + 2nd subject (clamped 0-63) + 3 mandatory subjects (clamped 0-33) = total, 1 decimal, max 189. Not linked to user results.
- Leaderboard top-10 (#, name, rank, best %, XP): owned by 02; "best %" comes from any finished test.

### Quiz (`view-quiz`)
- Empty state when no quiz is active.
- Header: mode badge ("Mashq rejimi (izohli)" if mode = practice, otherwise "Imtihon simulyatori", incl. duel and course stage 3), title, countdown (hidden when duration 0), "Saqlash" (star) and "Belgilash" (flag) toggles.
- Progress: "Savol i / N", topic name, progress bar.
- Scenario box above the question when `scenarioText` exists.
- MCQ: 4 option cards A-D. Open question: single text input.
- Practice MCQ: after a click options lock; correct = green, chosen wrong = red; explanation box "To'g'ri javob!" / "Noto'g'ri. To'g'ri javob: X".
- Exam/duel: selection highlighted only; changeable until finish; no explanations.
- Prev / Next (Next hidden on last) / Finish (always visible) -> confirm modal stating number of unanswered.
- Side map: numbered grid; current = blue, flagged = amber (overrides answered), answered = green; "answered / N"; click jumps.

### Results (`view-results`)
- Empty state when no result in memory.
- Summary: label ("Imtihon natijasi" if mode exam else "Mashq natijasi"), title, grade text, grade badge, "c / t to'g'ri (p%)".
- Buttons: "Qayta ishlash" (retry), "Boshqa test tanlash" (home).
- Certificate generator: full-name input -> canvas 1200x850 -> PNG download `MyHuquqPro_Sertifikat.png`.
- Duel result card (see 05).
- Per-topic breakdown bars: green >= 70%, amber >= 50%, red < 50%.
- Review list, filter All / Only wrong: question #, topic, correct/wrong, text, user answer ("Belgilanmagan" / "Javob yozilmagan"), correct answer (only if wrong; open uses `displayAnswer` or first `acceptedAnswers`), explanation. Button to notebook.

### Mistakes notebook (inside `view-profile`)
- Tabs: "Xato qilinganlar (n)" / "Saqlanganlar (n)". Cards: topic, text, correct answer, explanation, remove.
- Buttons: "Qayta ishlash (Test)" (practice up to 25), "Tozalash" (clear current tab, no confirm).

## Rules
### Question selection (`pickSmartQuestions(pool, count)`)
- Unseen IDs first, then seen; each group shuffled with `sort(() => Math.random() - 0.5)` (biased shuffle); take `min(count, pool.length)`.
- IDs are marked seen at selection time (not on answer). Seen list in localStorage, last 1000 kept, never reset.
- Answer options are never shuffled. Correct index in `DEFAULT_QUESTIONS` MCQs: A 140, B 544, C 45, D 0 (of 729). Always picking B scores about 75%.

### Modes
| Entry | Pool | Count | Mode | Timer | Gate |
|---|---|---|---|---|---|
| Demo | whole `questionsBank` (incl. open) | 25 | practice | timer select | free |
| Topic practice | `questionsBank` of topic (61-72) | 25 | practice | timer select | free |
| National exam | see below | 45 | exam | 90 min | PRO |
| Notebook practice | wrong or saved IDs found in `questionsBank` | <= 25 | practice | none | free |
- National exam variant: 32 "Y-1" via `pickSmartQuestions([...questionsBank, ...CERT_Y1_EXTRA], 32)` (any topic; can include `type: 'open'` items from DEFAULT_QUESTIONS) + 1 random set of `CERT_Y2_SETS` (3 scenario MCQs, fixed order) + 10 of 20 `CERT_OPEN_BANK`. Order Y-1, Y-2, O.
- Not PRO -> toast "...Sinov kodi: HUQUQ2026" and redirect to manage view.
- Notebook practice is broken: it calls undefined `shuffleArray` -> ReferenceError, nothing starts.

### Answering and scoring
- MCQ correct iff selected index === `correct`. Open: `trim().toLowerCase()`, collapse whitespace, exact match against any `acceptedAnswers`. No apostrophe or Cyrillic/Latin normalisation.
- Every question weight 1; unanswered = wrong. `percent = Math.round(correct / total * 100)`.
- Grade (`calculateGrade`, all modes): >= 90 A+; >= 80 A; >= 70 B+; >= 60 B; >= 50 C+; >= 40 C; else "Tayyor emas". No official BMBA weighting/scaling.
- Practice open-question bug: explanation appears only after navigating away and back, and compares to `q.correct` (undefined) -> always "Noto'g'ri. To'g'ri javob: undefined".
- Timer: `setInterval` 1 s; at 0 -> toast "Imtihon vaqti tugadi" + auto finish. Keeps running if the user leaves the quiz view; starting a new quiz stops it. Reload loses the attempt (nothing persisted mid-attempt).
- Retry: same questions/order; duration = mode exam ? N x 60 s : 0. National-exam retry gets 45 min (not 90); practice retry loses its timer; `courseMeta`/`duelMeta` dropped.

### Side effects of every finish (`finishQuiz`)
- Wrong/unanswered IDs prepended to `wrongIds` (dedup, cap 200). Only in notebook "wrong" practice are correct IDs removed.
- Coins = 10 x newCorrect + 20 bonus if percent >= 80 AND newCorrect >= 5. newCorrect = IDs answered correctly for the first time on this device (`solvedIds`). XP += same amount. `attempts += 1`. `bestPercent`/`bestGrade` replaced if higher (any mode, any length).
- Toast "+N Coin" (notes repeated answers earned nothing). Then `syncUserToCloud()` (Firestore `users` + `leaderboard`, see 02).
- Star toggle: prepend/remove in `savedIds` (cap 200), synced immediately.
- Notebook lists only IDs present in `questionsBank`; national-exam IDs (`c_*`) are added to `wrongIds` and counted but never displayed.

### Certificate on results
- Shown for every non-course result at any score (incl. 0% / "Tayyor emas", demo, duel). Course results: only stage 3 with >= 90% (04).
- Canvas text: "SERTIFIKAT", typed name (free text), subtitle (course topic or "Yo'nalish: <quiz title>"), "p% • Daraja: g", "c / t to'g'ri javob", issue date (UTC `YYYY-MM-DD`), ID `MHP-` + last 6 digits of `Date.now()`, seal with project lead name and site URL.
- Nothing stored; not verifiable; only possible while the result is in memory.

### PRO gating
- Only the national exam. PRO = localStorage boolean; codes `HUQUQ2026`, `PRO2026`, `SERTIFIKAT` hard-coded in JS; or 5000 coins (see 02).

## Data
- `TOPICS` (12): `id`, `name`, `icon` (emoji), `desc`. IDs: konstitutsiya, nazariya, fuqarolik, oila, mehnat, mamuriy, jinoyat, jinoyat_protsess, ekologiya, xalqaro, istemolchi_im, sud_huquq.
- `DEFAULT_QUESTIONS` (800, unique IDs): MCQ `{id, topic, text, options[4], correct 0-3, explanation}` x726; MCQ + `scenarioText` x3; open `{id, topic, type:'open', text, acceptedAnswers[2-3], explanation}` x71 (no `displayAnswer`).

| Topic | Total | Open |
|---|---|---|
| konstitutsiya | 72 | 6 |
| mamuriy | 72 | 6 |
| jinoyat | 71 | 6 |
| jinoyat_protsess | 71 | 6 |
| nazariya | 70 | 5 |
| fuqarolik | 67 | 6 |
| oila | 66 | 6 |
| mehnat | 66 | 6 |
| istemolchi_im | 62 | 6 |
| ekologiya | 61 | 6 |
| xalqaro | 61 | 6 |
| sud_huquq | 61 | 6 |
- `CERT_Y1_EXTRA` (44): `{id 'c_y1_N', topic, type:'y1', text, options[4], correct, explanation}`. Topics: konstitutsiya 12, mehnat 8, nazariya 6, fuqarolik 6, oila 6, jinoyat 5, sud_huquq 4, mamuriy 3, xalqaro 2, istemolchi_im 2, ekologiya 1, jinoyat_protsess 1.
- `CERT_Y2_SETS` (4 sets x 3 = 12): `{id 'c_y2_S_N', topic, type:'y2', scenarioText, text, options[4], correct, explanation}`; every item carries its own `scenarioText`. Sets: mehnat x3; fuqarolik, fuqarolik, oila; konstitutsiya x2, jinoyat; oila x2, fuqarolik.
- `CERT_OPEN_BANK` (20): `{id 'c_o_N', topic, type:'open', text, acceptedAnswers[], displayAnswer, explanation}`. Topics: konstitutsiya 7, mehnat 4, fuqarolik 3, istemolchi_im 2, oila/jinoyat/jinoyat_protsess/mamuriy 1 each.
- Total built-in questions: 876.
- Per-device localStorage: stats `{attempts, bestPercent, bestGrade, coins, xp}`, `wrongIds`, `savedIds`, `solvedIds`, seen IDs, PRO flag, optional `questionsBank` override.
- `questionsBank` override: any visitor can add a question, import JSON (replaces bank; only item 0 validated), export, reset (confirm text says "21 ta savol", stale) on the manage view.
- In-memory attempt: `{title, mode, questions, currentIndex, answers[], flagged[], timerSec, startedAt, duelMeta, courseMeta}`. Result adds `correctCount, total, percent, gradeInfo, topicMap, elapsedSec`.
- Rebuild entities: `question` (type mcq/open, exam_section y1/y2/o, scenario_set_id, accepted_answers, display_answer), `scenario_set`, `attempt` (user, kind, started_at, deadline, finished_at, score), `attempt_question` (order, option permutation, answer, correct), `user_question_state` (seen, solved, wrong, saved), `certificate`.

## Rebuild notes
- Today every answer key and `acceptedAnswers` ships in the page; send questions without keys and score on submit.
- Server-side: selection, option shuffling (store permutation per attempt), scoring, deadline (`started_at + duration`, small grace), coins/XP, solved/wrong/saved/seen, PRO entitlement (manual codes, single-use, server-validated).
- Coin farming today: clearing localStorage resets `solvedIds`; editing storage sets coins/PRO directly.
- Persist in-progress attempts so reload/navigation resumes; timer must not depend on the tab.
- Fix the B-heavy answer key by shuffling options per attempt (Fisher-Yates).
- Exam Y-1 part should exclude open items; decide whether practice bank items belong in the Y-1 pool.
- Open-answer matching: normalise apostrophes (' ʻ ʼ ‘ ’ `), Latin/Cyrillic, trailing punctuation, units.
- Escape question, option and explanation text (current `innerHTML` rendering); content comes from an admin CMS, not per-device JSON import.
- Notebook must resolve all question IDs (incl. exam banks); fix notebook practice; fix retry durations.
- Certificates: issue server-side with unique verifiable ID and verify page, only for eligible results.
- Decide which attempts count for `bestPercent`/leaderboard (today a 1-question notebook run counts).

## Open questions
- Should the national exam keep raw-% grades (A+ >= 90 ...) or use the official BMBA section weights and grade boundaries?
- Should all 800 practice questions remain free, with only the national exam behind PRO?
- Should a certificate be offered for practice/demo/duel results at all (currently any score)?
- On practice-timer expiry, auto-finish (current) or just warn?
