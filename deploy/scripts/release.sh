#!/usr/bin/env bash
# Usage: release.sh <sha> <release.tar.zst>. Runs as the deploy user.
set -euo pipefail
umask 027

# shellcheck source-path=SCRIPTDIR source=lib.sh
. "$(dirname "$(readlink -f "$0")")/lib.sh"

KEEP_RELEASES=5
sha="$1"
tarball="$2"
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || { log "bad sha"; exit 2; }

exec 9>"$ROOT/release.lock"
flock -n 9 || { log "another release is running"; exit 4; }

previous="$(current_sha || true)"
if [ "$previous" = "$sha" ]; then
  log "$sha is already live"
  exit 0
fi

release="$RELEASES/$sha"
staging="$RELEASES/.staging-$sha"
rm -rf "$staging" "$release"
mkdir -p "$staging"
tar --zstd -xf "$tarball" -C "$staging" --no-same-owner
if [ ! -f "$staging/backend/dist/server.js" ] || [ ! -f "$staging/front/server.js" ]; then
  log "release is missing backend/dist/server.js or front/server.js"
  rm -rf "$staging"
  exit 5
fi

ln -sfn "$ROOT/shared/uploads" "$staging/uploads"
if [ -L "$ROOT/shared/next-cache/$sha" ]; then
  log "$ROOT/shared/next-cache/$sha is a symlink, refusing"
  exit 5
fi
mkdir -p "$ROOT/shared/next-cache/$sha"
chmod 2770 "$ROOT/shared/next-cache/$sha"
rm -rf "$staging/front/.next/cache"
ln -sfn "$ROOT/shared/next-cache/$sha" "$staging/front/.next/cache"
mv -T "$staging" "$release"
log "unpacked $sha"

MIGRATE_ENV=/etc/myhuquqpro/migrate.env
if [ ! -r "$MIGRATE_ENV" ]; then
  log "missing or unreadable $MIGRATE_ENV, $previous keeps serving"
  notify "Release ${sha:0:12} failed: $MIGRATE_ENV missing. ${previous:0:12} keeps serving."
  exit 1
fi
if ! (cd "$release/backend" && node --env-file="$MIGRATE_ENV" dist/core/db/migrate.js); then
  log "migrations failed, $previous keeps serving"
  notify "Release ${sha:0:12} failed: migrations. ${previous:0:12} keeps serving."
  exit 1
fi

switch_to "$sha"
restart_units

if ! healthy; then
  log "health check failed for $sha"
  if [ -n "$previous" ] && [ -d "$RELEASES/$previous" ]; then
    switch_to "$previous"
    restart_units
    healthy || log "previous release $previous is not healthy either"
    notify "Release ${sha:0:12} failed health check. Rolled back to ${previous:0:12}."
  else
    notify "Release ${sha:0:12} failed health check. No previous release to roll back to."
  fi
  exit 1
fi
log "$sha is live"

mapfile -t old < <(
  find "$RELEASES" -mindepth 1 -maxdepth 1 -type d -regextype posix-extended \
    -regex '.*/[0-9a-f]{40}' -printf '%T@ %f\n' | sort -rn | awk '{print $2}' | tail -n +$((KEEP_RELEASES + 1))
)
for stale in "${old[@]}"; do
  [ "$stale" = "$sha" ] && continue
  if rm -rf "${ROOT:?}/shared/next-cache/$stale" && rm -rf "${RELEASES:?}/$stale"; then
    log "removed release $stale"
  else
    log "could not remove release $stale"
    notify "Release ${sha:0:12} is live, but old release ${stale:0:12} could not be removed."
  fi
done
