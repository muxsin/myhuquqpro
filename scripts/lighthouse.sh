#!/usr/bin/env bash
# Lighthouse budgets (front/lighthouserc.json) against production builds on this machine, with a
# throwaway seeded database. Needs local Postgres and Redis, and ports 3000 and 4000 free.
# Reports stay in front/.lighthouseci/. Run by `scripts/gate.sh full`, or by hand.
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
db="mhp_lhci_$$"
logs="$(mktemp -d)"
api_pid=""
front_pid=""

cleanup() {
  [ -z "$front_pid" ] || kill "$front_pid" 2>/dev/null || true
  [ -z "$api_pid" ] || kill "$api_pid" 2>/dev/null || true
  wait 2>/dev/null || true
  dropdb --if-exists "$db" 2>/dev/null || true
  rm -rf "$logs"
}

for port in 3000 4000; do
  if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
    echo "lighthouse: port $port is in use" >&2
    exit 1
  fi
done

trap cleanup EXIT
createdb "$db"
unset MIGRATION_DATABASE_URL
pg_user="$(psql -h 127.0.0.1 -d postgres -Atc "select current_user")"
export DATABASE_URL="postgres://$pg_user@127.0.0.1:5432/$db"
export REDIS_URL=redis://127.0.0.1:6379/15
export API_INTERNAL_URL=http://127.0.0.1:4000/api
export NEXT_PUBLIC_API_URL=/api

npm --silent --prefix backend run db:migrate >"$logs/migrate.log" 2>&1 || { cat "$logs/migrate.log" >&2; exit 1; }
npm --silent --prefix backend run seed:content >"$logs/seed.log" 2>&1 || { cat "$logs/seed.log" >&2; exit 1; }
npm --silent --prefix backend run build &
backend_build=$!
npm --silent --prefix front run build >"$logs/build.log" 2>&1 || { cat "$logs/build.log" >&2; exit 1; }
wait "$backend_build"

NODE_ENV=production PORT=4000 API_HOST=127.0.0.1 TRUST_PROXY=0 RATE_LIMIT_PER_MINUTE=10000 \
  JWT_ACCESS_SECRET=local-lighthouse-secret-not-for-production COOKIE_SECURE=false \
  APP_URL=http://127.0.0.1:3000 node backend/dist/server.js >"$logs/api.log" 2>&1 &
api_pid=$!
(cd front && exec node node_modules/next/dist/bin/next start --port 3000) >"$logs/front.log" 2>&1 &
front_pid=$!

ready=0
for _ in $(seq 1 30); do
  if curl -sf -m 2 http://127.0.0.1:4000/api/health/ready >/dev/null \
    && curl -sf -m 5 http://127.0.0.1:3000/ >/dev/null; then
    ready=1
    break
  fi
  sleep 1
done
if [ "$ready" = 0 ]; then
  tail -n 20 "$logs/api.log" "$logs/front.log" >&2
  exit 1
fi

(cd front && npx --no-install lhci autorun --config=./lighthouserc.json \
  --upload.target=filesystem --upload.outputDir=.lighthouseci/reports)
