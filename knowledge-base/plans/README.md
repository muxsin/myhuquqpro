# Plans

Every unit of work is one file. The folder is its status:

```
idea/        approved, not started
inprogress/  being built now
done/        finished (agents do not read this folder)
```

- Name `NNN-short-slug.md`. Start from [_TEMPLATE.md](_TEMPLATE.md); fill every section. Acceptance criteria must be checkable.
- Move with `git mv` and update the front matter.
- The plan is the memory of the task: resume from the first unchecked step.
- Order: [ROADMAP.md](ROADMAP.md). Pending owner answers (Q1–Q28) are in [spec/11-scope.md](../spec/11-scope.md); plans use the default until answered.
- Server-only steps get their own `NNN-…-server.md` plan next to the code plan.
- Future ideas live in `spec/11-scope.md`, not here.
