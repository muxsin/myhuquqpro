#!/usr/bin/env bash
# PreToolUse (Edit|Write|MultiEdit|NotebookEdit|Bash): the main session orchestrates, agents write
# app code. Blocks the main thread from changing code in front/ and backend/ through Edit/Write or a
# shell write. Subagents carry agent_id in the hook input and pass untouched.
# Docs, plans, .claude/, scripts/ and config files stay editable by the main session.
set -euo pipefail
if ! command -v jq >/dev/null; then
  echo "delegate-code.sh is off: jq is not installed." >&2
  exit 1
fi

input="$(cat)"
[ -n "$(jq -r '.agent_id // empty' <<<"$input")" ] && exit 0

code='(front/(src|app|e2e)|backend/(src|tests|seed))/'
root="${CLAUDE_PROJECT_DIR:-$(pwd)}"

block() {
  cat >&2 <<'MSG'
Blocked: the main session does not write app code (front/, backend/). Delegate it:
backend endpoint -> api-developer (scoring, ledgers, auth, duel engine -> core-developer) ·
front -> ui-developer · tests -> test-writer · failing check or bug -> debugger ·
mechanical edit -> quick-tasks. Brief: plan file + step, files, acceptance criteria.
Follow-ups go to the same agent with SendMessage. See knowledge-base/workflow/agents.md.
MSG
  exit 2
}

tool="$(jq -r '.tool_name // empty' <<<"$input")"
if [ "$tool" = "Bash" ]; then
  lib="$(dirname "$0")/lib-shell-writes.sh"
  if [ ! -r "$lib" ]; then
    echo "Blocked: hook library lib-shell-writes.sh is missing." >&2
    exit 2
  fi
  # shellcheck source=lib-shell-writes.sh
  . "$lib"
  cmd="$(jq -r '.tool_input.command // empty' <<<"$input")"
  shell_writes_to "$cmd" "$code" && block
  if grep -Eq "(^|[;&|[:space:]])cd[[:space:]]+[^;&|]*(front|backend)" <<<"$cmd"; then
    shell_writes_to "$cmd" "(^|[[:space:]'\"=])(\\./)?(src|app|e2e|tests|seed)/" && block
  fi
  exit 0
fi

file="$(jq -r '.tool_input.file_path // .tool_input.notebook_path // empty' <<<"$input")"
[ -n "$file" ] || exit 0
rel="${file#"$root"/}"
[[ "$rel" != /* && "$rel" =~ (^|/)$code ]] && block
exit 0
