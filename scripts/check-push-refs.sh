#!/usr/bin/env bash
# Pre-push ref rules, from the refs git passes on stdin:
#   <local ref> <local sha> <remote ref> <remote sha>
# Pushing to main is allowed for now (ADR 0014). Deleting main or rewriting its history is not.
set -euo pipefail

ZERO='0000000000000000000000000000000000000000'

while read -r _local_ref local_sha remote_ref remote_sha; do
  [ "${remote_ref:-}" = refs/heads/main ] || continue
  if [ "$local_sha" = "$ZERO" ]; then
    echo "pre-push: never delete main." >&2
    exit 1
  fi
  if [ "$local_sha" != "$(git rev-parse HEAD)" ]; then
    echo "pre-push: check out the commit you push to main; the gate checks only the working tree." >&2
    exit 1
  fi
  [ "$remote_sha" = "$ZERO" ] && continue
  if ! git cat-file -e "$remote_sha^{commit}" 2>/dev/null; then
    echo "pre-push: origin/main has commits you do not have. Run git pull --rebase first." >&2
    exit 1
  fi
  if ! git merge-base --is-ancestor "$remote_sha" "$local_sha" 2>/dev/null; then
    echo "pre-push: this push rewrites main's history (force push). Never force-push main." >&2
    exit 1
  fi
done
exit 0
