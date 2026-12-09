#!/usr/bin/env bash
set -euo pipefail

TARGET_URL="${1:-https://www.muxsinjon.uz/dev}"
ALLOWED_ORIGIN="${2:-https://myhuquqpro.uz}"

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

HEADERS_FILE="$TMP_DIR/headers.txt"
if ! EFFECTIVE_URL="$(curl -sS -I -L --max-time 15 -o "$HEADERS_FILE" -w '%{url_effective}' "$TARGET_URL")"; then
  echo "FAIL: Could not fetch headers from $TARGET_URL" >&2
  exit 1
fi

node -e '
const fs = require("node:fs");

const headersFile = process.argv[1];
const targetUrl = process.argv[2];
const allowedOrigin = process.argv[3];
const effectiveUrl = process.argv[4];
const targetOrigin = new URL(targetUrl).origin;
const effectiveOrigin = new URL(effectiveUrl).origin;
if (effectiveOrigin !== targetOrigin) {
  console.error("FAIL: Redirected to different origin:", effectiveOrigin, "(expected", targetOrigin + ")");
  process.exit(1);
}
const raw = fs.readFileSync(headersFile, "utf8").replace(/\r\n/g, "\n");
const blocks = raw.split(/\n\n+/).map((b) => b.trim()).filter(Boolean);

if (blocks.length === 0) {
  console.error("FAIL: Empty HTTP response headers from", targetUrl);
  process.exit(1);
}

const finalBlock = blocks[blocks.length - 1];
const lines = finalBlock.split("\n");
const statusLine = lines[0] ?? "";
const statusMatch = statusLine.match(/^HTTP\/\S+\s+(\d{3})/);
if (!statusMatch) {
  console.error("FAIL: Unrecognized HTTP status line:", statusLine);
  process.exit(1);
}
const statusCode = Number(statusMatch[1]);
if (statusCode !== 200) {
  console.error("FAIL: Expected HTTP 200 from", targetUrl, "got", statusCode);
  process.exit(1);
}

const xfoHeaders = [];
const cspHeaders = [];
for (const line of lines.slice(1)) {
  const idx = line.indexOf(":");
  if (idx === -1) continue;
  const name = line.slice(0, idx).trim().toLowerCase();
  const value = line.slice(idx + 1).trim();
  if (name === "x-frame-options") {
    xfoHeaders.push(value);
  } else if (name === "content-security-policy") {
    cspHeaders.push(value);
  }
}

if (xfoHeaders.length > 0) {
  console.error("FAIL: X-Frame-Options header present:", xfoHeaders.join(", "));
  process.exit(1);
}

function originMatchesSource(origin, sourceToken) {
  const token = sourceToken.toLowerCase();
  if (token === "*" || token === "https:") return true;
  if (token === "\x27none\x27" || token === "\x27self\x27") return false;

  const parsedOrigin = new URL(origin);
  if (token === parsedOrigin.origin.toLowerCase()) return true;
  if (token === parsedOrigin.host.toLowerCase()) return true;

  const wildcardMatch = token.match(/^(?:https:\/\/)?\*\.([^/:]+)(?::(\d+))?$/);
  if (wildcardMatch) {
    const baseDomain = wildcardMatch[1];
    const port = wildcardMatch[2];
    if (port && (parsedOrigin.port || "443") !== port) return false;
    return parsedOrigin.hostname.toLowerCase().endsWith("." + baseDomain);
  }
  return false;
}

for (const csp of cspHeaders) {
  const directives = csp.split(";").map((d) => d.trim()).filter(Boolean);
  for (const directive of directives) {
    const parts = directive.split(/\s+/);
    if ((parts[0] ?? "").toLowerCase() !== "frame-ancestors") continue;
    const sources = parts.slice(1);
    const allowed = sources.some((src) => originMatchesSource(allowedOrigin, src));
    if (!allowed) {
      console.error(
        "FAIL: CSP frame-ancestors excludes",
        allowedOrigin,
        "->",
        directive,
      );
      process.exit(1);
    }
  }
}

console.log(`OK: ${targetUrl} allows framing by ${allowedOrigin} (HTTP ${statusCode})`);
' "$HEADERS_FILE" "$TARGET_URL" "$ALLOWED_ORIGIN" "$EFFECTIVE_URL"
