# Agents and model routing

Agents live in `.claude/agents/` (plan 001). Route each step to the cheapest model that does it well; when in doubt, route up. The main session runs on Opus.

## Main session

Plans, briefs agents, commits, pushes, asks the owner. Edits only docs, plans, `.claude/`, `scripts/` and config. Never writes app code in `front/` or `backend/` (the `delegate-code.sh` hook blocks it): code written on the main thread is paid for on every later turn.

| Agent               | Model / effort | Job |
| ------------------- | -------------- | --- |
| `architect`         | opus, high     | Schemas, contracts, cross-module flows (read-only) |
| `core-developer`    | opus, high     | Scoring, XP/coins/PRO ledgers, auth, duel engine |
| `security-reviewer` | opus, high     | Pre-push security review → SECURE (read-only) |
| `debugger`          | opus, high     | Root-cause fixes |
| `api-developer`     | sonnet         | Endpoints and CRUD following patterns |
| `ui-developer`      | sonnet         | Views, widgets, forms, shadcn |
| `test-writer`       | sonnet         | Extra tests, E2E, coverage gaps |
| `code-reviewer`     | sonnet         | Blast-radius review → SHIP (read-only) |
| `browser-tester`    | sonnet         | Playwright checks, screenshots |
| `docs-keeper`       | sonnet         | Keeps knowledge-base true and within budget |
| `quick-tasks`       | haiku          | Mechanical edits |
| `Explore` (built-in)| —              | Searches over many files; returns conclusions only |

## Briefs and reports

- Brief under 15 lines: plan path and step, files to touch, acceptance criteria, what not to touch. Never paste file contents.
- Report at most 15 lines: files changed, checks run, questions. No diffs.
- Agents do not commit; the main session checks `git diff --stat` and commits.

## Token efficiency

1. Read the index, then one doc. Use `codebase-map/` instead of exploring.
2. The plan file is the memory; nobody re-derives the analysis.
3. Run independent agents, reviews and checks in parallel.
4. Follow-ups go to the same agent with `SendMessage` (its context is kept). Re-reviews look at the new diff only.
5. Don't re-read a file after a successful edit.
6. Small commits keep a red check local.
7. Effort before model: lower Opus effort for medium tasks rather than a weaker model.
