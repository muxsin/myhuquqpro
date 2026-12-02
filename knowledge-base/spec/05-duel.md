# 05 · 1v1 duel
Two players answer the same 25 questions; today it is serverless (same-device hot-seat or a link carrying the creator's score), and the rebuild adds a real-time "live" mode.

## Screens
### Duel view (`view-duel`)
- Header badge "1 vs 1 Bilimlar Bellashuvi (Serversiz)", title, explainer.
- Incoming challenge banner (hidden unless the page was opened with `#duel=...`): "<p1> sizni musobaqaga chaqirdi! Uning natijasi: s1/N to'g'ri (t1 soniya)...", badge "25 ta savol", name input, button "Chaqiruvni qabul qilish".
- Card "To'g'ridan-to'g'ri 1v1 (Linksiz)": inputs player 1 name, player 2 name -> "Linksiz musobaqani boshlash".
- Card "Chaqiruv havolasi orqali": input own name -> "25 savolli chaqiruv yaratish".

### Quiz screen during a duel
- Shared quiz screen (03) with mode `duel`: badge "Imtihon simulyatori", no timer shown, no instant feedback, answers changeable, flag/save work.
- Titles: local p1 "1-o'yinchi: <p1> (25 savol)", local p2 "2-o'yinchi: <p2> (25 savol)", link creator "1v1 Musobaqa (<p1>)", link opponent "Bellashuv: <p1> vs <p2>".

### Duel result card (top of results screen)
- Local p1 finished: badge "Navbat <p2>ga!", p1 score "c / 25 • t soniya", "Qurilmani <p2>ga bering!" + button "<p2> testni boshlash".
- Link creator finished: badge "Chaqiruv tayyor!", own score/time, placeholder "Do'stingiz havolani ochishi kutilmoqda..." (never updates), share box with read-only URL and "Havolani nusxalash".
- Second player finished (local p2 or link opponent): winner badge, both names with score/time; second player labelled "(Siz)".
- Below it the normal results (label "Mashq natijasi", certificate generator shown at any score, topic breakdown, review).

## Rules
- Questions: `pickSmartQuestions(questionsBank, 25)` on the creator's device: all 12 topics, unseen-first, may include open-answer items, options not shuffled. National-exam banks (`c_*`) are never used.
- No time limit. Time = `max(1, round((finish - start) / 1000))` seconds, including idle time.
- Winner: more correct answers; equal score -> fewer seconds; equal both -> "Durang!".
- Same tie-break for local and link modes.

### Local (same device) mode
- P1 plays 25; results card offers P2 the same questions in the same order (`lastResult.questions`).
- P2 run gets `duelMeta {role: 'p2', p1Name, p1Score, p1Time, p2Name}` and shows the comparison.
- Both runs credit coins/XP/attempts/wrongIds to the one local profile.

### Link (async) mode: exact current behaviour
1. Creator enters name, plays 25 questions to the end (cannot share before playing).
2. On the results screen the client builds payload `{p1: name, s1: correctCount, t1: elapsedSec, qIds: [25 ids in play order]}`, JSON -> UTF-8 -> base64, URL = current URL without hash + `#duel=<payload>`.
3. Creator copies/sends the URL (Telegram suggested). Nothing is stored anywhere; creator never learns the outcome.
4. On page load `checkIncomingDuel()` reads `location.hash` with `/duel=([^&]+)/`, decodes; requires `p1` and array `qIds`, else silently ignored. Shows banner and switches to duel view. Query `?duel=` is not supported (despite a comment).
5. Opponent enters name and accepts: `qIds` are mapped to the opponent's local `questionsBank` in the same order; unknown IDs dropped; if none match, the first 7 bank questions are used. Scores are compared as raw counts even if lengths differ.
6. Opponent plays; result card shows winner. Banner stays; the challenge can be accepted again any number of times (also after reload).
- XP/coins: each finished run (creator, opponent, local p1, local p2) uses the standard formula (03): 10 per first-ever correct question + 20 bonus if >= 80% and >= 5 new correct. No win bonus, no duel stats, no leaderboard entry.
- No login, no PRO gating.
- Retry button on a duel result starts a plain quiz in mode `duel` without `duelMeta` (no comparison).

## Data
- In-memory `duelMeta`: `{role: 'local_p1' | 'p1' | 'p2', p1Name, p2Name?, p1Score?, p1Time?}`.
- Link payload: `p1` (string), `s1` (int), `t1` (int seconds), `qIds` (string[25]). About 400-700 base64 chars.
- Nothing persisted (no localStorage, no Firestore) beyond the standard per-attempt side effects.
- Rebuild entities:
  - `duel` (id, public slug/code, mode `link` | `live`, creator_user_id, status `waiting` | `in_progress` | `finished` | `expired` | `abandoned`, question_ids ordered, per-question time limit (live), created_at, expires_at, winner_participant_id).
  - `duel_participant` (duel_id, user_id or guest name, seat 1/2, joined_at, started_at, finished_at, correct_count, duration_ms, result win/lose/draw).
  - `duel_answer` (participant_id, question_index, answer, is_correct, answered_at).

## Rebuild notes
- Security problems today:
  - `s1`/`t1` are self-reported and unsigned: anyone can edit the link to show any opponent score/time, or change `qIds`.
  - Names from the link are injected with `innerHTML` in the result card: a crafted `p1` runs script in the opponent's browser when they finish (DOM XSS). Also `p2Name` in the local p2 button.
  - Answer keys are in page source; time is client clock; opponent sees the target score before playing.
- Server owns everything: question selection (same ordered IDs and option order for both), answer checking, timestamps, winner, rewards.
- Escape all names; cap name length; require login or a guest nickname.

### Mode "link" (async, keeps current flow)
- Creator chooses mode = link, server creates duel + 25 questions; creator plays first (current) and gets `/duel/<slug>`.
- Opponent opens link, sees creator name (and creator score, if kept), plays the same questions in the same order; one attempt per participant.
- Result stored; creator sees outcome on the duel page / profile (fixes "waiting forever"). Link expires (TBD).

### Mode "live" (new requirement, WebSockets)
- Creator chooses mode = live, gets a room link/code; lobby shows both players; start when both are ready (or creator starts).
- Server sends the same questions to both at the same instant, without answer keys; client sends `answer {questionIndex, choice}`; server validates, timestamps, scores.
- Opponent progress pushed in real time (answered count and/or score; decide).
- Timing: either per-question timer (synchronised rounds) or a global race on 25 questions (decide); finish when both done or time is up.
- Tie-break kept: score, then total server-measured time; else draw.
- Disconnect: reconnect window (for example 30 s) restores state; after it, forfeit/finish with current answers.
- Single VPS: in-memory room state in one Node process + Postgres persistence of duel, participants, answers; sticky sessions if scaled to several processes.
- Rewards and anti-farming (same pair repeatedly, self-duels with two accounts) decided server-side.

## Open questions
- Keep the same-device local mode in the rebuild?
- Link mode: may the creator share before playing? Should the opponent see the creator's score first (current) or only after finishing?
- Live mode: synchronised per-question rounds or free race? Per-question time limit?
- Rewards: any win bonus or duel rating, or just the standard per-question coins?
- Guests allowed in duels, or account required for both players?
- Link/room expiry time; can one link be played by several opponents (today: unlimited)?
- Include open-answer questions in duels (harder to score in real time)?
