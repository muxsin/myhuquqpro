---
id: 022
title: Split oversized live duel files
status: idea
depends: [014]
created: 2026-12-09
updated: 2026-12-09
---

# 022 · Live duel file split

## 1. Goal

Split the oversized live duel files into focused modules with no behaviour change.

## 2. Spec and decisions

- standards/code.md file size rules; plan 014 (done) and architecture/realtime.md.

## 3. Approach

Move code only, no logic edits. Tests stay green unchanged, except import paths.

| File | Lines | Split by |
| ---- | ----- | -------- |
| `backend/src/modules/duels/live/live.gateway.ts` | ~950 | handlers (join, ready, answer, leave), effect runner, timers and retry, disconnect and reconnect |
| `backend/src/modules/duels/duels.service.ts` | ~650 | create, join, read, live rules |
| `backend/src/core/realtime/socket-auth.ts` | ~310 | handshake checks, token expiry, connection caps |
| `front/src/widgets/duel-live/model/use-live-duel.ts` | ~615 | socket lifecycle, event reducer, reconnect and auth refresh |

## 4. Steps

- [ ] `refactor: split live gateway`
- [ ] `refactor: split duels service`
- [ ] `refactor: split socket auth`
- [ ] `refactor: split use-live-duel`
- [ ] `docs: update codebase map`

## 5. Files

Listed in section 3, plus `knowledge-base/codebase-map/{backend,front}.md`.

## 6. Acceptance criteria

- [ ] `bash scripts/verify.sh changed` passes with no test edits beyond imports
- [ ] No file in the list above is over the size limit
- [ ] `code-reviewer` SHIP

## 7. Risks and notes

- Log the pg pool `waitingCount` (for example on an interval or at load-test end) to see pool pressure under live load.
- Decide later whether to add a per-round correct-answer reveal (plan 014 left it out; review is on the result page).
