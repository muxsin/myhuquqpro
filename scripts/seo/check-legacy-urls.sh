#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -lt 1 ] || [ -z "${1:-}" ]; then
  echo "Usage: $0 <base-url>" >&2
  exit 2
fi

BASE_URL="${1%/}"
CANONICAL_ORIGIN="https://myhuquqpro.uz"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

LANDING_SLUGS=(
  "huquq-milliy-sertifikat"
  "aliment-undirish-tartibi"
  "mehnat-tatili-va-mehnat-huquqi"
  "advokat-va-yuridik-maslahat"
  "qonun-va-konstitutsiya-testlari"
  "huquqiy-maqolalar-va-tahlil"
)

ICON_PATHS=(
  "/favicon.ico"
  "/favicon-48x48.png"
  "/favicon-192x192.png"
  "/apple-touch-icon.png"
  "/logo.png"
)

fail() {
  echo "FAIL: $1" >&2
  exit 1
}

fetch() {
  local path="$1"
  local hdr="$TMP_DIR/headers.txt"
  local body="$TMP_DIR/body.bin"
  local status
  status="$(curl -sS --max-time 15 -o "$body" -D "$hdr" -w '%{http_code}' "${BASE_URL}${path}")"
  printf '%s' "$status"
}

assert_no_location() {
  local path="$1"
  if grep -qi '^location:' "$TMP_DIR/headers.txt"; then
    fail "$path returned unexpected Location header"
  fi
}

echo "Checking legacy URLs against $BASE_URL"

for slug in "${LANDING_SLUGS[@]}"; do
  path="/${slug}.html"
  status="$(fetch "$path")"
  [ "$status" = "200" ] || fail "$path returned HTTP $status (expected 200)"
  assert_no_location "$path"
  expected_canonical="${CANONICAL_ORIGIN}${path}"
  node -e '
    const fs = require("node:fs");
    const html = fs.readFileSync(process.argv[1], "utf8");
    const expected = process.argv[2];
    const match = html.match(/<link\b[^>]*rel=["'\'']canonical["'\''][^>]*>/i);
    if (!match) process.exit(1);
    const href = match[0].match(/href=["'\'']([^"'\'']+)["'\'']/i)?.[1];
    if (href !== expected) {
      console.error("Canonical mismatch:", href, "!==", expected);
      process.exit(1);
    }
  ' "$TMP_DIR/body.bin" "$expected_canonical" || fail "$path missing canonical $expected_canonical"
  echo "OK: $path (200, canonical verified)"
done

status="$(fetch "/foo.html")"
[ "$status" = "404" ] || fail "/foo.html returned HTTP $status (expected 404)"
echo "OK: /foo.html (404)"

verif_path="/google257f225617b7ee27.html"
status="$(fetch "$verif_path")"
[ "$status" = "200" ] || fail "$verif_path returned HTTP $status (expected 200)"
assert_no_location "$verif_path"
cmp -s "$TMP_DIR/body.bin" "$REPO_ROOT/front/public/google257f225617b7ee27.html" \
  || fail "$verif_path body is not byte-identical to front/public/google257f225617b7ee27.html"
echo "OK: $verif_path (200, byte-identical)"

status="$(fetch "/robots.txt")"
[ "$status" = "200" ] || fail "/robots.txt returned HTTP $status (expected 200)"
node -e '
  const fs = require("node:fs");
  const txt = fs.readFileSync(process.argv[1], "utf8");
  const required = [
    "/admin",
    "/api/",
    "/profil",
    "/test/",
    "/natija",
    "/duel",
    "/ru/admin",
    "/ru/profil",
    "/ru/test/",
    "/ru/natija",
    "/ru/duel",
    "/en/admin",
    "/en/profil",
    "/en/test/",
    "/en/natija",
    "/en/duel",
  ];
  for (const path of required) {
    const re = new RegExp(`^Disallow:\\s*${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "mi");
    if (!re.test(txt)) {
      console.error("Missing Disallow line for:", path);
      process.exit(1);
    }
  }
  if (!/^Sitemap:\s*https:\/\/myhuquqpro\.uz\/sitemap\.xml\s*$/mi.test(txt)) {
    console.error("Missing Sitemap line in robots.txt");
    process.exit(1);
  }
' "$TMP_DIR/body.bin" || fail "/robots.txt failed required disallow/sitemap checks"
echo "OK: /robots.txt"

status="$(fetch "/sitemap.xml")"
[ "$status" = "200" ] || fail "/sitemap.xml returned HTTP $status (expected 200)"
node -e '
  const fs = require("node:fs");
  const xml = fs.readFileSync(process.argv[1], "utf8");
  const slugs = JSON.parse(process.argv[2]);
  if (!xml.includes("<urlset") || !xml.includes("</urlset>")) {
    console.error("Invalid sitemap XML envelope");
    process.exit(1);
  }
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  if (locs.length === 0) {
    console.error("No <loc> entries in sitemap.xml");
    process.exit(1);
  }
  for (const slug of slugs) {
    const expected = `https://myhuquqpro.uz/${slug}.html`;
    if (!locs.includes(expected)) {
      console.error("Missing landing URL in sitemap:", expected);
      process.exit(1);
    }
  }
  const forbidden = ["/admin", "/api/", "/profil", "/test/", "/natija", "/duel/", "/landing/"];
  for (const loc of locs) {
    const u = new URL(loc);
    for (const bad of forbidden) {
      if (u.pathname.includes(bad)) {
        console.error("Forbidden path in sitemap:", loc);
        process.exit(1);
      }
    }
  }
' "$TMP_DIR/body.bin" "$(printf '["%s"]' "$(IFS='","'; echo "${LANDING_SLUGS[*]}")")" \
  || fail "/sitemap.xml failed validation"
echo "OK: /sitemap.xml"

status="$(fetch "/manifest.webmanifest")"
[ "$status" = "200" ] || fail "/manifest.webmanifest returned HTTP $status (expected 200)"
node -e '
  const fs = require("node:fs");
  const data = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  if (data.start_url !== "/" || data.display !== "standalone") {
    console.error("Unexpected manifest fields:", data.start_url, data.display);
    process.exit(1);
  }
  if (!Array.isArray(data.icons) || data.icons.length === 0) {
    console.error("Manifest missing icons");
    process.exit(1);
  }
' "$TMP_DIR/body.bin" || fail "/manifest.webmanifest failed JSON checks"
echo "OK: /manifest.webmanifest"

for icon_path in "${ICON_PATHS[@]}"; do
  status="$(fetch "$icon_path")"
  [ "$status" = "200" ] || fail "$icon_path returned HTTP $status (expected 200)"
  [ -s "$TMP_DIR/body.bin" ] || fail "$icon_path returned empty body"
  echo "OK: $icon_path (200)"
done

echo "All legacy URL checks passed."
