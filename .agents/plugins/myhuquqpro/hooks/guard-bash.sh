#!/usr/bin/env bash
# PreToolUse (run_command): blocks destructive or rule-breaking shell commands.
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
if ! command -v jq >/dev/null; then
  echo '{"decision":"allow"}'
  exit 0
fi

input="$(cat)"
cmd="$(jq -r '.toolCall.args.CommandLine // empty' <<<"$input")"
if [ -z "$cmd" ]; then
  echo '{"decision":"allow"}'
  exit 0
fi

deny() {
  jq -n --arg r "Blocked: $1" '{decision: "deny", reason: $r}'
  exit 0
}

echo "$cmd" | grep -Eq 'rm[[:space:]]+(-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r)[a-zA-Z]*[[:space:]]+(/|~|\$HOME|\.|\*)([[:space:]]|$)' &&
  deny "recursive force delete of a root, home or whole directory."
echo "$cmd" | grep -Eq 'git[[:space:]]+push.*(--force([^-]|$)|[[:space:]]-f([[:space:]]|$)|[[:space:]]\+[A-Za-z0-9_/]+)' &&
  deny "force push. Never force-push main; ask the owner."
echo "$cmd" | grep -Eq 'git[[:space:]]+push[^;&|]*--delete' && deny "deleting a remote branch. Ask the owner."
echo "$cmd" | grep -Eq 'git[[:space:]]+reset[[:space:]]+--hard' && deny "git reset --hard discards work. Ask the owner."
echo "$cmd" | grep -Eq 'git[[:space:]]+clean[[:space:]]+-[a-zA-Z]*f' && deny "git clean -f deletes untracked files. Ask the owner."

echo "$cmd" | grep -Eq '(^|[;&|[:space:]])git[[:space:]][^#]*--no-verify' && deny "git hooks (Husky) must not be bypassed."
echo "$cmd" | grep -Eq '(^|[;&|[:space:]])HUSKY=0[[:space:]]+[a-z]' && deny "git hooks (Husky) must not be bypassed."
echo "$cmd" | grep -Eqi 'hookspath' && deny "git hooks (Husky) must not be bypassed."
echo "$cmd" | grep -Eq 'GIT_CONFIG_(COUNT|KEY_|PARAMETERS)' && deny "git hooks (Husky) must not be bypassed."
if echo "$cmd" | grep -Eq '(^|[;&|[:space:]])git[[:space:]]+(-C[[:space:]]+[^[:space:]]+[[:space:]]+)?(commit|push)([[:space:]]|$)'; then
  dir="$(jq -r '.cwd // .workspacePaths[0] // empty' <<<"$input")"
  target="$({ grep -oE '(^|[;&|[:space:]])(cd|git[[:space:]]+-C)[[:space:]]+[^;&|[:space:]]+' <<<"$cmd" || true; } | tail -1 |
    sed -E 's/^.*(cd|-C)[[:space:]]+//; s/^["'"'"']//; s/["'"'"']$//')"
  case "$target" in /*) dir="$target" ;; ?*) dir="${dir:-.}/$target" ;; esac
  top="$(git -C "${dir:-.}" rev-parse --show-toplevel 2>/dev/null || true)"
  if [ -n "$top" ] && [ -f "$top/.husky/pre-push" ] && [ ! -f "$top/.husky/_/h" ]; then
    deny "git hooks are not installed in $top (no .husky/_), so the gate would not run. Run npm ci at that root first."
  fi
fi
echo "$cmd" | grep -Eq 'verify-(pass|last)' && deny "gate stamps are written only by scripts/verify.sh and scripts/gate.sh."

echo "$cmd" | grep -Eqi 'git[[:space:]]+commit.*(co-authored-by|generated with|signed-off-by|--signoff)' &&
  deny "commit messages carry no attribution trailers (Co-Authored-By, Signed-off-by, Generated with)."

lib="$(dirname "$0")/lib-shell-writes.sh"
[ -r "$lib" ] || deny "guard library lib-shell-writes.sh is missing."
# shellcheck source=lib-shell-writes.sh
. "$lib"
root="$(jq -r '.workspacePaths[0] // .cwd // empty' <<<"$input")"
[ -n "$root" ] || root="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
root="${root%/}"
rcmd="${cmd//"$root"\//}"
shell_writes_to "$rcmd" "(^|[[:space:]'\"=>])(\\./)?legacy/" && deny "legacy/ is frozen. Ask the owner before touching it."
grep -Eq "(^|[;&|[:space:]])(cat|less|more|bat)[[:space:]][^;&|]*legacy/index\.html" <<<"$rcmd" &&
  deny "legacy/index.html has 300k+ char lines. Extract what you need with a script, never read it whole."

stripped="$(shell_strip_messages "$rcmd" | sed -E "s/--exclude=['\"]?\\.env(\\*|\\.\\*)?['\"]?([[:space:]]|$)/\\2/g")"
excluded=$([ "$stripped" != "$(shell_strip_messages "$rcmd")" ] && echo 1 || echo 0)
echo "${stripped//.env.example/}" | grep -Eq '(^|[[:space:]/'"'"'"=<])\.env(\.[A-Za-z0-9_-]+)*([^A-Za-z0-9_.-]|$)' &&
  deny "real .env files hold secrets and are off limits. Use .env.example."
grep -Eq '(^|[^A-Za-z0-9_])dotenv([^A-Za-z0-9_]|$)' <<<"$stripped" &&
  deny "loading .env on the command line exposes secrets. Use npm scripts."
if grep -Eq '(^|[;&|[:space:]])grep[[:space:]]+([^;&|]*[[:space:]])?-[a-zA-Z]*[rR]' <<<"$stripped" &&
  [ "$excluded" = 0 ] &&
  grep -Eq '[[:space:]](\.|\./|(\./)?(backend|front)/?)([[:space:]]|$|[;&|])' <<<"$stripped"; then
  deny "recursive grep over a project or the root reads .env. Search src/ or tests/, or add --exclude='.env*'."
fi

echo "$cmd" | grep -Eqi '(drop[[:space:]]+(database|schema|table)|truncate[[:space:]]+table|flushall|flushdb)' &&
  deny "dropping data. Ask the owner."

bypass="$(jq -r '.toolCall.args.BypassSandbox // false' <<<"$input")"
if [ "$bypass" = "true" ]; then
  echo '{"decision":"ask","reason":"Command requests BypassSandbox."}'
  exit 0
fi

echo '{"decision":"allow"}'
exit 0
