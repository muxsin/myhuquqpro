# 0008 · Server-side scoring

**Context.** The legacy site scores in the browser. Anyone can fake results, XP, coins and leaderboard places.

**Decision.**
- The client never receives correct answers before it submits an answer.
- Every scored action (practice answer, exam, course stage, duel) is an attempt row; the server checks answers, computes score, XP and coins in one transaction.
- Exam timers are enforced by the server (`started_at` + limit); late answers are rejected.
- Rate limits on answer endpoints stop scripted farming.

**Consequences.** One API call per answer in practice mode (feedback and explanation come back with it). Leaderboards read only server-computed scores.
