#!/usr/bin/env bash
# Forced command of the deploy SSH key. Argument: the commit SHA; stdin: release.tar.zst.
set -euo pipefail
umask 027

ROOT="${MYHUQUQPRO_ROOT:-/srv/myhuquqpro}"
BIN="${MYHUQUQPRO_BIN:-/usr/local/lib/myhuquqpro}"
MAX_BYTES=$((300 * 1024 * 1024))
sha="${SSH_ORIGINAL_COMMAND:-}"

if [[ ! "$sha" =~ ^[0-9a-f]{40}$ ]]; then
  echo "receive-release: expected a 40-character hex commit SHA" >&2
  exit 2
fi

mkdir -p "$ROOT/incoming"
tarball="$(mktemp "$ROOT/incoming/$sha.XXXXXX")"
trap 'rm -f "$tarball"' EXIT

head -c "$((MAX_BYTES + 1))" >"$tarball"
size="$(wc -c <"$tarball")"
if [ "$size" -gt "$MAX_BYTES" ]; then
  echo "receive-release: release is larger than $MAX_BYTES bytes" >&2
  exit 3
fi
if [ "$size" -eq 0 ]; then
  echo "receive-release: empty release" >&2
  exit 3
fi

"$BIN/release.sh" "$sha" "$tarball"
