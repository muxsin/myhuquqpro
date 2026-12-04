# Agents and model routing

Agents live in `.claude/agents/` (Claude Code) and `.agents/plugins/myhuquqpro/agents/` (Antigravity). Route each step to the cheapest model that does it well; when in doubt, route up.

## Main session

Plans, briefs agents, commits, pushes, asks the owner. Edits only docs, plans, `.agents/`, `.claude/`, `scripts/` and config. Never writes app code in `front/` or `backend/` (enforced by `delegate-code.sh` in Claude Code and by rule in `GEMINI.md`): code written on the main thread is paid for on every later turn.

| Agent | Claude model | Antigravity `Model` | Job |
| --- | --- | --- | --- |
| `architect` | opus, high | `pro` | Schemas, contracts, cross-module flows (read-only) |
| `core-developer` | opus, high | `pro` | Scoring, XP/coins/PRO ledgers, auth, duel engine |
| `security-reviewer` | opus, high | `pro` | Pre-push security review → SECURE (read-only) |
| `debugger` | opus, high | `pro` | Root-cause fixes |
| `api-developer` | sonnet | `inherit` | Endpoints and CRUD following patterns |
| `ui-developer` | sonnet | `inherit` | Views, widgets, forms, shadcn |
| `test-writer` | sonnet | `inherit` | Extra tests, E2E, coverage gaps |
| `code-reviewer` | sonnet | `inherit` | Blast-radius review → SHIP (read-only) |
| `browser-tester` | sonnet | `inherit` | Playwright checks, screenshots |
| `docs-keeper` | sonnet | `inherit` | Keeps knowledge-base true and within budget |
| `quick-tasks` | haiku | `flash` | Mechanical edits |
| `Explore` / `research` | — | `flash` | Searches over many files; returns conclusions only |

## Briefs and reports

- Brief under 15 lines: plan path and step, files to touch, acceptance criteria, what not to touch. Never paste file contents.
- Report at most 15 lines: files changed, checks run, questions. No diffs.
- Agents do not commit; the main session checks `git diff --stat` and commits.

## Token efficiency

1. Read the index, then one doc. Use `codebase-map/` instead of exploring.
2. The plan file is the memory; nobody re-derives the analysis.
3. Run independent agents, reviews and checks in parallel.
4. Follow-ups go to the same agent with `SendMessage` / `send_message` (its context is kept). Re-reviews look at the new diff only.
5. Don't re-read a file after a successful edit.
6. Small commits keep a red check local.
7. Effort before model: lower Opus effort for medium tasks rather than a weaker model.
