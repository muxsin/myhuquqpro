---
id: 021-server
title: Switch DNS and TLS to the VPS
status: idea
depends: [020-server, 021]
created: 2026-12-02
updated: 2026-12-02
---

# 021-server · Launch (server)

## 1. Goal

`myhuquqpro.uz` and `www.myhuquqpro.uz` resolve to the VPS with a valid certificate and no TLS gap, with a written way back to Netlify. The owner runs every step.

## 2. Spec and decisions

- Spec 10: current host is Netlify; same domain and Search Console property. Spec 11: no Cloudflare.
- DNS today (checked 2026-12-02): nameservers `ns1.eskiz.uz`, `ns2.eskiz.uz`; `myhuquqpro.uz` A `75.2.60.5`; `www` CNAME `myhuquqprouz.netlify.app.`
- ADR 0013: certbot on the VPS. Plan 021 owns the checks before and after this list.

## 3. Approach

Issue the apex certificate before the switch with a one-time DNS-01 challenge (TXT record at eskiz.uz), so HTTPS works the moment DNS moves. After the switch, re-issue with the nginx HTTP-01 plugin so renewals run on their own. Switch at a quiet hour (03:00 Asia/Tashkent) with TTL 300. Alternative not taken: switch first and run certbot after (users see a certificate error for several minutes).

## 4. Steps

Ordered checklist. Each line says who checks it.

- [ ] 1. T-3 days: export or screenshot every record of the zone at eskiz.uz (A, AAAA, CNAME, MX, TXT) into the plan 021 notes. These are the rollback values.
- [ ] 2. T-3 days: set TTL 300 on the apex A and `www` CNAME. Leave MX and TXT records untouched.
- [ ] 3. T-1 day: Google Cloud OAuth client: authorized JavaScript origins `https://myhuquqpro.uz` and `https://staging.myhuquqpro.uz`.
- [ ] 4. T-1 day: `sudo certbot certonly --manual --preferred-challenges dns -d myhuquqpro.uz -d www.myhuquqpro.uz`; add the two `_acme-challenge` TXT values at eskiz.uz; wait until `dig +short TXT _acme-challenge.myhuquqpro.uz @1.1.1.1` shows them; finish; remove the TXT records.
- [ ] 5. T-1 day: add the apex server block (`server_name myhuquqpro.uz www.myhuquqpro.uz`, cert from step 4) next to the staging block; `nginx -t`; reload. Test with `curl --resolve myhuquqpro.uz:443:<vps-ip> -I https://myhuquqpro.uz/` → 200.
- [ ] 6. T-1 day: `scripts/launch/preflight.sh` through `--resolve` passes; staging data reset done (plan 021).
- [ ] 7. T-0, 03:00: in `/etc/myhuquqpro/api.env` set `APP_URL=https://myhuquqpro.uz`; `systemctl restart myhuquqpro-api`.
- [ ] 8. T-0: at eskiz.uz set `myhuquqpro.uz` A → VPS IPv4 (add AAAA → VPS IPv6 only if nginx listens on IPv6); set `www` CNAME → `myhuquqpro.uz.`
- [ ] 9. T-0: wait until `dig +short myhuquqpro.uz` returns the VPS IP from `@1.1.1.1`, `@8.8.8.8` and `@ns1.eskiz.uz`.
- [ ] 10. T-0: `sudo certbot --nginx -d myhuquqpro.uz -d www.myhuquqpro.uz --cert-name myhuquqpro.uz` (HTTP-01, replaces the manual cert); `certbot renew --dry-run` passes.
- [ ] 11. T-0: point the uptime monitor at `https://myhuquqpro.uz/api/health/ready` and `https://myhuquqpro.uz/`.
- [ ] 12. T-0: hand over to plan 021 post-cutover checks.
- [ ] 13. T+30 days, if no rollback: TTL back to 3600; remove the staging server block, its certificate (`certbot delete --cert-name staging.myhuquqpro.uz`) and its DNS record; the owner decides on the Netlify site.

Rollback (any time in the first 30 days):

- [ ] R1. At eskiz.uz restore A `75.2.60.5` and `www` CNAME `myhuquqprouz.netlify.app.` (values from step 1); remove any AAAA added in step 8.
- [ ] R2. Check with `dig @1.1.1.1`; Netlify serves the legacy site again within about 5–10 min (TTL 300).
- [ ] R3. Pause the uptime monitor, post a short note in the Telegram channel, keep the VPS running for the fix.

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |
| DNS zone `myhuquqpro.uz` at eskiz.uz | DNS | A, AAAA, CNAME, temporary TXT |
| `/etc/nginx/sites-available/myhuquqpro.conf` | server | apex block |
| `/etc/letsencrypt/live/myhuquqpro.uz/` | server | new certificate |
| `/etc/myhuquqpro/api.env` | server | `APP_URL` |

## 6. Acceptance criteria

- [ ] `curl -sI https://myhuquqpro.uz/` returns 200 from the VPS (`server: nginx`) within 15 min of step 8
- [ ] `curl -sI http://myhuquqpro.uz/` → 301 to `https://myhuquqpro.uz/`; `https://www.myhuquqpro.uz/x` → 301 to `https://myhuquqpro.uz/x`
- [ ] No certificate error at any moment: `openssl s_client -connect <vps-ip>:443 -servername myhuquqpro.uz` shows a Let's Encrypt cert valid for both names before step 8
- [ ] `systemctl list-timers` shows the certbot timer; `certbot renew --dry-run` exits 0
- [ ] SSL Labs grade A or better for `myhuquqpro.uz`
- [ ] MX and TXT records identical to the step 1 export
- [ ] Rollback steps R1–R3 written with the real values before step 8

## 7. Risks and notes

- Netlify keeps trying to renew its certificate for the domain and will fail; harmless. Do not delete the Netlify site or remove the custom domain there for 30 days.
- If eskiz.uz cannot set TTL below 3600, plan the switch with a 1 h tail and keep Netlify serving the old site meanwhile.
- Google sign-in fails if step 3 is skipped; plan 021 smoke tests do not cover it, the owner pass does.
- docs change needed: DNS host (eskiz.uz), current Netlify records and the staging hostname are not in `deployment.md`.
