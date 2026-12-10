---
name: guard-hook-quirks
description: The project's guard-bash hook blocks Bash commands by text match (destructive SQL words, recursive grep without --exclude='.env*'); use Edit/Write for doc edits
metadata:
  type: reference
---

`.claude/hooks/guard-bash.sh` rejects a Bash command when its text contains destructive SQL (e.g. a drop-table phrase), even inside a heredoc that only edits markdown, and rejects recursive grep without `--exclude='.env*'`.

**How to apply:** edit docs that mention SQL with the Edit tool, not python/sed in Bash; always add `--exclude='.env*'` to `grep -r`.
