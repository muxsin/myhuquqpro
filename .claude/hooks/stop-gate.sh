#!/usr/bin/env bash
# Stop: Claude cannot finish while the work is broken or undocumented.
#   1. scripts/verify.sh changed (a state that already passed ends in about a second)
#   2. every env var in a project's config/env.ts is listed in that project's .env.example
#   3. code changed since origin/main -> knowledge-base/ changed too
# After 3 blocks in a row the gate lets Claude stop and report, so it can never loop forever.
set -uo pipefail
command -v jq >/dev/null || exit 0

input="$(cat)"
session="$(echo "$input" | jq -r '.session_id // "default"')"
root="${CLAUDE_PROJECT_DIR:-$(pwd)}"
cd "$root" || exit 0
counter="${TMPDIR:-/tmp}/myhuquqpro-stop-gate-$session"

problems=()

base="$(git merge-base HEAD origin/main 2>/dev/null || git rev-list --max-parents=0 HEAD | tail -1)"
changed="$({
  git -c core.quotePath=false diff --name-only "$base"
  git -c core.quotePath=false ls-files --others --exclude-standard
} | sort -u)"

if echo "$changed" | grep -qE '^(front|backend)/'; then
  if ! out="$(VERIFY_LOCK_WAIT_MAX=540 bash scripts/verify.sh changed 2>&1)"; then
    problems+=("Quality gate failed (scripts/verify.sh changed):"$'\n'"$(echo "$out" | tail -40)")
  fi
fi

for env_ts in backend/src/core/config/env.ts front/src/shared/config/env.ts; do
  project="${env_ts%%/*}"
  [ -f "$env_ts" ] || continue
  if [ ! -f "$project/.env.example" ]; then
    problems+=("$project/.env.example is missing; list every variable from $env_ts in it.")
    continue
  fi
  missing="$(grep -oE '^  [A-Z][A-Z0-9_]+:' "$env_ts" | tr -d ' :' | while read -r key; do
    grep -qE "^${key}=" "$project/.env.example" || echo "$key"
  done)"
  [ -n "$missing" ] && problems+=("$project/.env.example is missing: $(echo "$missing" | tr '\n' ' ')")
done

if echo "$changed" | grep -qE '^(front/(src|app|e2e)|backend/(src|tests|seed))/' && ! echo "$changed" | grep -q '^knowledge-base/'; then
  problems+=("Code changed but knowledge-base/ did not. Update the codebase map and any docs this work affects (update-docs skill).")
fi

if [ "${#problems[@]}" -eq 0 ]; then
  rm -f "$counter"
  exit 0
fi

count=$(($(cat "$counter" 2>/dev/null || echo 0) + 1))
echo "$count" >"$counter"
if [ "$count" -gt 3 ]; then
  rm -f "$counter"
  echo "Stop gate still failing after 3 attempts; stopping so the owner can decide." >&2
  exit 0
fi

reason="$(printf '%s\n\n' "${problems[@]}")"
jq -n --arg r "$reason" '{decision: "block", reason: $r}'
