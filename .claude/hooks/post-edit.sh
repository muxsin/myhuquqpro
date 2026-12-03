#!/usr/bin/env bash
# PostToolUse (Edit|Write|MultiEdit): formats the file, lints it, and warns about file size.
# Feedback goes back to Claude as additionalContext; it never blocks the edit itself.
set -uo pipefail
command -v jq >/dev/null || exit 0

file="$(jq -r '.tool_input.file_path // empty')"
[ -n "$file" ] && [ -f "$file" ] || exit 0
root="${CLAUDE_PROJECT_DIR:-$(pwd)}"
rel="${file#"$root"/}"
notes=()

case "$rel" in
  /* | legacy/*) exit 0 ;;
  *.ts | *.tsx | *.js | *.jsx | *.mjs | *.cjs | *.json | *.css | *.yml | *.yaml)
    (cd "$root" && npx --no -- prettier --write --log-level=warn "$file" >/dev/null 2>&1) || true
    ;;
esac

project="${rel%%/*}"
case "$rel" in
  front/src/*.ts | front/src/*.tsx | front/app/*.ts | front/app/*.tsx | front/e2e/*.ts | backend/src/*.ts | backend/tests/*.ts)
    if [ -f "$root/$project/package.json" ]; then
      if out="$(cd "$root/$project" && npx --no -- eslint --max-warnings 0 --no-warn-ignored "${rel#"$project"/}" 2>&1)"; then :; else
        notes+=("ESLint problems in $rel (fix before finishing):"$'\n'"$(echo "$out" | head -30)")
      fi
    fi
    lines="$(wc -l <"$file" | tr -d ' ')"
    if [ "$lines" -gt 300 ]; then
      notes+=("$rel has $lines lines (>300). Split it by responsibility before finishing.")
    elif [ "$lines" -gt 200 ]; then
      notes+=("$rel has $lines lines (>200 soft cap). Consider splitting it.")
    fi
    ;;
  knowledge-base/*.md)
    lines="$(wc -l <"$file" | tr -d ' ')"
    [ "$lines" -gt 200 ] && notes+=("$rel has $lines lines (>200 hard cap, standards/docs.md). Split it by subtopic.")
    ;;
esac

[ "${#notes[@]}" -eq 0 ] && exit 0
msg="$(printf '%s\n\n' "${notes[@]}")"
jq -n --arg m "$msg" '{hookSpecificOutput: {hookEventName: "PostToolUse", additionalContext: $m}}'
