#!/usr/bin/env bash
# Nightly dump. Runs as postgres (peer auth, no password on the command line).
set -euo pipefail
umask 077

BACKUPS="${BACKUP_DIR:-/srv/myhuquqpro/backups}"
DATABASE="${PGDATABASE:-myhuquqpro}"
KEEP_DAYS=14

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
target="$BACKUPS/myhuquqpro-$stamp.dump"

pg_dump -Fc --dbname="$DATABASE" --file="$target.partial"
mv "$target.partial" "$target"
chmod 600 "$target"
echo "backup: wrote $target ($(wc -c <"$target") bytes)"

find "$BACKUPS" -maxdepth 1 -type f -name 'myhuquqpro-*.dump' -mtime "+$((KEEP_DAYS - 1))" -print -delete
find "$BACKUPS" -maxdepth 1 -type f -name '*.partial' -mmin +60 -delete
