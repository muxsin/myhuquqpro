---
name: review
description: Full review of unpushed work — quality (code-reviewer) and security (security-reviewer) in parallel, plus dependency audit. Use before pushing app code or when the owner asks to review or scan the code.
---

# Review

1. `git fetch origin && git diff origin/main..HEAD --stat` — know the scope.
2. In one message, two agents (brief: base `origin/main`, plan path, one line on intent):
   - `code-reviewer` → `SHIP | SHIP WITH FIXES | DO NOT SHIP`
   - `security-reviewer` → `SECURE | NOT SECURE`
3. `npm audit --omit=dev --audit-level=high` in each changed project.
4. Merge both reports into one list, most severe first, deduplicated: `path:line`, problem, fix.
5. Blocking findings go to the agent that wrote the code (`SendMessage`); commit each fix separately, then `SendMessage` the reviewer: "re-review `<reviewed-sha>..HEAD`".

Ready to push only with `SHIP` + `SECURE` + no high or critical advisories.
