---
name: progress
description: Shows and updates where MyHuquqPro work stands — plans in idea, inprogress and done, and what is next. Use when the owner asks for status, what is done, what is next, or to add an idea.
---

# Progress

Plans are the work queue: `knowledge-base/plans/{idea,inprogress,done}/NNN-slug.md`. The folder is the status. Agents do not read `done/`; list it with `ls` and `git log`.

- **Status:** `inprogress/` with its unchecked steps, plus the last 5 `docs: close plan` commits. A few lines.
- **Next:** the first plan in `plans/ROADMAP.md` order whose dependencies are done; one line on why.
- **Add idea:** product ideas go to `spec/11-scope.md`. Approved work: copy `_TEMPLATE.md` to `idea/NNN-slug.md`, add a row to `ROADMAP.md`, commit `docs: add plan NNN`.
- **Resume:** open the in-progress plan and continue from the first unchecked step (`feature` skill).
