#!/usr/bin/env bash
# Usage: bash deploy/tests/receive-release.test.sh
set -euo pipefail

SCRIPT="$(cd "$(dirname "$0")/../scripts" && pwd)/receive-release.sh"
root="$(mktemp -d)"
trap 'rm -rf "$root"' EXIT
mkdir -p "$root/bin"
cat >"$root/bin/release.sh" <<'STUB'
#!/usr/bin/env bash
echo "release $1 $(wc -c <"$2" | tr -d ' ')"
STUB
chmod +x "$root/bin/release.sh"

sha="0123456789abcdef0123456789abcdef01234567"
failures=0

run() {
  local cmd="$1"
  MYHUQUQPRO_ROOT="$root" MYHUQUQPRO_BIN="$root/bin" SSH_ORIGINAL_COMMAND="$cmd" bash "$SCRIPT" 2>/dev/null
}

expect() {
  local name="$1" want="$2" got="$3"
  if [ "$got" = "$want" ]; then
    echo "ok   $name"
  else
    echo "FAIL $name: want '$want', got '$got'"
    failures=$((failures + 1))
  fi
}

code() { set +e; "$@" >/dev/null; echo $?; set -e; }

expect "rejects a shell session" 2 "$(code run "" </dev/null)"
expect "rejects a short sha" 2 "$(code run "abc123" <<<"x")"
expect "rejects uppercase hex" 2 "$(code run "$(echo "$sha" | tr a-f A-F)" <<<"x")"
expect "rejects a command after the sha" 2 "$(code run "$sha; id" <<<"x")"
expect "rejects an empty upload" 3 "$(code run "$sha" </dev/null)"
expect "rejects more than 300 MB" 3 "$(code bash -c "head -c 314572801 /dev/zero | MYHUQUQPRO_ROOT='$root' MYHUQUQPRO_BIN='$root/bin' SSH_ORIGINAL_COMMAND='$sha' bash '$SCRIPT' 2>/dev/null")"
expect "accepts a valid release" "release $sha 6" "$(printf 'hello\n' | run "$sha")"
expect "removes the upload afterwards" 0 "$(find "$root/incoming" -type f | wc -l | tr -d ' ')"

[ "$failures" -eq 0 ] || exit 1
