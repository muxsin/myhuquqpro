#!/usr/bin/env bash
# Usage: notify-telegram.sh <message>. Reads the bot token and chat id from the environment
# or from /etc/myhuquqpro/ops.env.
set -euo pipefail

OPS_ENV="${OPS_ENV:-/etc/myhuquqpro/ops.env}"
message="${1:?message required}"

from_file() {
  [ -r "$OPS_ENV" ] && sed -n "s/^$1=//p" "$OPS_ENV" | tail -n 1
}

token="${TELEGRAM_BOT_TOKEN:-$(from_file TELEGRAM_BOT_TOKEN || true)}"
chat="${TELEGRAM_CHAT_ID:-$(from_file TELEGRAM_CHAT_ID || true)}"
if [ -z "$token" ] || [ -z "$chat" ]; then
  echo "notify-telegram: TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID missing" >&2
  exit 1
fi

printf 'url = "https://api.telegram.org/bot%s/sendMessage"\n' "$token" \
  | curl -fsS --max-time 10 -o /dev/null --config - \
    --data-urlencode "chat_id=$chat" \
    --data-urlencode "text=[$(hostname -s)] $message"
