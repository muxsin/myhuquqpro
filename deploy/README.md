# Deploy runbook

One Ubuntu 24.04 VPS ([ADR 0013](../knowledge-base/decisions/0013-vps-deployment.md), [deployment.md](../knowledge-base/architecture/deployment.md)). Server provisioning is plan 020-deployment-server; this file covers what the repo ships.

## Layout on the server

| Path | Owner, mode | What |
| ---- | ----------- | ---- |
| `/usr/local/lib/myhuquqpro/` | root, 755 | copies of `deploy/scripts/*.sh`, outside any path deploy can write |
| `/srv/myhuquqpro/` | root:deploy, 1775 | sticky: deploy creates `current` and the lock, cannot rename other entries |
| `/srv/myhuquqpro/releases/<sha>/` | deploy:myhuquqpro, 2750 | `backend/`, `front/`, `uploads` link |
| `/srv/myhuquqpro/current` | deploy | symlink to the live release |
| `/srv/myhuquqpro/incoming/` | deploy, 700 | uploads in flight |
| `/srv/myhuquqpro/shared/uploads/` | myhuquqpro:myhuquqpro, 2770 | user uploads |
| `/srv/myhuquqpro/shared/next-cache/` | myhuquqpro:myhuquqpro, 2770 | ISR cache, one folder per release |
| `/srv/myhuquqpro/backups/` | postgres, 700 | nightly dumps |
| `/etc/myhuquqpro/{api,web}.env` | root:myhuquqpro, 640 | runtime secrets (`deploy/env/*.example`) |
| `/etc/myhuquqpro/ops.env` | root:deploy, 640 | Telegram, age recipient, rclone remote |
| `/etc/myhuquqpro/migrate.env` | root:deploy, 640 | migrator socket URL as `myhuquqpro_owner`, no secret |
| `/etc/myhuquqpro/rclone.conf` | postgres, 600 | rclone remote credentials |

`deploy` and `www-data` are members of group `myhuquqpro`: deploy needs it for `shared/next-cache` and no longer uses `api.env` (migrations read `migrate.env`), nginx reads `/_next/static/` and `/uploads/` from disk. The web unit binds `0.0.0.0:3000` (on `127.0.0.1` Next 16 turns the default-locale rewrite into an absolute `localhost` URL and loops) and only takes localhost traffic (`IPAddressAllow=localhost`, ufw). Node is at `/usr/bin/node`; `zstd`, `curl`, `age`, `rclone` installed.

## First deploy

1. Install configs as root:
   - `install -m 755 deploy/scripts/*.sh /usr/local/lib/myhuquqpro/` (lib.sh too).
   - `cp deploy/systemd/* /etc/systemd/system/ && systemd-analyze verify /etc/systemd/system/myhuquqpro-* && systemctl daemon-reload`.
   - `cp deploy/nginx/myhuquqpro.conf /etc/nginx/sites-available/` and link it into `sites-enabled`; `cp deploy/nginx/snippets/proxy.conf /etc/nginx/snippets/myhuquqpro-proxy.conf`; `cp deploy/nginx/conf.d/myhuquqpro-limits.conf /etc/nginx/conf.d/` (per-IP limits); `cp deploy/fail2ban/myhuquqpro-flood.local /etc/fail2ban/jail.d/ && fail2ban-client reload` (flood ban; unban: `fail2ban-client set myhuquqpro-flood unbanip <ip>`); `nginx -t && systemctl reload nginx`. For staging, replace `myhuquqpro.uz` with `staging.myhuquqpro.uz` and drop the `www` server.
   - `install -m 440 deploy/sudoers/myhuquqpro-deploy /etc/sudoers.d/ && visudo -c`.
   - `cp deploy/journald/myhuquqpro.conf /etc/systemd/journald.conf.d/ && systemctl restart systemd-journald`.
2. Fill `/etc/myhuquqpro/*.env` from `deploy/env/*.example`. Create the database roles first (section Database roles).
3. Deploy key: `ssh-keygen -t ed25519 -N '' -f deploy_key`. Append to `~deploy/.ssh/authorized_keys`:
   `command="/usr/local/lib/myhuquqpro/receive-release.sh",no-pty,no-port-forwarding,no-agent-forwarding,no-X11-forwarding ssh-ed25519 AAAA...`
4. GitHub, environment `production`:
   - secrets `DEPLOY_HOST`, `DEPLOY_SSH_KEY` (private key), `DEPLOY_KNOWN_HOSTS` (`ssh-keyscan -t ed25519 <host>`, checked against the server's own fingerprint);
   - variables `NEXT_PUBLIC_SITE_URL` (`https://staging.myhuquqpro.uz` until launch), `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID` (`deploy.yml` fixes `NEXT_PUBLIC_API_URL=/api`; the socket is same-origin);
   - repository variable (not environment) `DEPLOY_ENABLED=true`: the job condition is read before the environment loads.
5. Push to `main` (or re-run the Deploy workflow). After the first release: `systemctl enable --now myhuquqpro-api myhuquqpro-web`; the backup timers are enabled at install.
6. Seeds: the release ships no seeds or `tsx`. From a source checkout at the released sha, `cd backend && npm ci --ignore-scripts`, then as `myhuquqpro`: `node --env-file=/etc/myhuquqpro/api.env node_modules/.bin/tsx seed/seed-content.ts`. Owner account: once, the same with `seed/seed-owner.ts` and `OWNER_EMAIL`/`OWNER_PASSWORD` in `api.env`; then remove both and restart the API.

## Routine release

Push to `main` (checks run in the local pre-push gate) or run the Deploy workflow by hand; docs-only and e2e-only pushes do not deploy. The release is built and sent; `release.sh` unpacks, migrates, switches `current`, restarts and polls `/api/health/ready` and `/` for 60 s. Failure rolls back to the previous release and sends a Telegram alert. Five releases are kept.

Migrations are forward-only and compatible with the previous release: add first, remove in a later release. After a health-check rollback the old code runs on the new schema, so every migration review checks this. A failed migration stops the release before the switch.

Logs: `journalctl -u myhuquqpro-api -u myhuquqpro-web -f`.

## Manual rollback

As deploy: `/usr/local/lib/myhuquqpro/rollback.sh` (newest release that is not live) or `rollback.sh <sha>`. Code only; the schema stays.

## Rotate secrets

- `JWT_ACCESS_SECRET`: edit `api.env`, `systemctl restart myhuquqpro-api`. Access tokens end; refresh sessions continue.
- `REVALIDATE_SECRET`: same value in `api.env` and `web.env`, restart both units.
- Database password: `ALTER ROLE myhuquqpro PASSWORD '...'`, update `DATABASE_URL`, restart the API.
- Deploy key: new key in `authorized_keys` and `DEPLOY_SSH_KEY`, remove the old line.
- Telegram token: revoke with BotFather, update `ops.env`.

## Backups

- Nightly 03:00 Asia/Tashkent: `backup.sh` as postgres, `pg_dump -Fc`, 14 days kept. Weekly Sunday 04:00: newest dump encrypted with `age` and copied by `rclone`.
- rclone credentials: upload-only (no delete) or a bucket with object lock, so a compromised server cannot erase the off-site copies.
- Run by hand: `systemctl start myhuquqpro-backup` (or `-backup-weekly`). Failures alert Telegram through `myhuquqpro-notify@`.
- Restore drill: [restore-drill.md](restore-drill.md).

## Database roles

ADR 0018. `myhuquqpro_owner` owns the database, schema and every table and runs migrations over peer auth (`pg_ident` maps OS user `deploy` to it). `myhuquqpro` is the app role with DML only; it cannot alter tables, disable the `audit_log` trigger, or change `audit_log` rows.

- `deploy/postgres/roles.sql` holds the grants. Run it as `postgres` in the database after creating the roles, and again after the first release (it adds the `audit_log` revoke once the table exists): `sudo -u postgres psql -v ON_ERROR_STOP=1 -d myhuquqpro -f roles.sql`.
- Real restore: `createdb -O myhuquqpro_owner myhuquqpro`, extensions as `postgres`, `pg_restore` without `--no-owner`, then rerun `roles.sql` (a single-database dump does not carry the database ACL).

One-time move of a database created with the app role as owner (as `postgres`; the API may keep running):

1. `CREATE ROLE myhuquqpro_owner LOGIN;` (no password).
2. `psql -1 -v ON_ERROR_STOP=1 -d myhuquqpro -c 'REASSIGN OWNED BY myhuquqpro TO myhuquqpro_owner' -f roles.sql`.
3. Add the `pg_hba`/`pg_ident` lines from plan 020-server step 10, `systemctl reload postgresql`, create `migrate.env`.
4. Check: `\dt` and `\dn` show `myhuquqpro_owner`; `\dp audit_log` shows `myhuquqpro=ar`; `/api/health/ready` is 200.
