---
id: 020-server
title: Prepare the VPS and run the first deploy
status: idea
depends: [020]
created: 2026-12-02
updated: 2026-12-14
---

# 020-server · Deployment (server)

## 1. Goal

The Contabo VPS is hardened, runs Postgres, Redis, Node and nginx, holds the secrets, and serves the first release on the staging hostname. The owner runs every step; agents only prepare files (plan 020).

## 2. Spec and decisions

- ADR 0013, `architecture/deployment.md`: Ubuntu VPS, ufw 22/80/443 only, SSH keys only, no root login, fail2ban, Postgres and Redis on localhost, systemd units as `myhuquqpro`, certbot TLS.
- `security.md`: secrets only in env files, never in the repo or chat; backups encrypted off the server.
- ADR 0001: Node.js LTS, versions pinned. Spec 11: no Cloudflare for now.
- Staging hostname: `staging.myhuquqpro.uz` (A record at the current DNS host, `ns1/ns2.eskiz.uz`; the apex stays on Netlify until plan 021).

## 3. Approach

Ubuntu 24.04 LTS, packages from Ubuntu except Node (NodeSource, current LTS major) and Postgres 18 (PGDG) and nothing else from third parties. Users: `mxsn` (admin, sudo, SSH), `deploy` (forced-command key, no shell use), `myhuquqpro` (system, no login, runs services). Secrets live in `/etc/myhuquqpro/*.env`, `root:myhuquqpro`, mode 640.

## 4. Steps

Ordered checklist, run top to bottom. Tick each when done.

- [ ] 1. Order or reinstall the VPS with Ubuntu 24.04 LTS; note IPv4, IPv6 and the console SSH host key fingerprints.
- [ ] 2. As root: `apt update && apt full-upgrade -y`; set hostname `myhuquqpro`; keep timezone UTC.
- [ ] 3. Admin user `mxsn` with sudo and the owner's ed25519 public key; log in as `mxsn` in a second terminal before going on. Do the remaining steps as `mxsn` with sudo, not over a root SSH session.
- [ ] 4. `/etc/ssh/sshd_config.d/10-hardening.conf`: `PermitRootLogin no`, `PasswordAuthentication no`, `KbdInteractiveAuthentication no`, `AllowUsers mxsn deploy`; sshd keeps listening on 22 (the Deploy workflow connects there); `sshd -t`; `systemctl reload ssh`; confirm a new key login works.
- [ ] 5. ufw: default deny incoming, allow outgoing; allow `22/tcp`, `80/tcp`, `443/tcp`; `ufw enable`.
- [ ] 6. fail2ban: `sshd` jail, `maxretry 5`, `findtime 10m`, `bantime 1h`.
- [ ] 7. unattended-upgrades: security origin only; `Automatic-Reboot "true"`, time `04:30`.
- [ ] 8. Swap file 2 GB if RAM ≤ 8 GB; `vm.swappiness=10`.
- [ ] 9. PostgreSQL 18 from the PGDG apt repo (`/usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y`; the schema uses `uuidv7()`, PG 18+, same as CI): `listen_addresses = 'localhost'`; `pg_hba.conf` local and `127.0.0.1/32`, `::1/128` with `scram-sha-256` only; `shared_buffers` 25% of RAM; `max_connections 100`; `shared_preload_libraries = 'pg_stat_statements'`.
- [ ] 10. Roles per ADR 0018, as `postgres`:
  - `CREATE ROLE myhuquqpro_owner LOGIN;` (no password); `CREATE ROLE myhuquqpro LOGIN;` then `\password myhuquqpro` (random 32+ chars, never on the command line).
  - `CREATE DATABASE myhuquqpro OWNER myhuquqpro_owner;` (never owned by the app role: the database owner owns schema `public`).
  - In that database: `CREATE EXTENSION citext; CREATE EXTENSION pgcrypto; CREATE EXTENSION pg_trgm; CREATE EXTENSION pg_stat_statements;`
  - `psql -v ON_ERROR_STOP=1 -d myhuquqpro -f deploy/postgres/roles.sql`.
  - `pg_ident.conf`: `mhp_migrate deploy myhuquqpro_owner`. `pg_hba.conf`, above the generic lines: `local myhuquqpro myhuquqpro_owner peer map=mhp_migrate` and `host all myhuquqpro_owner all reject`; keep `local all postgres peer`. `systemctl reload postgresql`.
  - Check: `sudo -u deploy psql 'postgresql:///myhuquqpro?host=/var/run/postgresql&user=myhuquqpro_owner' -c 'select current_user'` works; `sudo -u myhuquqpro psql` with the same URL fails.
- [ ] 11. Redis from Ubuntu: `bind 127.0.0.1 ::1`, `protected-mode yes`, `requirepass` random 32+ chars, `maxmemory 512mb`, `maxmemory-policy noeviction` (live duel state in `mhp:duel:<id>` must not be evicted; the cache helper treats a failed write as a miss).
- [ ] 12. Node LTS from NodeSource; record `node -v` in the runbook; no global npm packages.
- [ ] 13. `apt install nginx certbot python3-certbot-nginx zstd age rclone`; remove the default site.
- [ ] 14. System user `myhuquqpro` (`--system --no-create-home --shell /usr/sbin/nologin`); user `deploy` with the CI public key in `authorized_keys` using the forced command from plan 020.
- [ ] 15. Folders and owners as in the `deploy/README.md` layout table (`/srv/myhuquqpro` root:deploy 1775, backups 700 `postgres`); install `deploy/scripts/*` to `/usr/local/lib/myhuquqpro/` (root, 755); add `deploy` and `www-data` to group `myhuquqpro`.
- [ ] 16. `/etc/myhuquqpro/migrate.env` from its template, `root:deploy` 640 (no secret). `/etc/myhuquqpro/{api,web,ops}.env` from the templates; `APP_URL=https://staging.myhuquqpro.uz` for now; generate secrets with `openssl rand -base64 48`; `COOKIE_SECURE=true`, `TRUST_PROXY=1`, `NODE_ENV=production`.
- [ ] 17. Install `deploy/sudoers/myhuquqpro-deploy` to `/etc/sudoers.d/` (`visudo -cf` first), journald drop-in, systemd units and timers; `systemctl daemon-reload`; enable both backup timers (the API and web units are enabled in step 21, once a release exists).
- [ ] 18. DNS (owner): `staging.myhuquqpro.uz` A (and AAAA if IPv6) → VPS at eskiz.uz, TTL 300.
- [ ] 19. nginx: install `deploy/nginx/myhuquqpro.conf` with `server_name staging.myhuquqpro.uz` for now; `nginx -t`; `certbot --nginx -d staging.myhuquqpro.uz`; `certbot renew --dry-run`.
- [ ] 20. GitHub (owner), environment `production`: secrets `DEPLOY_HOST`, `DEPLOY_SSH_KEY` (new ed25519 key, used nowhere else), `DEPLOY_KNOWN_HOSTS` (from `ssh-keyscan`, checked against step 1 fingerprints); variables `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SOCKET_URL` all `https://staging.myhuquqpro.uz` until launch (plan 021-server switches them to the apex), `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `NEXT_PUBLIC_GA_ID` empty until launch; repository variable `DEPLOY_ENABLED=true`.
- [ ] 21. First deploy: run the workflow; `systemctl enable --now myhuquqpro-api myhuquqpro-web`; check `systemctl status` for both units and `curl -s https://staging.myhuquqpro.uz/api/health/ready`. Then, before any traffic, rerun `roles.sql` as `postgres` (adds the `audit_log` revoke now that the table exists; until then the app role can `TRUNCATE audit_log`) and check `\dp audit_log` shows `myhuquqpro=ar`. Hard gate: do not go on until it does.
- [ ] 22. Seed: the release ships no seeds or `tsx`, so use a source checkout at the released sha (`npm ci --ignore-scripts` in `backend/`), as `myhuquqpro` with `api.env`: `node --env-file=/etc/myhuquqpro/api.env node_modules/.bin/tsx seed/seed-content.ts`. Owner account: the same with `seed/seed-owner.ts` and `OWNER_EMAIL`/`OWNER_PASSWORD` set, then remove both from `api.env` and restart the API.
- [ ] 23. Telegram bot for ops alerts: create with BotFather, put token and chat id in `ops.env`; `notify-telegram.sh "test"` arrives.
- [ ] 24. rclone remote and `age` public key for the weekly copy in `ops.env`; run both backup services once by hand.
- [ ] 25. Uptime monitor (owner; external service with Telegram alerts): `https://staging.myhuquqpro.uz/api/health/ready` and `/`, every 60 s; switch to the apex in plan 021-server.
- [ ] 26. Restore drill per `deploy/restore-drill.md`; write the result line.
- [ ] 27. Staging load test (from plan 019): seed load users on staging (`ALLOW_LOAD_SEED=true npm run seed:load-users`), verify nginx cache headers (`curl -sI` `/_next/static/*` `max-age=31536000, immutable`, `/logo.png` `max-age=86400`), run `backend/load/{browse,practice,exam-finish,link-duel,peak-1000}.js` from a machine outside the VPS against `https://staging.myhuquqpro.uz`, save k6 summary JSON, then run `ALLOW_LOAD_SEED=true npm run seed:load-users -- --clean`.

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |
| `/etc/ssh/sshd_config.d/10-hardening.conf`, `/etc/fail2ban/jail.d/sshd.local` | server | new |
| `/etc/postgresql/18/main/{postgresql.conf,pg_hba.conf}`, `/etc/redis/redis.conf` | server | edit |
| `/etc/myhuquqpro/{api,web,ops}.env` | server | new, secrets |
| `/etc/myhuquqpro/migrate.env`, `/etc/postgresql/18/main/pg_ident.conf` | server | new, edit (ADR 0018) |
| `/etc/nginx/sites-available/myhuquqpro.conf`, `/etc/systemd/system/myhuquqpro-*`, `/etc/sudoers.d/myhuquqpro-deploy`, `/etc/systemd/journald.conf.d/myhuquqpro.conf` | server | copied from `deploy/` |
| `/srv/myhuquqpro/**`, `/home/deploy/.ssh/authorized_keys` | server | new |

## 6. Acceptance criteria

- [ ] From outside: `nmap -Pn <ip>` shows only 22, 80, 443 open
- [ ] On the VPS: `ss -tlnp` shows 5432 and 6379 bound to `127.0.0.1`/`::1` only
- [ ] `ssh -o PreferredAuthentications=password mxsn@<ip>` and `ssh root@<ip>` are refused
- [ ] `fail2ban-client status sshd` active; `unattended-upgrade --dry-run` exits 0
- [ ] `ssh deploy@<ip>` without the forced command gets no shell
- [ ] `ls -l /etc/myhuquqpro` shows `root myhuquqpro` and `-rw-r-----` on `api.env` and `web.env`, `root deploy` on `ops.env` and `migrate.env`
- [ ] Every table and schema `drizzle` owned by `myhuquqpro_owner`; as `myhuquqpro`, disabling the `audit_log` trigger and `TRUNCATE users` fail with 42501
- [ ] `https://staging.myhuquqpro.uz/api/health/ready` returns 200 with Postgres and Redis true; SSL Labs grade A or better
- [ ] One nightly backup file exists after the first night; restore drill line written
- [ ] Telegram alert received for a test message and for a stopped API (within 3 min)
- [ ] Staging k6 run passes all 4 scenarios (`p95 < 200 ms`, `failed = 0`) and `peak-1000.js` (`p95 < 500 ms`, `failed = 0`) with VPS CPU < 80% avg, API RSS < 1 GB, Postgres connections < 80% of `max_connections`, Redis `used_memory` < 50% of `maxmemory`; nginx cache headers verified and k6 summary JSON saved

## 7. Risks and notes

- Keep a root console session (Contabo VNC) open until step 4 is proven; a bad sshd config locks the server.
- Never paste env values into chat or commits; agents do not read `/etc/myhuquqpro/*`.
- Owner question: which off-server backup target (B2, S3-compatible, or the owner's machine).
