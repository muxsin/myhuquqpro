# 02 · Auth, Profile, XP, Coins, Leaderboard
Firebase Auth (Google popup + email/password) on top of a localStorage-first state; Firestore `users` and `leaderboard` mirror it. Source refs are `index.html` line numbers.

## Screens
- Header (all pages): coin counter `header-coins`, rank title `header-rank` (hidden below `sm`), PRO/"Bepul" badge next to logo, profile button.
  - Profile button text: "👤 Kirish" when signed out, "👤 <first word of name>" when signed in (L4579, L4603). Opens view `profile`.
- Profile view, signed out (L1346-1382):
  - "Google orqali tezkor kirish" button -> Google popup.
  - Email form: name ("Ism-familiya (ro'yxatdan o'tishda)", optional), email (required, type=email), password (required, minlength 6).
  - "Kirish" (form submit) = login; "Ro'yxatdan o'tish" = register.
- Profile view, signed in (L1385-1418):
  - Name, email, "Admin" badge (only admin email), "Chiqish" (logout).
  - 4 tiles: subscription (PRO Faol / Bepul), coins, rank (+ "Keyingi: <rank> — N XP qoldi" or "Eng yuqori unvon!"), best result "NN% (grade)".
- Mistakes notebook (L1420-1438), shown signed in AND signed out:
  - Tabs "Xato qilinganlar (n)" / "Saqlanganlar (n)"; list of question cards with remove button.
  - "Qayta ishlash (Test)" starts a practice quiz of up to 25 from the tab; "Tozalash" clears the tab (no confirm).
- Results view: only the last finished quiz (in memory, lost on reload). No history list exists.
- Home stat tiles: attempts, best %, best grade, plan status (shows demo PRO code). Tile text claims "Natijalar tarixi saqlanadi" but no history is stored.
- Home leaderboard "Respublika Reytingi (Top-10)" (L471-495): columns #, user, rank title, best %, XP; medals for top 3; current user row highlighted "Siz"; "Yangilash" button.
- Toasts for all auth outcomes; errors show raw Firebase `err.message` (English).

## Rules
- Sign-in methods: Google popup (`signInWithPopup`); email/password login; email/password register.
- Register validation (client): email non-empty and password length >= 6; name optional -> saved as displayName. No email verification, no password reset, no profile edit, no account deletion.
- Display name = displayName, else email local-part.
- Logout: Firebase signOut only. localStorage is NOT cleared, so coins/PRO/stats/notebook stay on the device and merge into the next account that signs in.
- On sign-in (L4667-4709), cloud doc merged into local:
  - coins = max(local, cloud); xp = max(local, cloud, coins); bestPercent = higher one.
  - solvedIds = union; wrongIds/savedIds = union capped at 200.
  - isPro = cloud `isPro` (only if boolean) OR admin; otherwise local flag kept.
  - If no cloud doc: admin gets PRO; local state is pushed up via `syncUserToCloud`.
- Coins earned (only place, `finishQuiz` L2771), any quiz mode (practice, exam, course stages, duel, notebook, Legal English):
  - +10 per question answered correctly whose id was never solved before (tracked in `solvedIds`, lifetime).
  - +20 bonus if score >= 80% AND >= 5 newly solved questions in that quiz.
  - Repeat-correct answers give 0; toast explains it.
- Coins spent: only on PRO (5 000 coins, see 07).
- XP: lifetime coins earned; never decreases (PRO purchase lowers coins, not XP). On load xp = max(xp, coins).
- Ranks by XP (L3362): 0 Talaba, 200 Stajyor, 500 Huquqshunos, 800 Yuriskonsult, 1200 Notarius, 1700 Advokat, 2300 Tergovchi, 3000 Prokuror, 4000 Sudya, 5000 Oliy sud sudyasi, 6500 Konstitutsiyaviy sud sudyasi, 8000 Huquq akademigi. Each has an emoji icon.
- Stats per finished quiz: attempts +1; best percent/grade replaced if higher.
- Grades (L2426): >=90 A+, >=80 A, >=70 B+, >=60 B, >=50 C+, >=40 C, else "Tayyor emas".
- Notebook:
  - Wrong answers auto-added (newest first), cap 200 local / 100 synced.
  - In mistakes-mode quiz, correctly answered items are removed from wrong list.
  - Saved = manual star toggle in quiz, cap 200 local / 100 synced.
- Leaderboard:
  - Firestore `leaderboard` orderBy `xp` desc, limit 10. All-time only; no weekly/monthly periods, no pagination, no "my position" beyond top 10.
  - Fallback when Firestore empty/unavailable: 4 hardcoded fake users (Nodirbek Jalilov 2450, Madina Karimova 1820, Sardorbek Tursunov 1340, Dilnoza Rahimova 960) plus local user.
  - Rank shown is recomputed from xp (stored `rank` field ignored).
- Cloud sync (`syncUserToCloud`) fires on: quiz finish, register, first sign-in without doc, notebook save/remove/clear. NOT on coin->PRO purchase.

## Data
- users (Firestore `users/{uid}`, merge writes):
  - uid, name, email, coins, attempts, bestPercent, bestGrade, xp.
  - wrongIds[<=100], savedIds[<=100], solvedIds[<=5000], updatedAt (ISO).
  - isPro: written only by admin toggle.
- leaderboard (Firestore `leaderboard/{uid}`): uid, name, coins, xp, rank (string with emoji), bestPercent, bestGrade, updatedAt. Pure denormalised copy of users.
- localStorage (STORAGE_KEYS and other keys):
  - `huquqtest_questions_v3`: question bank array (admin-editable copy).
  - `huquqtest_pro_unlocked_v1`: boolean PRO flag.
  - `huquqtest_stats_v1`: {attempts, bestPercent, bestGrade, coins, xp}.
  - `myhuquqpro_wrong_v1`: wrong question ids.
  - `myhuquqpro_saved_v1`: starred question ids.
  - `myhuquqpro_solved_v1`: ids ever answered correctly (coin dedupe).
  - `myhuquqpro_seen_ids_v1`: last 1000 shown question ids (unseen-first picking).
  - `myhuquqpro_course_progress_v1`: {topicId: {read, s2Best, s3Best}}.
  - `myhuquqpro_articles_v1`, `myhuquqpro_videos_v1`, `myhuquqpro_ticker_v1`: content caches (see 08).
  - `myhuquqpro_lang_v1`: "uz" | "ru" | "en".
- Rebuild entities: users (id, email, password_hash nullable, google_sub nullable, name, role, is_pro, coins, xp, attempts, best_percent, best_grade, created_at), user_solved_questions, user_wrong_questions, user_saved_questions, user_seen_questions, course_progress, quiz_attempts (recommended, see Open questions).

## Rebuild notes
- Coins, XP, solved set, attempts, best score must be computed server-side from submitted answers; today any user can set any coin/xp value via devtools or localStorage and it syncs to cloud and leaderboard.
- Leaderboard becomes a query over users (ORDER BY xp DESC LIMIT 10); drop the separate collection and the fake fallback rows.
- Answer checking must be server-side (correct answers and acceptedAnswers currently ship to the browser).
- Do not reproduce the max(local, cloud) merge; server is the single source of truth. Anonymous (signed-out) play: decide whether progress is kept client-side and discarded or imported on first login.
- Logout must clear client state.
- Email/password: add server-side validation (email format, password >= 6), password hashing, rate limiting; Google via OAuth server flow (ID token verified server-side).
- Admin user list renders `u.name` via innerHTML unescaped (L4623): stored XSS against the admin via registration name. Escape everywhere.
- Bugs to not port:
  - "Qayta ishlash (Test)" calls undefined `shuffleArray` (L4876), so notebook practice throws and does nothing.
  - Coin->PRO purchase is not synced; on next sign-in coins = max(local, cloud) restores the spent 5 000 coins.
  - Legal English quiz ids are positional (`le_q_0..14`): after one pass no coins ever; wrong ones pollute the wrong-list with ids that cannot be resolved.
  - Retry of an exam sets the timer to 60 s per question (45 min) instead of 90 min (L3036).

## Open questions
- Keep a real results history (list of attempts) or stay with "last result only + best"? The UI already promises history.
- Should signed-out users earn coins at all, and should that progress import on first login?
- Leaderboard: keep all-time only, or add periods? (Spec says "add nothing"; current = all-time.)
- Should email/password accounts get password reset? Not present today.
