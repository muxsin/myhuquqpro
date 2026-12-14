# VPS agent prompt

Paste the block below into an AI agent running on the fresh VPS as root.

```text
You are setting up a fresh Ubuntu 24.04 VPS for MyHuquqPro (Next.js + Express + Postgres 16 + Redis + nginx, systemd, no Docker). You run as root on the server.

Source of truth (read these first, follow them exactly, do not improvise):
1. git clone https://github.com/muxsin/myhuquqpro.git /root/myhuquqpro-src
2. /root/myhuquqpro-src/knowledge-base/plans/idea/020-deployment-server.md  <- the ordered checklist, steps 2-26
3. /root/myhuquqpro-src/deploy/README.md  <- layout table, owners, modes, first deploy, database roles
4. /root/myhuquqpro-src/deploy/{env,nginx,systemd,scripts,sudoers,journald,postgres}/  <- files to install

Hostname for now: staging.myhuquqpro.uz (the apex stays elsewhere until launch).

Rules:
- Never print, echo, log or paste any secret (passwords, tokens, env values, private keys). Generate them with openssl straight into /etc/myhuquqpro/*.env or psql \password. If you must show me a file path that holds a secret, show the path only.
- Env files: copy each deploy/env/*.env.example to /etc/myhuquqpro/ without the .example suffix, fill it, and set the owner and mode from the README layout table. migrate.env is root:deploy 640 and holds no secret.
- SSH hardening (step 4) can lock us out. Before reloading sshd, stop and ask me to confirm that I can log in as muxsinjon with my key in a second terminal. Ask me for my ed25519 public key at step 3.
- Postgres: the database must be created with OWNER myhuquqpro_owner, and postgres must create the extensions citext, pgcrypto, pg_trgm and pg_stat_statements before any migration. Then run deploy/postgres/roles.sql as postgres. Add the pg_ident and pg_hba lines from step 10 above the generic lines, then run the step 10 checks.
- Scripts go to /usr/local/lib/myhuquqpro/ (root, 755), never under /srv.
- Run nginx -t, visudo -cf and sshd -t before every reload. Do not open any port except 22, 80 and 443.
- Deploy key (step 20): generate /root/deploy_key with ssh-keygen -t ed25519 -N '' and install the public key with the forced command from deploy/README.md. Then tell me to copy the private key into GitHub secret DEPLOY_SSH_KEY myself, and give me the ssh-keyscan line for DEPLOY_KNOWN_HOSTS. After I confirm, delete the private key with shred -u.
- Wait for me on the steps you cannot do: DNS A record at eskiz.uz (step 18; check with dig before running certbot), the GitHub secrets and variables (step 20, plus repository variable DEPLOY_ENABLED=true), the Telegram bot token and chat id (step 23), and the backup remote and age public key (step 24). Ask for these together in one message, as early as possible.
- First deploy (step 21): I push or rerun the Deploy workflow. Then confirm both units are active and https://staging.myhuquqpro.uz/api/health/ready returns 200. HARD GATE: rerun roles.sql as postgres and check that \dp audit_log shows myhuquqpro=ar. Do not continue until it does.
- Seed (step 22): the release ships no seeds or tsx. Use the source checkout: cd /root/myhuquqpro-src/backend && git pull && npm ci, then node --env-file=/etc/myhuquqpro/api.env node_modules/.bin/tsx seed/seed-content.ts. For the owner account, put OWNER_EMAIL and OWNER_PASSWORD (from me) in api.env, run seed/seed-owner.ts the same way, then remove both from api.env and restart myhuquqpro-api.
- Skip step 27 (load test) unless I ask.
- If anything in the docs is wrong for this server, stop and tell me. Do not invent a workaround that weakens security.

When done, report briefly: each step done or blocked, node -v, and the results of the plan's acceptance criteria (ss -tlnp, ls -l /etc/myhuquqpro, health check, \dp audit_log, the 42501 check on disabling the audit_log trigger as myhuquqpro, the backup file, and the Telegram test).
```
