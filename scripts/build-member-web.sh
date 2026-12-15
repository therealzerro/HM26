#!/usr/bin/env bash
# MKT-108 M5 — build the member web app (app.hitmasterzk.com) into dist-member/.
# Signed-in members only; operator routes are left out by metro.config.js.
# Builds only. Nothing is uploaded from here.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="${1:-dist-member}"
EXPO_PUBLIC_WEB_MEMBER=1 npx expo export -p web --clear --output-dir "$OUT"

# The whole host stays out of search (Ledger M5 ruling). Cloudflare Pages reads _headers.
cat > "$OUT/_headers" <<'H'
/*
  X-Robots-Tag: noindex, nofollow
  Referrer-Policy: same-origin
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
H

# Stop the build if an operator screen reached the bundle.
BUNDLE="$(ls "$OUT"/_expo/static/js/web/entry-*.js | head -1)"
# P0.4: names only an operator file carries (function names, the ops-key header and its storage key). The build also
# stops earlier, in metro.config.js, if any operator FILE is imported, whatever it holds.
for MARK in "Daily Workflow" "Publish site" "Correct a result" "Minimum Pro day" "admin_ops_key" "functions/v1/admin-ops" "functions/v1/subscriber-admin" "functions/v1/pro-admin" "functions/v1/reel-run" "functions/v1/site-publish"; do
  if grep -q "$MARK" "$BUNDLE"; then echo "✗ operator screen text in the member bundle: $MARK" >&2; exit 1; fi
done
echo "✓ member build in $OUT ($(du -h "$BUNDLE" | cut -f1) script), noindex header written, no operator screen found"
