---
name: update-docs
description: Updates knowledge-base/ after work is done so it matches the code — codebase map, architecture, design system, env vars, decisions, plan status — within the docs token budget. Use at the end of every task; the Stop hook requires it when code changed.
---

# Update the knowledge base

Rules: `knowledge-base/standards/docs.md`. Keep it true, short and current.

1. See what changed: `git diff origin/main..HEAD --stat` plus uncommitted work.
2. Update the matching doc:

| Change | Doc |
| ------ | --- |
| New, moved or removed file, slice, module, route | `codebase-map/` |
| Layer rule, data flow, security mechanism | `architecture/*.md` |
| Table or column | `architecture/database.md` |
| Endpoint contract | `architecture/api.md` |
| Token, variant, shared component, UI pattern | `design-system/*.md` |
| Env var | the project's `.env.example` (+ `architecture/` if it changes behaviour) |
| Durable decision | new `decisions/NNNN-title.md` + `decisions/README.md` |
| Convention for code, tests, git, docs | `standards/*.md` |
| Plan progress | tick steps in `plans/inprogress/NNN-*.md` |

3. Edit minimally; say a fact once and link to it. Over 150 lines → compact; over 200 → split and add to `knowledge-base/README.md`.
4. Only facts from the diff or code. Never edit `spec/`; report spec conflicts to the owner.
5. Commit `docs: <what was updated>`.

For larger updates use the `docs-keeper` subagent.
