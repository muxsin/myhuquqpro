---
name: feature
description: Runs one MyHuquqPro plan or fix through the feature loop — read or write the plan, build with routed subagents in small commits, verify, browser check, review, docs, push to main, close the plan. Use whenever the owner asks to build, change or fix anything in front/ or backend/, or to run a plan.
---

# Feature loop

Apply this to the plan number or task the owner asked for.

You orchestrate: plan, brief subagents (`invoke_subagent`), commit, push, ask the owner. Never write app code in `front/` or `backend/` from the main session — delegate it to subagents. Routing and briefs: `knowledge-base/workflow/agents.md`. Loop: `knowledge-base/workflow/feature-loop.md`.

Ask the owner whenever something is unclear, at any step. Batch questions with a recommended option and keep going on the clear parts.

## 1. Plan

- A plan number → `git mv knowledge-base/plans/idea/NNN-*.md knowledge-base/plans/inprogress/`, set `status: inprogress`, commit `docs: start plan NNN`.
- A new request → next number (`ls knowledge-base/plans/*/ | grep -oE '^[0-9]{3}' | sort -n | tail -1`, plus one), copy `_TEMPLATE.md` to `inprogress/NNN-slug.md`, fill every section, and get the owner's approval before building.
- Non-trivial design (new table, contract, scoring or economy flow) → `architect` first; its decision goes into the plan.
- Resume: continue from the first unchecked step.

## 2. Build — subagents, small commits

Route each step with `invoke_subagent` (pass `Model` per `knowledge-base/workflow/agents.md`):

- scoring, ledgers, PRO, auth, duel engine → `core-developer`; endpoints, tables, CRUD, seeds → `api-developer`
- views, widgets, forms, routes → `ui-developer`; extra tests and E2E → `test-writer`
- failing check or bug → `debugger`; typo, rename, translation key → `quick-tasks`
- searches over many files → `research` (built-in)

How:

- Brief under 15 lines: plan path + step, files to touch, acceptance criteria, what not to touch. Never paste file contents.
- Once the contract is fixed in the plan, launch independent backend and front subagents in parallel. Agents touching the same files run one after another.
- Follow-ups go to the same subagent via `send_message`.
- After each subagent: `git diff --stat`, then commit the piece as `type: short description` (lowercase, ≤ 72 chars, no scope, no trailers). One concern per commit. Tick the step in the plan.

## 3. Verify

- `bash scripts/verify.sh changed` must pass. Red → `debugger` or the subagent that wrote the code, never a fix by hand.
- UI changed → `browser-tester`: uz/ru/en, 1440/768/390, no console errors, E2E spec in `front/e2e/spec-map.txt`.

## 4. Review and docs (parallel subagents)

- `code-reviewer` → `SHIP`; `security-reviewer` → `SECURE`. Brief: base `origin/main`, plan path, one line on intent.
- `docs-keeper`: codebase map, architecture, design system, env vars, decisions, plan ticks. Commit as `docs: …`.
- Blocking finding → `send_message` the builder, commit the fix, then `send_message` the same reviewer: "re-review `<reviewed-sha>..HEAD`".

## 5. Push

- `git push` to `main` (ADR 0014). The pre-push gate runs `scripts/gate.sh changed`; never skip it, never force-push.
- Check CI: `gh run list --branch main --limit 1`. Red CI is fixed before anything else.

## 6. Close

- `git mv` the plan to `plans/done/`, set `status: done`, `updated:` date and the commit range in section 7. Commit `docs: close plan NNN`, push.
- Report to the owner in a line or two: what shipped, what was verified, open questions.
- Plan loop (owner asked to run all plans): take the next plan in `ROADMAP.md` order and repeat.
