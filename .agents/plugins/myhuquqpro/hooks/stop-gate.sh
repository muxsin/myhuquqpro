#!/usr/bin/env bash
# Stop: agent cannot finish while the work is broken or undocumented.
#   1. scripts/verify.sh changed (a state that already passed ends in about a second)
#   2. every env var in a project's config/env.ts is listed in that project's .env.example
#   3. code changed since origin/main -> knowledge-base/ changed too
# After 3 blocks in a row the gate lets the agent stop and report, so it can never loop forever.
set -uo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
if ! command -v jq >/dev/null; then
  echo '{"decision":"stop"}'
  exit 0
fi

input="$(cat)"
term_reason="$(jq -r '.terminationReason // empty' <<<"$input")"
if [ -n "$term_reason" ] && [ "$term_reason" != "NO_TOOL_CALL" ]; then
  echo '{"decision":"stop"}'
  exit 0
fi

session="$(jq -r '.conversationId // "default"' <<<"$input")"
root="$(jq -r '.workspacePaths[0] // .cwd // empty' <<<"$input")"
[ -n "$root" ] || root="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$root" 2>/dev/null || { echo '{"decision":"stop"}'; exit 0; }
counter="${TMPDIR:-/tmp}/myhuquqpro-agy-stop-gate-$session"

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
  echo '{"decision":"stop"}'
  exit 0
fi

count=$(($(cat "$counter" 2>/dev/null || echo 0) + 1))
echo "$count" >"$counter"
if [ "$count" -gt 3 ]; then
  rm -f "$counter"
  echo '{"decision":"stop"}'
  exit 0
fi

reason="$(printf '%s\n\n' "${problems[@]}")"
jq -n --arg r "$reason" '{decision: "continue", reason: $r}'
