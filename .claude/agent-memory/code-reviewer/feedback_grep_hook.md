---
name: grep-hook-env-exclude
description: guard-bash hook blocks recursive grep over project dirs unless --exclude='.env*' is passed
metadata:
  type: feedback
---

Recursive grep/ugrep over project folders must include `--exclude='.env*'` or the guard-bash hook blocks it.

**Why:** the hook prevents reading real env files.
**How to apply:** add the flag to every `grep -r` in reviews; reading `backend/src` or `knowledge-base` with the flag works.
