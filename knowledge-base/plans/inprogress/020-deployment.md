---
id: 020
title: Add release, nginx, systemd, backup and alert configs
status: inprogress
depends: [019]
created: 2026-12-02
updated: 2026-12-10
---

# 020 · Deployment

## 1. Goal

A push to `main` that passes CI ships a release to the VPS with migrations, health check and automatic rollback; nightly backups and failure alerts run. Server setup is [020-deployment-server.md](020-deployment-server.md).

## 2. Spec and decisions

- ADR 0013 and `architecture/deployment.md`: one Ubuntu VPS; nginx 80/443 with certbot; `/api/` and `/socket.io/` → :4000 (WebSocket upgrade), rest → :3000; `/_next/static/` cached 1 year; systemd units `myhuquqpro-api`, `myhuquqpro-web` as user `myhuquqpro`; releases in `/srv/myhuquqpro/releases/<sha>`, `current` symlink; forced-command SSH key; `pg_dump -Fc` nightly to `/srv/myhuquqpro/backups`, 14 days, weekly copy off the server; uptime check every minute with Telegram alert.
- `security.md`: Postgres and Redis on localhost, secrets only in env, backups encrypted off the server. `backend.md` env list. Health: `GET /api/health/live`, `/api/health/ready`.
- Owner answers: Cloudflare is a future idea (spec 11), so nginx terminates TLS directly.

## 3. Approach

- CI builds everything; the server never runs `npm`. Artifact: `backend/dist` + production `node_modules` (built on `ubuntu-24.04`, same glibc as the VPS, so `argon2` binaries match) and Next `standalone` + `.next/static` + `public`.
- `deploy.yml` (on push to `main`, `concurrency: deploy`, no cancel) calls `ci.yml` (`workflow_call`), then streams `release.tar.zst` over SSH as user `deploy`. `authorized_keys` forces `command="/usr/local/lib/myhuquqpro/receive-release.sh",no-pty,no-port-forwarding,no-agent-forwarding,no-X11-forwarding`. The script reads the SHA from `SSH_ORIGINAL_COMMAND` (must match `^[0-9a-f]{40}$`) and the tarball from stdin (max 300 MB).
- `release.sh` (run by `receive-release`): unpack to `releases/<sha>`; link `shared/uploads`; run migrations with `/etc/myhuquqpro/api.env`; `ln -sfn` to a temp link then `mv -T` onto `current`; `sudo systemctl restart myhuquqpro-api myhuquqpro-web`; poll `http://127.0.0.1:4000/api/health/ready` and `http://127.0.0.1:3000/` for 60 s; on failure switch back to the previous release, restart, alert, exit 1; keep the last 5 releases.
- Migrations are forward-only and must stay compatible with the previous release (expand, then contract in a later release), so a code rollback never needs a schema rollback.
- Alerts: `notify-telegram.sh` (bot token and chat id from `/etc/myhuquqpro/ops.env`) used by release failure and by `OnFailure=` of the backup unit. Uptime: external monitor on `/api/health/ready` and `/` every 60 s (set up in the server plan).
- Alternatives: Docker (not needed at this size, ADR 0013); `npm ci` on the server (slower, needs network and build tools).

## 4. Steps

- [x] `feat: add nginx site config` (`deploy/nginx/myhuquqpro.conf`: 80 → 301 https; `www` → 301 apex; HTTP/2; certbot paths; HSTS `max-age=31536000` without preload; `client_max_body_size 3m`; proxy headers `Host`, `X-Forwarded-For`, `X-Forwarded-Proto`; `location /socket.io/` with `proxy_http_version 1.1`, `Upgrade`/`Connection` headers and `proxy_read_timeout 75s`; `/_next/static/` alias to `current/front/.next/static/` immutable 1 year; `/uploads/` from `shared/uploads`, no scripts, `X-Content-Type-Options nosniff`; gzip for text types)
- [x] `feat: add systemd units` (`Restart=on-failure`, `EnvironmentFile`, `NoNewPrivileges`, `ProtectSystem=strict`, `ProtectHome`, `PrivateTmp`, `ReadWritePaths` for uploads and `.next/cache`, `MemoryMax=1G` api / `768M` web; web binds `HOSTNAME=127.0.0.1 PORT=3000`)
- [x] `feat: add env templates` (`deploy/env/{api,web,ops}.env.example`; api matches `backend/.env.example`; web: `API_INTERNAL_URL=http://127.0.0.1:4000/api`, `REVALIDATE_SECRET`; api: `REVALIDATE_URL=http://127.0.0.1:3000/api/revalidate` (direct to Next, because nginx sends public `/api/` to the API); build-time `NEXT_PUBLIC_*` live in GitHub variables)
- [x] `feat: add release, receive and rollback scripts` (`set -euo pipefail`, shellcheck clean)
- [x] `feat: add sudoers rule` (deploy may run only the two `systemctl restart` lines and `systemctl is-active`)
- [x] `ci: add deploy workflow` (secrets `DEPLOY_HOST`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`; `StrictHostKeyChecking=yes`; GitHub environment `production`)
- [x] `feat: add backup script and timer` (`pg_dump -Fc` as `myhuquqpro` to `backups/myhuquqpro-<UTC stamp>.dump`, mode 600, delete files older than 14 days; timer 03:00 Asia/Tashkent; weekly: encrypt with `age` to the owner's public key, upload with `rclone` to the remote in `ops.env`)
- [x] `feat: add telegram notify script and journald limits` (`deploy/journald/myhuquqpro.conf`: `SystemMaxUse=1G`, `MaxRetentionSec=30day`)
- [x] `docs: add runbook and restore drill` (`deploy/README.md`: first deploy, routine release, manual rollback, rotate secrets; `deploy/restore-drill.md`: restore latest dump into `myhuquqpro_restore`, row counts for `users`, `questions`, `articles`, `attempts`, `ledger` match the source, drop the copy, record date and duration)

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |
| `deploy/nginx/myhuquqpro.conf`, `deploy/nginx/snippets/proxy.conf` | deploy | new |
| `deploy/systemd/myhuquqpro-{api,web,backup}.service`, `myhuquqpro-backup.timer`, `myhuquqpro-backup-weekly.{service,timer}`, `myhuquqpro-notify@.service` | deploy | new |
| `deploy/env/{api,web,ops}.env.example` | deploy | new |
| `deploy/scripts/{receive-release,release,rollback,backup,backup-weekly,notify-telegram}.sh` | deploy | new |
| `deploy/sudoers/myhuquqpro-deploy`, `deploy/journald/myhuquqpro.conf` | deploy | new |
| `deploy/README.md`, `deploy/restore-drill.md` | deploy | new |
| `.github/workflows/deploy.yml`, `.github/workflows/ci.yml` | root | new, add `workflow_call` |
| `backend/package.json` | backend | `db:migrate:prod` runs compiled migrator |

## 6. Acceptance criteria

- [ ] `bash scripts/verify.sh changed` passes; `shellcheck deploy/scripts/*.sh` 0 findings; `nginx -t` passes in a CI container; `systemd-analyze verify` passes for every unit
- [ ] `code-reviewer` SHIP · `security-reviewer` SECURE
- [x] knowledge-base and codebase map updated
- [x] `receive-release` rejects a non-40-hex SHA, an SSH session asking for a shell, and stdin over 300 MB (bats or shell tests)
- [ ] On staging: a release whose `/api/health/ready` returns 503 is rolled back within 90 s, `current` points to the previous SHA, and a Telegram alert arrives
- [ ] Push to `main` → live in ≤ 10 min; `releases/` holds at most 5 folders
- [ ] `systemd-analyze security myhuquqpro-api` exposure score ≤ 4.0
- [ ] Backup: run once by hand, dump present with mode 600; a file dated 15 days ago is deleted on the next run; weekly encrypted copy lands on the remote
- [ ] Restore drill done once on staging; counts match; result line added to `deploy/restore-drill.md`
- [ ] Uptime monitor alert reaches Telegram within 3 min of stopping `myhuquqpro-api`

## 7. Risks and notes

- ISR cache is per release, so it starts cold after every deploy; acceptable at this traffic.
- A failed migration stops the release before the symlink switch; the old release keeps serving.
- Brotli needs an extra nginx module; if not packaged for the VPS Ubuntu release, gzip only.
- Deviation: backups run as `postgres` (peer auth, no password) instead of `myhuquqpro`; the dump file is still mode 600.
- `nginx -t` and `systemd-analyze verify` run in CI job `deploy-configs`; receive-release tests are `deploy/tests/receive-release.test.sh`.
- ISR cache moved to `shared/next-cache/<sha>` (linked into each release), so it is removed with the release, not shipped in it.
- Scripts live in root-owned `/usr/local/lib/myhuquqpro`, not under `/srv`, so a deploy-key holder cannot swap the script `postgres` runs nightly (security review).
- Open: migrations run as the app role, which owns every table and could disable the `audit_log` trigger. A separate migrator role with DML-only app grants needs an architect decision.
