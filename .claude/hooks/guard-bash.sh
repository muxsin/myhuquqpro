#!/usr/bin/env bash
# PreToolUse (Bash): blocks destructive or rule-breaking shell commands.
set -euo pipefail
command -v jq >/dev/null || exit 0

input="$(cat)"
cmd="$(jq -r '.tool_input.command // empty' <<<"$input")"
[ -n "$cmd" ] || exit 0

block() {
  echo "Blocked: $1" >&2
  exit 2
}

echo "$cmd" | grep -Eq 'rm[[:space:]]+(-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r)[a-zA-Z]*[[:space:]]+(/|~|\$HOME|\.|\*)([[:space:]]|$)' &&
  block "recursive force delete of a root, home or whole directory."
echo "$cmd" | grep -Eq 'git[[:space:]]+push.*(--force([^-]|$)|[[:space:]]-f([[:space:]]|$)|[[:space:]]\+[A-Za-z0-9_/]+)' &&
  block "force push. Never force-push main; ask the owner."
echo "$cmd" | grep -Eq 'git[[:space:]]+push[^;&|]*--delete' && block "deleting a remote branch. Ask the owner."
echo "$cmd" | grep -Eq 'git[[:space:]]+reset[[:space:]]+--hard' && block "git reset --hard discards work. Ask the owner."
echo "$cmd" | grep -Eq 'git[[:space:]]+clean[[:space:]]+-[a-zA-Z]*f' && block "git clean -f deletes untracked files. Ask the owner."

echo "$cmd" | grep -Eq '(^|[;&|[:space:]])git[[:space:]][^#]*--no-verify' && block "git hooks (Husky) must not be bypassed."
echo "$cmd" | grep -Eq '(^|[;&|[:space:]])HUSKY=0[[:space:]]+[a-z]' && block "git hooks (Husky) must not be bypassed."
echo "$cmd" | grep -Eqi 'hookspath' && block "git hooks (Husky) must not be bypassed."
echo "$cmd" | grep -Eq 'GIT_CONFIG_(COUNT|KEY_|PARAMETERS)' && block "git hooks (Husky) must not be bypassed."
if echo "$cmd" | grep -Eq '(^|[;&|[:space:]])git[[:space:]]+(-C[[:space:]]+[^[:space:]]+[[:space:]]+)?(commit|push)([[:space:]]|$)'; then
  dir="$(jq -r '.cwd // empty' <<<"$input")"
  target="$({ grep -oE '(^|[;&|[:space:]])(cd|git[[:space:]]+-C)[[:space:]]+[^;&|[:space:]]+' <<<"$cmd" || true; } | tail -1 |
    sed -E 's/^.*(cd|-C)[[:space:]]+//; s/^["'"'"']//; s/["'"'"']$//')"
  case "$target" in /*) dir="$target" ;; ?*) dir="${dir:-.}/$target" ;; esac
  top="$(git -C "${dir:-.}" rev-parse --show-toplevel 2>/dev/null || true)"
  if [ -n "$top" ] && [ -f "$top/.husky/pre-push" ] && [ ! -f "$top/.husky/_/h" ]; then
    block "git hooks are not installed in $top (no .husky/_), so the gate would not run. Run npm ci at that root first."
  fi
fi
echo "$cmd" | grep -Eq 'verify-(pass|last)' && block "gate stamps are written only by scripts/verify.sh and scripts/gate.sh."

echo "$cmd" | grep -Eqi 'git[[:space:]]+commit.*(co-authored-by|generated with|signed-off-by|--signoff)' &&
  block "commit messages carry no attribution trailers (Co-Authored-By, Signed-off-by, Generated with)."

lib="$(dirname "$0")/lib-shell-writes.sh"
[ -r "$lib" ] || block "guard library lib-shell-writes.sh is missing."
# shellcheck source=lib-shell-writes.sh
. "$lib"
root="${CLAUDE_PROJECT_DIR:-$(pwd)}"
rcmd="${cmd//"$root"\//}"
shell_writes_to "$rcmd" "(^|[[:space:]'\"=>])(\\./)?legacy/" && block "legacy/ is frozen. Ask the owner before touching it."
grep -Eq "(^|[;&|[:space:]])(cat|less|more|bat)[[:space:]][^;&|]*legacy/index\.html" <<<"$rcmd" &&
  block "legacy/index.html has 300k+ char lines. Extract what you need with a script, never read it whole."

stripped="$(shell_strip_messages "$rcmd" | sed -E "s/--exclude=['\"]?\\.env(\\*|\\.\\*)?['\"]?([[:space:]]|$)/\\2/g")"
excluded=$([ "$stripped" != "$(shell_strip_messages "$rcmd")" ] && echo 1 || echo 0)
echo "${stripped//.env.example/}" | grep -Eq '(^|[[:space:]/'"'"'"=<])\.env(\.[A-Za-z0-9_-]+)*([^A-Za-z0-9_.-]|$)' &&
  block "real .env files hold secrets and are off limits. Use .env.example."
grep -Eq '(^|[^A-Za-z0-9_])dotenv([^A-Za-z0-9_]|$)' <<<"$stripped" &&
  block "loading .env on the command line exposes secrets. Use npm scripts."
if grep -Eq '(^|[;&|[:space:]])grep[[:space:]]+([^;&|]*[[:space:]])?-[a-zA-Z]*[rR]' <<<"$stripped" &&
  [ "$excluded" = 0 ] &&
  grep -Eq '[[:space:]](\.|\./|(\./)?(backend|front)/?)([[:space:]]|$|[;&|])' <<<"$stripped"; then
  block "recursive grep over a project or the root reads .env. Search src/ or tests/, or add --exclude='.env*'."
fi

echo "$cmd" | grep -Eqi '(drop[[:space:]]+(database|schema|table)|truncate[[:space:]]+table|flushall|flushdb)' &&
  block "dropping data. Ask the owner."

exit 0
