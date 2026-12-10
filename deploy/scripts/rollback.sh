#!/usr/bin/env bash
# Usage: rollback.sh [sha]. Without a SHA, switches to the newest release that is not live.
set -euo pipefail

# shellcheck source-path=SCRIPTDIR source=lib.sh
. "$(dirname "$(readlink -f "$0")")/lib.sh"

exec 9>"$ROOT/release.lock"
flock -n 9 || { log "a release is running"; exit 4; }

live="$(current_sha || true)"
target="${1:-}"
if [ -z "$target" ]; then
  target="$(
    find "$RELEASES" -mindepth 1 -maxdepth 1 -type d -regextype posix-extended \
      -regex '.*/[0-9a-f]{40}' -printf '%T@ %f\n' | sort -rn | awk '{print $2}' \
      | grep -vx "${live:-none}" | head -n 1 || true
  )"
fi
if [[ ! "$target" =~ ^[0-9a-f]{40}$ ]] || [ ! -d "$RELEASES/$target" ]; then
  log "no release to roll back to"
  exit 2
fi

switch_to "$target"
restart_units
if healthy; then
  log "rolled back from ${live:-none} to $target"
  notify "Manual rollback to ${target:0:12} done."
else
  notify "Manual rollback to ${target:0:12} is not healthy."
  exit 1
fi
