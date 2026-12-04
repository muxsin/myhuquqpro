#!/usr/bin/env bash
# PreToolUse (file tools): protected paths.
#   - legacy/                     frozen reference; never read or edited by agents
#   - .env files                  real secrets; never read or edited (only .env.example allowed)
#   - knowledge-base/plans/done/  archived plans; never read (list with ls or git log)
#   - backend/seed/content/       bulk seed data; scripts read it, agents do not
#   - gate stamps                 .git/verify-pass, .git/verify-last
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
if ! command -v jq >/dev/null; then
  echo '{"decision":"allow"}'
  exit 0
fi

input="$(cat)"
tool="$(jq -r '.toolCall.name // empty' <<<"$input")"
file="$(jq -r '.toolCall.args.Path // .toolCall.args.AbsolutePath // .toolCall.args.TargetFile // empty' <<<"$input")"
if [ -z "$file" ]; then
  echo '{"decision":"allow"}'
  exit 0
fi

root="$(jq -r '.workspacePaths[0] // .cwd // empty' <<<"$input")"
[ -n "$root" ] || root="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
root="${root%/}"
rel="${file#"$root"/}"
rel="${rel#./}"

deny() {
  jq -n --arg r "Blocked: $1" '{decision: "deny", reason: $r}'
  exit 0
}

case "$(basename "$rel")" in
  .env.example) ;;
  .env | .env.*) deny "real .env files hold secrets and are off limits. Use .env.example." ;;
esac

case "$rel" in
  legacy/*) deny "legacy/ is frozen reference. Scripts read it; agents do not open or edit it." ;;
esac

case "$tool" in
  read_file | view_file | view_file_outline | view_code_item)
    case "$rel" in
      knowledge-base/plans/done/*) deny "knowledge-base/plans/done/ is archived. List with ls or git log instead of reading." ;;
      backend/seed/content/*) deny "backend/seed/content/ is bulk seed data. Scripts read it; agents do not." ;;
    esac
    echo '{"decision":"allow"}'
    exit 0
    ;;
esac

case "$rel" in
  */verify-pass/* | */verify-last/*) deny "gate stamps are written only by scripts/verify.sh and scripts/gate.sh." ;;
esac

echo '{"decision":"allow"}'
exit 0
