# VPS agent prompt

Paste the block below into an AI agent running on the VPS as the admin user `mxsn` (sudo).

```text
You are setting up a fresh Ubuntu 24.04 VPS for MyHuquqPro (Next.js + Express + Postgres 16 + Redis + nginx, systemd, no Docker). You run on the server as mxsn with sudo. Do not log in as root over SSH.

Source of truth (read these first, follow them exactly, do not improvise):
1. git clone https://github.com/muxsin/myhuquqpro.git ~/myhuquqpro-src (public, no credentials)
2. ~/myhuquqpro-src/knowledge-base/plans/idea/020-deployment-server.md  <- the ordered checklist, steps 2-26
3. ~/myhuquqpro-src/deploy/README.md  <- layout table, owners, modes, first deploy, database roles
4. ~/myhuquqpro-src/deploy/{env,nginx,systemd,scripts,sudoers,journald,postgres}/  <- files to install

Domain for now: staging.myhuquqpro.uz (the apex stays elsewhere until launch). The system hostname is myhuquqpro (step 2), not the domain.

Rules:
- Never print, echo, log or paste any secret (passwords, tokens, env values, private keys). Generate them with openssl straight into /etc/myhuquqpro/*.env or psql \password. If you must show me a file path that holds a secret, show the path only.
- Env files: copy each deploy/env/*.env.example to /etc/myhuquqpro/ without the .example suffix, fill it, and set the owner and mode from the README layout table. migrate.env is root:deploy 640 and holds no secret.
- SSH hardening (step 4) can lock us out. Before reloading sshd, stop and ask me to confirm that I can log in as mxsn with my key in a second terminal. sshd must keep listening on 22: the Deploy workflow connects there.
- Postgres: the database must be created with OWNER myhuquqpro_owner, and postgres must create the extensions citext, pgcrypto, pg_trgm and pg_stat_statements before any migration. Then run deploy/postgres/roles.sql as postgres. Add the pg_ident and pg_hba lines from step 10 above the generic lines, then run the step 10 checks.
- Scripts go to /usr/local/lib/myhuquqpro/ (root, 755), never under /srv.
- Run nginx -t, visudo -cf and sshd -t before every reload. Do not open any port except 22, 80 and 443.
- Deploy key (step 20): generate /root/deploy_key (sudo ssh-keygen -t ed25519 -N '') and install the public key with the forced command from deploy/README.md. Then tell me to copy the private key into GitHub secret DEPLOY_SSH_KEY myself, and give me the ssh-keyscan line for DEPLOY_KNOWN_HOSTS. After I confirm, delete the private key with shred -u.
- Wait for me on the steps you cannot do: DNS A record at eskiz.uz (step 18; check with dig before running certbot; until then nginx serves plain HTTP), the GitHub secrets and variables (step 20: NEXT_PUBLIC_SITE_URL, NEXT_PUBLIC_API_URL and NEXT_PUBLIC_SOCKET_URL all https://staging.myhuquqpro.uz, plus repository variable DEPLOY_ENABLED=true), the SSH host key fingerprint from the provider console to check DEPLOY_KNOWN_HOSTS, the Telegram bot token and chat id (step 23), the backup remote and age public key (step 24), and the uptime monitor (step 25). Ask for these together in one message, as early as possible.
- First deploy (step 21): I push or rerun the Deploy workflow. Then confirm both units are active and https://staging.myhuquqpro.uz/api/health/ready returns 200. HARD GATE: rerun roles.sql as postgres and check that \dp audit_log shows myhuquqpro=ar. Do not continue until it does.
- Seed (step 22): follow step 22 of the plan (source checkout at the released sha, npm ci --ignore-scripts, run as myhuquqpro). For the owner account, I put OWNER_EMAIL and OWNER_PASSWORD in api.env myself; then run seed/seed-owner.ts, remove both from api.env and restart myhuquqpro-api.
- Skip step 27 (load test) unless I ask.
- If anything in the docs is wrong for this server, stop and tell me. Do not invent a workaround that weakens security.

When done, report briefly: each step done or blocked, node -v, and the results of the plan's acceptance criteria (ss -tlnp, ls -l /etc/myhuquqpro, health check, \dp audit_log, the 42501 check on disabling the audit_log trigger as myhuquqpro, the backup file, and the Telegram test).
```
