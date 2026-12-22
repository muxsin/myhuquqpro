---
id: 025
title: Stop one client from starving server rendering
status: inprogress
depends: [024]
created: 2026-12-22
updated: 2026-12-22
---

# 025 · Rate limits for server rendering

## 1. Goal

One client can no longer use up the API limit that all server-rendered pages share, and page requests have their own per-IP limit in nginx.

## 2. Findings (read in the code)

- The global limiter (`backend/src/app.ts`) keys by `req.ip`, 120/min. `serverFetch` sends no client IP, so all SSR is `127.0.0.1`. The release health check (`deploy/scripts/lib.sh`) uses the same bucket.
- Next stores a fetch only on status 200, so every random slug (404) and every 429 is a new API call. Pages already in the Data Cache keep working; uncached pages, failed refreshes and the first minutes after a release break.
- The Data Cache key contains every request header except `traceparent` and `tracestate`.
- The certificate page already forwards `X-Forwarded-For` with `no-store`, so its 30/min limit is per visitor. No change there.
- The Next `/api/*` rewrite ignores case: public `/API/topics` goes nginx `/` → Next → API. Next keeps the `X-Forwarded-For` set by nginx on it.
- `/_next/image?url=/api/...` makes Next call the API with empty headers. The app optimizes no local images.
- Production has `TRUST_PROXY=1` in the template and the API listens on `127.0.0.1`.

## 3. Approach

Two independent layers, no new env var, no new service.

1. **API: separate SSR bucket (option b, loopback).** A request is SSR when all are true: `TRUST_PROXY > 0`, method GET or HEAD, socket address is loopback, no `X-Forwarded-For` header. It uses key `ssr` with 12 000/min. Everything else stays per IP at `RATE_LIMIT_PER_MINUTE`. Only the global limiter changes; route limiters stay as they are.
2. **nginx: per-IP `limit_req` on `location /` (option c),** with separate zones for pages and prefetches.

Why a public client cannot enter the SSR bucket:

- ufw and `API_HOST` leave nginx and Next as the only ways in. nginx always sets `X-Forwarded-For`, and a client cannot remove it. A forged value makes the request public, never SSR.
- `/API/...` keeps the header, so it is limited per IP. `/_next/image` is closed with `localPatterns: []`.
- If a future nginx location forgets the header, the 12 000 cap still applies.

Rejected:

- (a) Forward the client IP from SSR: safe from spoofing, but the header becomes part of the cache key, so the Data Cache splits per visitor. It would also put a whole carrier NAT into one 120/min bucket.
- (b) with a shared secret: needs an env edit, or reuse of `REVALIDATE_SECRET` for a second purpose; adds nothing over loopback here.
- (c) alone: 10 r/s per IP is still more than 120/min, so the API bucket would still drain.
- No limit at all for SSR: same code size, no backstop.
- Allowing crawlers by user agent: anyone can send it.

## 4. Values

| Limit | Value | Where |
| --- | --- | --- |
| API per IP | 120/min, unchanged | `RATE_LIMIT_PER_MINUTE` |
| API, all SSR | 12 000/min, key `ssr` | `SSR_RATE_LIMIT_PER_MINUTE`, `SSR_RATE_LIMIT_KEY` in `constants.ts` |
| Pages per IP | 10 r/s, burst 200, `nodelay` | zone `myhuquqpro_pages:10m` |
| Prefetches per IP | 20 r/s, burst 200, `nodelay` | zone `myhuquqpro_prefetch:10m` |
| Status over the limit | 429 | `limit_req_status` |

- 10 r/s carries about 300 people behind one NAT address, each opening a page every 30 s. Burst 200 covers a class opening the site together.
- Prefetches have their own zone, so they cannot use up page requests. A rejected prefetch is silent; the click loads the page. An admin page (about 15) fits 13 times in the burst.
- One IP reaches at most 30 r/s = 1 800/min, about 15% of the SSR bucket at one API call per page.
- Crawlers stay far below 10 r/s, and 429 tells them to slow down. `robots.txt` is exempt.
- IPv6 is keyed by /64, because one client owns a whole /64.

## 5. nginx

New `deploy/nginx/conf.d/myhuquqpro-limits.conf` (http context):

```nginx
map $remote_addr $myhuquqpro_client {
    default $binary_remote_addr;
    "~^(?<myhuquqpro_net>[0-9a-f]+:[0-9a-f]+:[0-9a-f]+:[0-9a-f]+):" $myhuquqpro_net;
    "~^(?<myhuquqpro_short>[0-9a-f]+(?::[0-9a-f]+){0,2})::" $myhuquqpro_short;
}
map $http_next_router_prefetch $myhuquqpro_page_key {
    default "";
    ""      $myhuquqpro_client;
}
map $http_next_router_prefetch $myhuquqpro_prefetch_key {
    default $myhuquqpro_client;
    ""      "";
}
limit_req_zone $myhuquqpro_page_key zone=myhuquqpro_pages:10m rate=10r/s;
limit_req_zone $myhuquqpro_prefetch_key zone=myhuquqpro_prefetch:10m rate=20r/s;
```

The asset location proxies the matched name (`$1`), not the raw path, so an encoded path cannot reach a page without a limit. An empty key is not counted, so each request is in exactly one zone. A faked prefetch header only moves the request to the other zone.

Apex 443 server in `myhuquqpro.conf`:

```nginx
location ~ ^/(logo\.png|favicon\.ico|favicon-48x48\.png|favicon-192x192\.png|apple-touch-icon\.png|manifest\.webmanifest|robots\.txt)$ {
    include snippets/myhuquqpro-proxy.conf;
    proxy_pass http://myhuquqpro_web/$1;
}

location / {
    limit_req zone=myhuquqpro_pages burst=200 nodelay;
    limit_req zone=myhuquqpro_prefetch burst=200 nodelay;
    limit_req_status 429;
    limit_req_log_level warn;
    include snippets/myhuquqpro-proxy.conf;
    proxy_pass http://myhuquqpro_web;
}
```

`snippets/proxy.conf` and `location /socket.io/`: `X-Forwarded-For $remote_addr` instead of `$proxy_add_x_forwarded_for`, so a client value is overwritten. `/_next/static/` and `/uploads/` have their own locations and stay unlimited.

## 6. Steps

- [x] Backend (`core-developer`): `fix: give server rendering its own rate limit bucket`
- [x] Front (`ui-developer`): `fix: block local urls in the image optimizer`
- [x] nginx (main session): `fix: limit page requests per ip in nginx`
- [ ] Docs, then rollout (section 9)

## 7. Files

| File | Owner | Change |
| --- | --- | --- |
| `backend/src/core/config/constants.ts` | core-developer | two SSR constants |
| `backend/src/core/http/ssr-request.ts` + test | core-developer | `isSsrRequest(req, trustProxy)` |
| `backend/src/core/http/rate-limit.ts` | core-developer | `limit` also accepts `(req) => number` |
| `backend/src/app.ts`, `app.test.ts` | core-developer | limit and key by request class; public key `ip:` + `ipKeyGenerator(req.ip)` |
| `front/next.config.ts` | ui-developer | `images.localPatterns: []` |
| `front/src/shared/api/http-client.test.ts` | ui-developer | cached `serverFetch` sends only `Accept` and `Accept-Language` |
| `deploy/nginx/*`, `deploy/README.md` | main session | section 5, install line for `conf.d`, live staging block copied in |
| `architecture/{security,deployment}.md`, codebase map, ROADMAP, plan 024 | main session | the SSR rule, limits, new files |

`front/app/sitemap.ts` does not change: its good responses are cached for 1 h, and hits are now limited per IP.

## 8. Tests

Backend, `TRUST_PROXY=1`, `RATE_LIMIT_PER_MINUTE=2`:

- [x] No `X-Forwarded-For` from loopback: more than 2 requests pass, policy header shows `q=12000`
- [x] SSR bucket used up (counter preset to 11 999): 429 for SSR, public IPs still pass
- [x] One public IP over its limit gets 429; SSR and a second IP still get 200
- [x] Spoofing: `X-Forwarded-For` of `127.0.0.1`, `::1`, empty, garbage, and `<random>, <real ip>` never uses the `ssr` key; changing the left value does not give a new bucket
- [x] POST from loopback without the header is not SSR; a non-loopback socket is not SSR
- [x] `TRUST_PROXY=0`: behaviour unchanged; certificate and auth limits unchanged

Front: the header test above; on a production build `/_next/image?url=%2Fapi%2Ftopics&w=640&q=75` returns 400 and makes no API call; video thumbnails behave as before.

## 9. Rollout

The two parts work in either order. New app with old nginx: the header is already set. New nginx with old app: pages are limited, the old API bucket stays.

1. Before the app, without sudo: read the live nginx files. Every `proxy_pass` to :4000 or :3000, including the staging block, must set `X-Forwarded-For`. Fix nginx first if one does not. Check that DNS returns the VPS address, not a proxy.
2. App: push to `main`; the normal release needs no sudo.
3. nginx, **needs the owner's sudo password**: back up the live site file and snippet outside `sites-enabled`. Copy the live file, apply only the section 5 edits, and show the owner the diff. The staging port-80 block must remain. Install the three files, then `nginx -t && systemctl reload nginx`.
4. Live checks (section 10), then watch the nginx error log for `limiting requests` for a day. If real visitors appear, raise the burst first.

Rollback, each part alone: app with `rollback.sh`; nginx by restoring the two backups, removing the `conf.d` file, `nginx -t`, reload.

## 10. Acceptance criteria

- [ ] `scripts/gate.sh changed` passes; `code-reviewer` SHIP · `security-reviewer` SECURE
- [ ] On the server, `curl -sI http://127.0.0.1:4000/api/topics` shows `q=12000`
- [ ] Public `/api/topics` shows `q=120`, also with a forged `X-Forwarded-For`; the remaining count keeps falling when the forged value changes
- [ ] 400 parallel random `/maqolalar/<slug>` from one client: about 200 answers are 404, the rest 429, no 5xx; meanwhile an uncached valid page loads from a second network
- [ ] Prefetch requests over their limit do not cause 429 on pages from the same IP
- [ ] Opening all public and admin pages in a browser at normal speed gives no 429
- [ ] `robots.txt`, `/sitemap.xml` (with article URLs) and `/_next/static/` return 200; a live duel still connects
- [ ] `nginx -t` passes on 1.24 (config tested 2026-12-22 in a throwaway instance on the server: 201 of 400 pass, rest 429, other IPs and `robots.txt` unaffected); the repo and live site files match

## 11. Risks and notes

- Many IPs together can still overload Next; that needs an edge service (Cloudflare is a future idea, spec 11). The server already has `conf.d/cloudflare-realip.conf` (not in the repo), so `$remote_addr` stays the visitor if Cloudflare proxying is turned on.
- nginx answers 429 with its default English page. Accepted: normal use does not reach it.
- k6 page runs from one machine against a host with these limits will get 429.
- **Open question (owner).** Browser API calls stay at 120/min per IP, so a class or a mobile NAT taking tests together can hit it. Recommended: `RATE_LIMIT_PER_MINUTE=600` in the live `api.env`, in the same sudo session. Login, answers, search, certificates and codes keep their own limits.
