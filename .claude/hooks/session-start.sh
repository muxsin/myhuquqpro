#!/usr/bin/env bash
# SessionStart: gives Claude the current state without it having to look around.
set -uo pipefail
root="${CLAUDE_PROJECT_DIR:-$(pwd)}"
cd "$root" || exit 0

if ! command -v jq >/dev/null; then
  echo "Warning: jq is not installed, so the project hooks are off. Install it: brew install jq"
  exit 0
fi

ctx="Branch: $(git branch --show-current 2>/dev/null)"$'\n'
ctx+="Uncommitted changes:"$'\n'"$(git status --short 2>/dev/null | head -20)"$'\n'
ctx+="Recent commits:"$'\n'"$(git log --oneline -8 2>/dev/null)"$'\n'
inprogress="$(ls knowledge-base/plans/inprogress/*.md 2>/dev/null)"
[ -n "$inprogress" ] && ctx+="Plans in progress (resume from these):"$'\n'"$inprogress"$'\n'
[ -f node_modules/.bin/husky ] || ctx+="Root tooling is not installed (no git hooks): run npm ci at the repo root."$'\n'

jq -n --arg c "$ctx" '{hookSpecificOutput: {hookEventName: "SessionStart", additionalContext: $c}}'
