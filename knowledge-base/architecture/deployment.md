# Deployment

One Ubuntu VPS (Contabo) ([ADR 0013](../decisions/0013-vps-deployment.md)). Runbook steps are in `deploy/README.md` (plan 019).

## Host

- PostgreSQL and Redis on localhost. nginx on 80/443, certbot for TLS.
- systemd: `myhuquqpro-api` (Node, :4000), `myhuquqpro-web` (Next standalone, :3000). Both run as an unprivileged `myhuquqpro` user.
- ufw: 22, 80, 443 only. SSH keys only, no root login, fail2ban.

## Request path

nginx: `/api/` and `/socket.io/` → :4000 (WebSocket upgrade on), everything else → :3000. Static `/_next/static/` cached 1 year. Legacy URLs redirected per `seo.md`.

## Releases

1. Push to `main` → GitHub Actions: install, typecheck, lint, test, build both projects.
2. Upload a release folder to `/srv/myhuquqpro/releases/<sha>` over SSH (forced-command deploy key).
3. Run migrations, switch `current` symlink, restart both units, check `/api/health/ready`. On failure, switch back.

## Backups

- Nightly `pg_dump -Fc` to `/srv/myhuquqpro/backups`, 14 days kept; weekly copy off the server.
- Restore tested once before launch and after any schema-heavy change.

## Monitoring

- Health checks every minute by an external uptime service; alert to the owner's Telegram.
- Logs: journald, rotated. Errors from pino at `error` level.
