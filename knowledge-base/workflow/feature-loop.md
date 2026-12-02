# Feature loop

```
read plan → build in small commits → verify → browser check → review → docs → push → close plan
```

| Step    | Output | Gate |
| ------- | ------ | ---- |
| Plan    | `plans/inprogress/NNN-slug.md`, every section filled | Owner approved the plan |
| Build   | Agents write code; main session commits small `type: description` commits | pre-commit hook |
| Verify  | `scripts/verify.sh changed` green | Stop hook |
| Browser | `browser-tester` report: uz/ru/en, 1440/768/390, no console errors | — |
| Review  | `code-reviewer` SHIP + `security-reviewer` SECURE | — |
| Docs    | knowledge-base and codebase map updated | Stop hook |
| Push    | `git push` to `main` | pre-push gate |
| Close   | plan moved to `done/` with commit range | — |

- Ask the owner whenever something is unclear, at any step. Batch questions, recommend an option, keep going on the clear parts.
- Subagents cannot ask the owner: they put questions in their report.
- Plan loop: when the owner asks to run all plans, take them in ROADMAP order, one at a time, each through the full loop.
