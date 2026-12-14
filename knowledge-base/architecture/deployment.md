# Deployment

One Ubuntu 24.04 VPS (Contabo) ([ADR 0013](../decisions/0013-vps-deployment.md)). Runbook steps are in `deploy/README.md` (plan 020; server steps in 020-server).

## Host

- PostgreSQL 16 and Redis on localhost. Node LTS current at setup. nginx on 80/443, certbot for TLS.
- systemd: `myhuquqpro-api` (Node, :4000), `myhuquqpro-web` (Next standalone, :3000). Both run as an unprivileged `myhuquqpro` user.
- ufw: 22, 80, 443 only. SSH keys only, no root login, fail2ban.

## Request path

nginx: `/api/` → :4000, `location /socket.io/` → :4000 (`proxy_http_version 1.1`, `Upgrade`/`Connection` headers, `proxy_read_timeout 75s`), everything else → :3000. Static `/_next/static/` cached 1 year; HTML never cached. Legacy URLs listed in [seo.md](seo.md) answer 200 at the same path, never redirected.

## DNS and hosts

- DNS host: eskiz.uz (`ns1/ns2.eskiz.uz`). Before launch: apex A `75.2.60.5` (Netlify), `www` CNAME `myhuquqprouz.netlify.app`.
- Staging: `staging.myhuquqpro.uz` (A record to the VPS). Production: apex, `www` → 301 apex.

## Env

- API: [backend.md](backend.md). Secrets in `/etc/myhuquqpro/{api,web,ops}.env`; `migrate.env` (no secret) for migrations.
- Front runtime: `API_INTERNAL_URL` (also used by `next.config.ts` `/api/*` rewrite), `REVALIDATE_SECRET`. Front build-time (GitHub variables): `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SOCKET_URL`, `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`.

## Releases

1. Push to `main` → `deploy.yml` calls `ci.yml` (checks, plus `deploy-configs`: `nginx -t`, `systemd-analyze verify`, shellcheck, `deploy/tests`).
2. Only when the production environment variable `DEPLOY_ENABLED` is `true`: build on `ubuntu-24.04` and upload to `/srv/myhuquqpro/releases/<sha>` over SSH (forced-command deploy key).
3. Run migrations as `myhuquqpro_owner` with `/etc/myhuquqpro/migrate.env` (ADR 0018), switch `current` symlink, restart both units, check `/api/health/ready`. On failure, switch back.
4. ISR cache lives in `/srv/myhuquqpro/shared/next-cache/<sha>`, linked as the release's `.next/cache`; removed with the release.

## Backups

- Nightly `pg_dump -Fc`, run as `postgres` over peer auth (no password), to `/srv/myhuquqpro/backups`, 14 days kept.
- Weekly off-server copy: encrypted with an `age` key held only by the owner, uploaded to an rclone remote (pending Q24).
- Restore tested once before launch and after any schema-heavy change.

## Monitoring

- Health checks every minute by an external uptime service; alert to the owner's Telegram.
- Logs: journald, rotated. Errors from pino at `error` level.
