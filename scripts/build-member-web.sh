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

# CONTENT-LEDGER-1 part B: the Pro room captions' short addresses, a year of them (this build is made rarely).
npx tsx -e "import { redirectLines } from './lib/social/postLink'; process.stdout.write(redirectLines({ today: new Date().toISOString().slice(0, 10), back: 60, ahead: 304, pro: true, to: '/' }).join('\n') + '\n')" > "$OUT/_redirects"

# P3 3.4: the home-screen icon, from assets/app-icon.png resized (assets/member/icon-*.png). Icons are fetched by the
# browser only when a member adds the app to a home screen; they are not page pictures.
cp assets/member/icon-180.png assets/member/icon-192.png assets/member/icon-512.png "$OUT/"
# robots.txt of our own: without it the host answers that address with the app's page (found 2026-12-16). The header above keeps it out of search.
printf 'User-agent: *\nAllow: /\n' > "$OUT/robots.txt"
cat > "$OUT/manifest.webmanifest" <<'M'
{"name":"HitMaster ZK6","short_name":"HitMaster","start_url":"/home","display":"standalone","background_color":"#0A0A0F","theme_color":"#0A0A0F","icons":[{"src":"/icon-192.png","sizes":"192x192","type":"image/png"},{"src":"/icon-512.png","sizes":"512x512","type":"image/png"}]}
M
for PAGE in $(find "$OUT" -name '*.html'); do
  sed -i 's#</head>#<link rel="apple-touch-icon" href="/icon-180.png"><link rel="manifest" href="/manifest.webmanifest"><meta name="theme-color" content="\#0A0A0F"></head>#' "$PAGE"
done

# SPEED-01 step A: the first view is in the page itself, so it can be read before the script arrives.
npx tsx scripts/member-first-view.ts "$OUT"

# Stop the build if an operator screen reached the bundle.
BUNDLE="$(ls "$OUT"/_expo/static/js/web/entry-*.js | head -1)"
# P0.4: names only an operator file carries (function names, the ops-key header and its storage key). The build also
# stops earlier, in metro.config.js, if any operator FILE is imported, whatever it holds.
for MARK in "Daily Workflow" "Publish site" "Correct a result" "Minimum Pro day" "admin_ops_key" "functions/v1/admin-ops" "functions/v1/subscriber-admin" "functions/v1/pro-admin" "functions/v1/reel-run" "functions/v1/site-publish"; do
  if grep -q "$MARK" "$BUNDLE"; then echo "✗ operator screen text in the member bundle: $MARK" >&2; exit 1; fi
done
# WEB-2 section 3 (h): made-up rows live only in the picture tools (scripts/member-sample.ts). Stop if any reached the app.
for MARK in "SAMPLE_TRIPLE" '"681","274","905","338","160","729"'; do
  if grep -rqF "$MARK" "$OUT/_expo/static/js"; then echo "✗ sample rows in the member build: $MARK" >&2; exit 1; fi
done
echo "✓ member build in $OUT ($(du -h "$BUNDLE" | cut -f1) script), noindex header written, no operator screen and no sample row found"
