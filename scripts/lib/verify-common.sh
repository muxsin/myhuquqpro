# shellcheck shell=bash
# Shared by scripts/verify.sh and scripts/gate.sh (sourced, bash 3.2 compatible).
#   - repo-wide lock, so two runs on one machine never overlap (E2E output, dev ports)
#   - pass stamps: a state that already passed is not checked again
#   - changed files since the last passed state (or since the merge base)

common_dir="$(git rev-parse --git-common-dir)"
lock="$common_dir/verify.lock"
stamps="$common_dir/verify-pass"
lasts="$(git rev-parse --git-dir)/verify-last"
owned=0

release_lock() {
  if [ "$owned" = 1 ]; then rm -rf "$lock"; owned=0; fi
}

# Takes a stale lock out of the way atomically: only one `mv` of the directory can win, so two
# waiters never both reclaim it. `$1` is the PID read from the lock (empty: PID file never written).
# If the moved directory holds a different, live holder (a new run took the lock in between), it
# is put back.
reclaim_stale() {
  local seen="$1" moved="$lock.stale.$$" now
  mv "$lock" "$moved" 2>/dev/null || return 0
  now="$(cat "$moved/pid" 2>/dev/null || true)"
  if [ "$now" != "$seen" ] && [ -n "$now" ] && kill -0 "$now" 2>/dev/null; then
    mv "$moved" "$lock" 2>/dev/null || rm -rf "$moved"
    return 0
  fi
  rm -rf "$moved"
}

# Atomic `mkdir`; the holder's PID is inside, a dead PID means a stale lock. A child run of the
# holder (gate.sh → verify.sh) sees VERIFY_LOCK_OWNER and does not wait for its parent.
# VERIFY_LOCK_WAIT_MAX (seconds, unset = wait forever): give up with exit 1 when the lock stays busy.
acquire_lock() {
  local empty=0 pid announced=0 max="${VERIFY_LOCK_WAIT_MAX:-}" start=$SECONDS
  if [ -n "${VERIFY_LOCK_OWNER:-}" ] && [ "$(cat "$lock/pid" 2>/dev/null || true)" = "$VERIFY_LOCK_OWNER" ]; then
    return 0
  fi
  while ! mkdir "$lock" 2>/dev/null; do
    pid="$(cat "$lock/pid" 2>/dev/null || true)"
    if [ -z "$pid" ]; then
      empty=$((empty + 1))
      if [ "$empty" -gt 5 ]; then reclaim_stale ""; empty=0; continue; fi
    elif kill -0 "$pid" 2>/dev/null; then
      empty=0
      [ "$announced" = 1 ] || { echo "waiting for another verify run…"; announced=1; }
    else
      echo "removing stale verify lock (pid $pid is gone)"
      reclaim_stale "$pid"
      continue
    fi
    if [ -n "$max" ] && [ $((SECONDS - start)) -ge "$max" ]; then
      echo "verify lock busy (held by PID ${pid:-unknown}); gave up after ${max} s" >&2
      exit 1
    fi
    sleep 1
  done
  owned=1
  echo "$$" >"$lock/pid"
  export VERIFY_LOCK_OWNER=$$
}

# Content hash of the working tree as it is now: tracked, modified and untracked (not ignored)
# files. Same content → same hash, any edit → a new hash. Uses a throwaway index, never the real one.
# Exits the caller when no valid hash comes out, so an empty hash can never name a stamp.
tree_hash() {
  local tmp hash
  tmp="$(mktemp)"
  # Without a real index, start from none (git rejects an empty index file).
  cp "$(git rev-parse --git-path index)" "$tmp" 2>/dev/null || rm -f "$tmp"
  GIT_INDEX_FILE="$tmp" git add -A . >/dev/null 2>&1 || true
  hash="$(GIT_INDEX_FILE="$tmp" git write-tree 2>/dev/null || true)"
  rm -f "$tmp"
  if ! grep -qE '^[0-9a-f]{40}$' <<<"$hash"; then
    echo "verify: could not hash the working tree" >&2
    return 1
  fi
  echo "$hash"
}

# Stamps live in the shared .git dir (any worktree with the same content may reuse them).
stamp_has() { [ -f "$stamps/$1" ]; }
stamp_write() {
  mkdir -p "$stamps"
  : >"$stamps/$1"
  find "$stamps" -type f -mtime +14 -delete 2>/dev/null || true
}

# The last passed tree per check, per worktree: the next run checks only what changed since then.
last_get() { cat "$lasts/$1" 2>/dev/null || true; }
last_set() {
  mkdir -p "$lasts"
  echo "$2" >"$lasts/$1"
}

# A run stamps the tree it hashed at the start only if nothing changed while it ran (an edit made
# mid-run was checked partly or not at all).
tree_unchanged_since() {
  local now
  now="$(tree_hash)" || return 1
  if [ "$now" != "$1" ]; then
    echo "files changed during the run: this state is not marked as passed"
    return 1
  fi
}

# Unquoted paths, so names with non-ASCII characters still match the project patterns.
changed_names() { git -c core.quotePath=false diff --name-only "$@"; }

# Files that differ between $1 (a commit or tree) and $2 (a tree). An unknown $1 (garbage-collected
# tree) falls back to the merge base.
files_between() {
  changed_names "$1" "$2" 2>/dev/null || changed_names "$base" "$2"
}

base="$(git merge-base HEAD origin/main 2>/dev/null || git rev-list --max-parents=0 HEAD | tail -1)"
