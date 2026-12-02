---
id: 013
title: Build link-mode duels with server-owned results
status: idea
depends: [007]
created: 2026-12-02
updated: 2026-12-02
---

# 013 · Duel: link mode

## 1. Goal

A signed-in user creates a link duel, plays 25 server-picked questions, and shares `/duel/[slug]`. One signed-in opponent plays the same questions, and both see the stored result on the duel page and in their profile.

## 2. Spec and decisions

- spec/05-duel (Mode "link", Rules, Rebuild notes), ADR 0010 (link mode, 7-day expiry), ADR 0008, api.md Duel, database.md `duels`, `duel_participants`, `attempts`.
- Q11: no same-device mode. Both players must be signed in.
- Q13: the opponent sees the creator's score and time before playing, as today.
- Winner: more correct answers, then lower server-measured `duration_ms`, else draw.
- Rewards: each attempt pays the standard per-question reward from 007. No win bonus, no duel rating.
- Not ported: base64 hash payload, self-reported score, `innerHTML` names, unlimited replays.

## 3. Approach

A duel holds 25 ordered question ids plus option orders fixed at creation. Each participant plays through an ordinary attempt of kind `duel`. The duels module registers a `duel` `KindPolicy` with 007's engine, injected by `createApp`, so there is no circular import. The policy's `select` returns the duel's preset ids and option orders, its mode is `exam` with no duration (answers can change, no feedback until finish), and its `onFinish` settles seats and the winner in the finish transaction. Time is `finished_at − started_at` on the server. Expiry is applied lazily on read and on join, with no cron job.
Rejected: a client call to "settle" the duel after finishing (a client could skip it). A separate `duel_answers` table (`attempt_items` already holds answers).

## 4. Steps

- [ ] `feat: duel constants`: question count 25, link TTL 7 days, live values reserved for 014, and name display max 60, all in `core/config/duels.ts`.
- [ ] `feat: duel kind policy`: `duels.kind-policy.ts` defines the `duel` `KindPolicy` (gate: seated user only, select: preset ids and option orders, mode `exam`, no duration, onFinish: settle). Attempts are created by the duels service, never by POST `/attempts { kind: 'duel' }` (422).
- [ ] `feat: duel question picker`: `duels.picker.ts` picks 25 from bank `practice`, `type mcq`, active, across all 12 topics, with questions unseen by the creator first, in one query. Option orders are random permutations of 0–3.
- [ ] `feat: create link duel`: POST `/api/duels { mode: 'link' }` requires auth and is rate-limited to 10 per hour per user. In one transaction it inserts the duel (`status waiting`, `expires_at = now + 7 d`), seat 1, and the creator's attempt. It returns `{ slug, attemptId }`. The slug is 10 random chars from `crypto`.
- [ ] `feat: get duel`: GET `/api/duels/:slug` requires auth. It returns mode, status, `expiresAt`, and seats (name, finished, `correctCount`, `durationMs`, result). The creator's score shows only after the creator finishes. The response includes `me { seat, attemptId }`. Question ids and keys are never included.
- [ ] `feat: join link duel`: POST `/api/duels/:slug/join` requires auth. Errors: 403 for the creator, 409 if seat 1 has not finished, 409 if seat 2 is taken by someone else, 410 if expired. On success it inserts seat 2 (the `(duel_id, seat)` pk prevents races) and an attempt with the same ids and option orders. Status becomes `in_progress`. A repeat join by the same user returns the existing attempt.
- [ ] `feat: settle on finish`: `onFinish` sets the seat's `correct_count`, `duration_ms` and `attempt_id`. When seat 2 finishes it sets the results, `winner_id`, `status finished` and `finished_at`. The rules live in `duels.outcome.ts`, a pure function with table tests.
- [ ] `feat: my duels`: GET `/api/me/duels?page` lists duels where I am seated, with opponent name, scores, result and status.
- [ ] `feat: duel entity and create flow`: `entities/duel` holds the Zod schemas, api and `DuelStatusBadge`. `features/create-duel` (`DuelInvite`) shows mode choice with link only until 014. `views/duel` at `/duel` shows the create card, `widgets/my-duels` and the legacy note.
- [ ] `feat: duel room page`: `views/duel-room` at `/duel/[slug]` (client, noindex) covers these states: sign-in prompt with return URL, creator still playing, waiting with `features/share-duel` (read-only URL, "Havolani nusxalash", Telegram share via `t.me/share/url`), invite showing the creator's name, `c / 25` and `mm:ss` plus "Qabul qilish", in progress, finished (`widgets/duel-result`), expired, and seat taken.
- [ ] `feat: duel in quiz and result screens`: the quiz title is "1v1: <p1> vs <p2>". GET `/attempts/:id` adds `duel { slug }`. `/natija/[attemptId]` shows the duel card on top: the creator gets the share box, the opponent gets the comparison with "(Siz)".
- [ ] `feat: profile duels`: `widgets/my-duels` sits in the profile view with the latest 10 and paging.
- [ ] `feat: legacy duel note`: `/duel?legacy=1` shows "Eski havolalar muddati tugagan" with a create button. Plan 017's hash script sends `/#duel=…` there without decoding it.
- [ ] `test: link duel e2e`: two Playwright contexts cover create → play → share → join → play → both see the result, plus the expired and seat-taken paths.

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |
| `backend/src/modules/duels/duels.{routes,controller,service,repository,schema,picker,outcome,kind-policy}.ts` | backend | new |
| `backend/src/modules/duels/*.test.ts` | backend tests | new |
| `backend/src/app.ts` | backend | register the `duel` policy |
| `backend/src/core/config/duels.ts`, `backend/load/link-duel.js` | backend | new |
| `front/app/[locale]/duel/page.tsx`, `duel/[slug]/page.tsx` | front routes | new |
| `front/src/views/{duel,duel-room}`, `widgets/{duel-result,my-duels}` | front | new |
| `front/src/features/{create-duel,join-duel,share-duel}`, `entities/duel` | front | new |
| `front/src/views/{result,profile}` | front | duel card, my duels |

## 6. Acceptance criteria

- [ ] `bash scripts/verify.sh changed` passes
- [ ] Backend tests: success, 401/403/404/409/410/422, and abuse (join own duel, third user joins, two concurrent joins → exactly 1 seat 2, replayed finish, another user's attempt id, unknown fields, name with `<script>` rendered as text)
- [ ] Front: states (loading, error, signed out, expired, taken), uz/ru/en, 1440/768/390, no console errors
- [ ] `code-reviewer` SHIP · `security-reviewer` SECURE
- [ ] knowledge-base and codebase map updated
- [ ] Both seats get the same 25 question ids in the same order with the same option orders, and no `cert_*` or `legal_en` questions.
- [ ] Outcome tables: 20 vs 18 → seat 1 wins; 20/300 000 ms vs 20/280 000 ms → seat 2 wins; equal score and ms → draw.
- [ ] Joining at `expires_at + 1 s` returns 410. At `expires_at − 1 s` it succeeds.
- [ ] Rewards for each attempt equal the 007 practice formula, and a second finish call awards 0.
- [ ] The creator sees the final result on `/duel/[slug]` and in the profile without action from the opponent.
- [ ] `/duel/*` is noindex and disallowed in robots.

## 7. Risks and notes

- docs change needed: api.md must add GET `/me/duels` and the `duel` field on GET `/attempts/:id`.
- docs change needed: database.md `duels.winner_id` should say it is a user id (spec/05 says participant).
- ADR 0010:6 says both scores show "when the second finishes", but Q13 shows the creator's score first. Update the ADR line if Q13 holds.
- Self-duels with two accounts only earn first-time-correct rewards per account, so no farming is possible.
- Open-answer questions are excluded (MCQ only), unlike legacy. Owner to confirm.
- If the creator never finishes, the duel expires after 7 days. The creator's own attempt still counts as normal.
