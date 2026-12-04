#!/usr/bin/env bash
# PostToolUse (file edit tools): formats edited code and config files with Prettier.
set -uo pipefail
if ! command -v jq >/dev/null; then
  echo '{}'
  exit 0
fi

input="$(cat)"
file="$(jq -r '.toolCall.args.Path // .toolCall.args.TargetFile // empty' <<<"$input")"
if [ -z "$file" ] || [ ! -f "$file" ]; then
  echo '{}'
  exit 0
fi

root="$(jq -r '.workspacePaths[0] // .cwd // empty' <<<"$input")"
[ -n "$root" ] || root="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
root="${root%/}"
rel="${file#"$root"/}"

case "$rel" in
  /* | legacy/*)
    echo '{}'
    exit 0
    ;;
  *.ts | *.tsx | *.js | *.jsx | *.mjs | *.cjs | *.json | *.css | *.yml | *.yaml)
    (cd "$root" && npx --no -- prettier --write --log-level=warn "$file" >/dev/null 2>&1) || true
    ;;
esac

echo '{}'
exit 0
