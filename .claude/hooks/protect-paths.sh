#!/usr/bin/env bash
# PreToolUse (Read|Edit|Write|MultiEdit|NotebookEdit): protected paths.
#   - legacy/       frozen reference; never edited, read only through scripts
#   - .env files    real secrets; never read, only .env.example may be edited
#   - gate stamps   .git/verify-pass, .git/verify-last (a forged one would skip the gate)
set -euo pipefail
command -v jq >/dev/null || exit 0

input="$(cat)"
tool="$(jq -r '.tool_name // empty' <<<"$input")"
file="$(jq -r '.tool_input.file_path // .tool_input.notebook_path // empty' <<<"$input")"
[ -n "$file" ] || exit 0
root="${CLAUDE_PROJECT_DIR:-$(pwd)}"
rel="${file#"$root"/}"

block() {
  echo "Blocked: $1" >&2
  exit 2
}

case "$(basename "$rel")" in
  .env.example) ;;
  .env | .env.*) block "real .env files hold secrets and are off limits. Use .env.example." ;;
esac

case "$rel" in
  legacy/*) block "legacy/ is frozen reference. Scripts read it; agents do not open or edit it." ;;
esac

[ "$tool" = Read ] && exit 0

case "$rel" in
  */verify-pass/* | */verify-last/*) block "gate stamps are written only by scripts/verify.sh and scripts/gate.sh." ;;
esac

exit 0
