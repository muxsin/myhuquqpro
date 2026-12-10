#!/usr/bin/env bash
# Weekly off-server copy of the newest dump, encrypted to the owner's age key.
set -euo pipefail
umask 077

BACKUPS="${BACKUP_DIR:-/srv/myhuquqpro/backups}"
: "${AGE_RECIPIENT:?AGE_RECIPIENT missing}"
: "${RCLONE_REMOTE:?RCLONE_REMOTE missing}"

latest="$(find "$BACKUPS" -maxdepth 1 -type f -name 'myhuquqpro-*.dump' | sort | tail -n 1)"
[ -n "$latest" ] || { echo "backup-weekly: no dump found" >&2; exit 1; }

encrypted="$(mktemp "$BACKUPS/.weekly.XXXXXX")"
trap 'rm -f "$encrypted"' EXIT

age --encrypt --recipient "$AGE_RECIPIENT" --output "$encrypted" "$latest"
rclone copyto "$encrypted" "$RCLONE_REMOTE/$(basename "$latest").age"
echo "backup-weekly: uploaded $(basename "$latest").age"
