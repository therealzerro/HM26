#!/usr/bin/env bash
# MKT-108 M5 stage 4 — checks on a built member web app before it is uploaded.
# Reads the folder only. Exits 1 on the first rule that fails.
#   1. No private key in any file: no service-role or secret-format key, and
#      every signed token found must be the public ("anon") one.
#   2. The noindex header file is there.
#   3. One page answers every address: index.html exists and there is no
#      404.html (Cloudflare Pages then serves index.html for /auth-callback
#      and every other address the app routes itself).
set -euo pipefail
OUT="${1:-dist-member}"
fail() { echo "✗ $1" >&2; exit 1; }

[ -f "$OUT/index.html" ] || fail "no index.html in $OUT"
[ ! -f "$OUT/404.html" ] || fail "404.html present: sign-in links to /auth-callback would not reach the app"
grep -q "X-Robots-Tag: noindex" "$OUT/_headers" 2>/dev/null || fail "noindex header missing from $OUT/_headers"

if grep -rIlE "sb_secret_[A-Za-z0-9_-]{8,}|service_role" "$OUT" >/dev/null; then
  fail "a private key marker is in the build: $(grep -rIlE "sb_secret_[A-Za-z0-9_-]{8,}|service_role" "$OUT" | head -3 | tr '\n' ' ')"
fi

# Every signed token in the output must carry the public role.
TOKENS="$(grep -rIhoE "eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}" "$OUT" | sort -u || true)"
COUNT=0
while IFS= read -r T; do
  [ -n "$T" ] || continue
  COUNT=$((COUNT + 1))
  ROLE="$(node -e 'try{const p=JSON.parse(Buffer.from(process.argv[1].split(".")[1],"base64url").toString());process.stdout.write(String(p.role??""))}catch{process.stdout.write("unreadable")}' "$T")"
  [ "$ROLE" = "anon" ] || fail "a signed token in the build is not the public key (role: ${ROLE:-none})"
done <<< "$TOKENS"

echo "✓ member build checked: no private key ($COUNT public token), noindex header, one page for every address"
