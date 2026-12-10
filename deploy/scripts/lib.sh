# shellcheck shell=bash
# Sourced by release.sh and rollback.sh.

ROOT="${MYHUQUQPRO_ROOT:-/srv/myhuquqpro}"
BIN="${MYHUQUQPRO_BIN:-/usr/local/lib/myhuquqpro}"
RELEASES="$ROOT/releases"
CURRENT="$ROOT/current"
API_READY_URL="http://127.0.0.1:4000/api/health/ready"
WEB_URL="http://127.0.0.1:3000/"
HEALTH_TIMEOUT_SECONDS=60

log() {
  printf '%s %s\n' "$(date -u +%FT%TZ)" "$*" >&2
}

current_sha() {
  local target
  target="$(readlink "$CURRENT" 2>/dev/null || true)"
  [ -n "$target" ] && basename "$target"
}

switch_to() {
  local sha="$1"
  ln -sfn "$RELEASES/$sha" "$ROOT/current.next"
  mv -T "$ROOT/current.next" "$CURRENT"
  log "current -> $sha"
}

restart_units() {
  sudo -n /usr/bin/systemctl restart myhuquqpro-api
  sudo -n /usr/bin/systemctl restart myhuquqpro-web
}

healthy() {
  local deadline=$((SECONDS + HEALTH_TIMEOUT_SECONDS))
  while [ "$SECONDS" -lt "$deadline" ]; do
    if curl -fsS -o /dev/null --max-time 5 "$API_READY_URL" \
      && curl -fsS -o /dev/null --max-time 5 "$WEB_URL"; then
      return 0
    fi
    sleep 2
  done
  return 1
}

notify() {
  "$BIN/notify-telegram.sh" "$1" || log "telegram notify failed"
}
