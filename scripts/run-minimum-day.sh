#!/usr/bin/env bash
# MKT-97 (Ledger rulings R12 / R27, 2026-12-12) — THE MINIMUM DAY.
#
# Builds three things and only three:
#   1. the framed Pro brief image      → Pro group
#   2. the framed Free brief image     → Free group
#   3. the Free All-Day reel           → Free group + Page
#
#   npm run reel:minimum                      # on the codespace (dev server up)
#   npm run reel:minimum -- --skip-preflight  # operator-stated only
#   npm run reel:minimum -- --briefs-only     # the two images, no reel
#
# OPERATOR-TRIGGERED ONLY (OPS-01): started by this command or by the
# "Minimum day" button in Admin → Reels (reel-run → the reel-daily workflow
# with mode=minimum). Nothing schedules it and nothing here posts.
#
# Each piece is independent: one failing never stops the next. The outcome of
# every piece lands in app_config.minimum_day_last, which the Admin card shows.
# A reel that is already marked posted today is left alone — rebuilding it
# would clear its posted mark.
set -u
cd "$(dirname "$0")/.."

SKIP_PREFLIGHT=0
BRIEFS_ONLY=0
for ARG in "$@"; do
  case "$ARG" in
    --skip-preflight) SKIP_PREFLIGHT=1 ;;
    --briefs-only)    BRIEFS_ONLY=1 ;;
    *) echo "ABORT: unknown argument '$ARG' (known: --skip-preflight --briefs-only)" >&2; exit 1 ;;
  esac
done

if ! curl -sf -o /dev/null --max-time 5 http://localhost:8081/; then
  echo "ABORT: dev server not reachable on :8081 — start npm run start-tunnel first." >&2
  exit 1
fi
if [ "$SKIP_PREFLIGHT" = 1 ]; then
  echo "⚠ preflight SKIPPED by --skip-preflight (operator-stated)."
else
  npx tsx scripts/reel-preflight.ts || { echo "ABORT: preflight failed — nothing built. See the lines above." >&2; exit 2; }
fi
bash scripts/ensure-swap.sh 2>/dev/null || true

TODAY_ET="$(TZ=America/New_York date +%Y-%m-%d)"
TODAY_STAMP="$(TZ=America/New_York date +%Y%m%d)"
BRIEF_DIR="$(mktemp -d)"
OUTCOMES=()
note() { OUTCOMES+=("$1|$2|$3"); echo "--- outcome: $1 → $2${3:+ ($3)}"; }
echo "=== minimum day $TODAY_ET ==="

# ── 1 + 2: the two brief images (one browser session, the app's own exporter) ──
echo "=== briefs ==="
npx tsx scripts/render-social-brief.ts "$BRIEF_DIR" --tiers=pro_framed,free_framed
for PAIR in "pro_brief:pro_framed" "free_brief:free_framed"; do
  ITEM="${PAIR%%:*}"; TIER="${PAIR##*:}"
  if [ -s "$BRIEF_DIR/hm-brief-$TIER-$TODAY_ET.png" ]; then
    note "$ITEM" built ""
  else
    note "$ITEM" failed "the app refused or could not render it — see the lines above"
  fi
done

# ── 3: the Free All-Day reel (full body render → free cut only → publish free only) ──
if [ "$BRIEFS_ONLY" = 1 ]; then
  note allday_free skipped "--briefs-only"
else
  echo "=== Free All-Day reel ==="
  npx tsx scripts/minimum-day-publish.ts posted allday_free
  POSTED=$?
  if [ "$POSTED" = 0 ]; then
    note allday_free skipped "today's Free All-Day reel is already marked posted — left as it is"
  elif [ "$POSTED" != 3 ]; then
    note allday_free failed "could not read the reel list (exit $POSTED) — not built, to be safe"
  elif npx tsx scripts/render-allday-body.ts \
      && npx tsx scripts/assemble-allday-reels.ts --variant=free \
      && [ -f "assets/marketing/allday_reels/allday_free_${TODAY_STAMP}.mp4" ] \
      && npx tsx scripts/publish-reels.ts allday --variant=free; then
    note allday_free built ""
  else
    note allday_free failed "render, assembly or publish failed — see the lines above"
  fi
fi

echo "=== MINIMUM DAY SUMMARY ==="
for O in "${OUTCOMES[@]}"; do
  IFS='|' read -r K ST WHY <<<"$O"
  printf '  %-12s %-8s %s\n' "$K" "$ST" "$WHY"
done
printf '%s\n' "${OUTCOMES[@]}" | npx tsx scripts/minimum-day-publish.ts publish "$BRIEF_DIR"
RC=$?
rm -rf "$BRIEF_DIR"
for O in "${OUTCOMES[@]}"; do
  case "$O" in *"|failed|"*) RC=1 ;; esac
done
npx tsx scripts/request-site-build.ts "minimum day" || true   # MKT-107 R3, best effort
[ "$RC" = 0 ] && echo "=== minimum day done ===" || echo "=== minimum day finished WITH FAILURES — see the summary ==="
exit "$RC"
