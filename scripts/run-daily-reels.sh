#!/usr/bin/env bash
# Daily reel run, DETACHED — survives terminal disconnects and the death of
# whatever session launched it. The pipelines run on the codespace VM either
# way; this removes the last tether (the launching shell).
#
#   npm run reel:daily              # verify → allday → midday → evening → record
#   npm run reel:daily -- --from=midday   # resume after a partial run
#   npm run reel:daily -- --skip-preflight         # bypass the OPS-07 data gate (operator-stated)
#   npm run reel:daily -- --allow-all-matched      # let record_public render a 30-of-30 strip (operator-stated)
#   tail -f "$(ls -t ~/.hm26_reel_runs/*.log | head -1)"   # watch it
#
# Each kind publishes as it completes (upsert per (reel_date, kind)), so a
# failure mid-list loses nothing already registered — re-run with --from=.
# This is operator-TRIGGERED, never scheduled (OPS-01: the Daily Workflow
# click is the only automation trigger in this system).
#
# OPS-07 (2026-10-09): before detaching, scripts/reel-preflight.ts must PASS —
# D−1 ledger has both sessions at a same-weekday-sane count, D−1 is graded on
# all three scopes, D's three boards are live. This is the gate reel:daily
# never had (OPS-05: the 9/26 midday gap ran half a day through verify).
set -u

# MKT-79: `record` (record_public, the 30-day track record reel) runs LAST —
# purely additive: if it aborts, everything before it has already published.
ORDER=(verify allday midday evening record)
# CONSOLE-REELS-1 B: the GitHub runner sets these three; on the operator's machine they are unset and nothing changes.
#   HM26_REEL_LANES="midday evening"  only these   HM26_ASSEMBLE_ONLY=1  no Pro Brief, no site build   HM26_OUTCOMES_FILE  one line per reel
if [ -n "${HM26_REEL_LANES:-}" ]; then
  read -ra LANES_ASKED <<<"$HM26_REEL_LANES"
  # REEL-MIDDAY-1: the same-day Midday match reel is a run of its own. It is never part of the daily order and never mixed with it.
  [ "$HM26_REEL_LANES" = verify_midday ] && ORDER=(verify_midday)
  for L in "${LANES_ASKED[@]}"; do [[ " ${ORDER[*]} " == *" $L "* ]] || { echo "ABORT: unknown lane" >&2; exit 1; }; done
  ORDER=("${LANES_ASKED[@]}")
fi
FROM=""
SKIP_PREFLIGHT=0
ALLOW_ALL_MATCHED=0
for ARG in "$@"; do
  case "$ARG" in
    --from=*)            FROM="${ARG#--from=}" ;;
    --skip-preflight)    SKIP_PREFLIGHT=1 ;;
    --allow-all-matched) ALLOW_ALL_MATCHED=1 ;;
    "")                  ;;   # npm passes an empty arg for the bare form
    *) echo "ABORT: unknown argument '$ARG' (known: --from=<kind> --skip-preflight --allow-all-matched)" >&2; exit 1 ;;
  esac
done
if [ -n "$FROM" ]; then
  KNOWN=0; for K in "${ORDER[@]}"; do [ "$K" = "$FROM" ] && KNOWN=1; done
  [ "$KNOWN" = 1 ] || { echo "ABORT: --from=$FROM is not a kind (${ORDER[*]})" >&2; exit 1; }
fi

LOGDIR="$HOME/.hm26_reel_runs"
mkdir -p "$LOGDIR"
STAMP="$(date +%Y%m%d_%H%M%S)"
LOG="$LOGDIR/reels_$STAMP.log"

# Not already detached? Gate, then re-exec ourselves under setsid+nohup and return.
if [ -z "${HM26_REELS_DETACHED:-}" ]; then
  cd "$(dirname "$0")/.."
  if ! curl -sf -o /dev/null --max-time 5 http://localhost:8081/; then
    echo "ABORT: dev server not reachable on :8081 — start npm run start-tunnel first." >&2
    exit 1
  fi
  if [ "$SKIP_PREFLIGHT" = 1 ]; then
    echo "⚠ preflight SKIPPED by --skip-preflight (operator-stated) — verify / allday_public / record_public may under-count if D−1 is incomplete."
  else
    npx tsx scripts/reel-preflight.ts || { echo "ABORT: preflight failed — nothing launched. See the lines above." >&2; exit 2; }
  fi
  # MKT-94 (2026-12-12): the long assembly encodes need ~2.5 GB and die on this
  # 8 GB box without swap. The dev server's start script normally creates it;
  # make sure here too (idempotent, never fatal).
  bash scripts/ensure-swap.sh || true
  HM26_REELS_DETACHED=1 setsid nohup "$0" "$@" >>"$LOG" 2>&1 < /dev/null &
  echo "Detached reel run started (PID $!) — survives disconnects."
  echo "Log: $LOG"
  echo "Watch: tail -f $LOG"
  exit 0
fi

cd "$(dirname "$0")/.."
FLAGS=""
[ "$SKIP_PREFLIGHT" = 1 ] && FLAGS="$FLAGS · preflight skipped"
[ "$ALLOW_ALL_MATCHED" = 1 ] && FLAGS="$FLAGS · record --allow-all-matched"
echo "=== daily reel run $STAMP (from=${FROM:-verify}$FLAGS) ==="

# ── MKT-94 (Ledger ruling 2026-12-12) — RUN HARDENING ───────────────────────
# Three rules, all learned from the 10/24 run (BUG-189: a tier-1 abort in the
# PUBLIC All-Day render took allday_pro + allday_free down with it and then
# stopped midday and evening):
#   1. GROUP CUTS FIRST. Each kind renders, assembles and PUBLISHES its Pro /
#      Free cuts before the public (redacted, tier-1 linted) cut is touched.
#   2. THE PUBLIC CUT IS ISOLATED. It runs last in its kind; a failure is
#      logged as SKIPPED and is never fatal.
#   3. ONE FAILED KIND NEVER STOPS THE NEXT. The loop always runs to the end;
#      the exit code reports failures after everything else has had its turn.
# Every outcome lands in the RUN SUMMARY at the bottom of the log and in
# app_config.reel_last_run_summary, which Admin → Reels shows as a banner.
TODAY_ET="$(TZ=America/New_York date +%Y%m%d)"
YDAY_ET="$(TZ=America/New_York date -d 'yesterday' +%Y%m%d)"
OUTCOMES=()   # "<reel kind>|built|skipped|failed|<why>"
note() { OUTCOMES+=("$1|$2|$3"); echo "--- outcome: $1 → $2${3:+ ($3)}"; }
FAILED=0

run_verify() {
  # Group verify: render → assemble → publish (public left out).
  npx tsx scripts/render-verification-reel.ts \
    && npx tsx scripts/assemble-verification-reel.ts \
    && npx tsx scripts/publish-reels.ts verify --skip-variant=public
  local RC=$?
  if [ "$RC" -ne 0 ]; then
    # verify legitimately aborts on a zero-match day (never post a no-match verify).
    note verify skipped "exit $RC — zero-match day or render gate; see the log above"
    note verify_public skipped "group verify did not build"
    return 0
  fi
  note verify built ""
  # Public half, isolated.
  local PUB="assets/marketing/verify_reels/verify_public_${YDAY_ET}.mp4"
  if npx tsx scripts/render-verification-reel.ts --public \
      && npx tsx scripts/assemble-verification-reel.ts --variant=public; then
    if [ -f "$PUB" ]; then
      npx tsx scripts/publish-reels.ts verify --variant=public \
        && note verify_public built "" \
        || note verify_public skipped "publish failed — the group verify is unaffected"
    else
      note verify_public skipped "below the receipts floor (fewer than 3 of 6) — by rule, MKT-91"
    fi
  else
    note verify_public skipped "public render or assembly failed — the group verify is unaffected"
  fi
  return 0
}

run_allday() {
  npx tsx scripts/render-allday-body.ts \
    && npx tsx scripts/assemble-allday-reels.ts --skip-variant=public \
    && npx tsx scripts/publish-reels.ts allday --skip-variant=public
  local RC=$?
  if [ "$RC" -ne 0 ]; then
    note allday_pro failed "exit $RC"; note allday_free failed "exit $RC"
    note allday_public skipped "group All-Day did not build"
    return "$RC"
  fi
  note allday_pro built ""; note allday_free built ""
  # Public cut, isolated: redact + relabel render → assemble → publish.
  if npx tsx scripts/render-allday-body.ts --redact --relabel \
      && npx tsx scripts/assemble-allday-reels.ts --variant=public \
      && [ -f "assets/marketing/allday_reels/allday_public_${TODAY_ET}.mp4" ] \
      && npx tsx scripts/publish-reels.ts allday --variant=public; then
    note allday_public built ""
  else
    note allday_public skipped "public render, assembly or publish failed — Pro and Free All-Day are unaffected"
  fi
  return 0
}

run_session() {   # $1 = midday | evening
  npm run "reel:$1"
  local RC=$?
  if [ "$RC" -ne 0 ]; then
    note "${1}_pro" failed "exit $RC"; note "${1}_free" failed "exit $RC"
    return "$RC"
  fi
  note "${1}_pro" built ""; note "${1}_free" built ""
  return 0
}

run_verify_midday() {
  npm run reel:verify-midday; local RC=$?
  if [ "$RC" -ne 0 ]; then note verify_midday failed "exit $RC"; return "$RC"; fi
  note verify_midday built ""; return 0
}

run_record() {
  if [ "$ALLOW_ALL_MATCHED" = 1 ]; then
    # Same chain as package.json reel:record, with the renderer's all-matched
    # override — the one flag reel:record cannot carry through npm.
    npx tsx scripts/render-record-body.ts --allow-all-matched \
      && npx tsx scripts/assemble-record-reel.ts \
      && npx tsx scripts/publish-reels.ts record
  else
    npm run reel:record
  fi
  local RC=$?
  if [ "$RC" -ne 0 ]; then
    note record_public skipped "exit $RC — record gate (30 of 30 needs --allow-all-matched on the operator's word) or render gate"
  else
    note record_public built ""
  fi
  return 0
}

# The operator, 12/18: the two framed briefs (Pro, Free) for the console's Reels page. First, so they are there before the long encodes.
# Best effort: it always ends well and never changes the run's result.
SAMEDAY=0; [ "${ORDER[*]}" = verify_midday ] && SAMEDAY=1   # the afternoon run leaves the morning's briefs and its summary as they are
[ "$SAMEDAY" = 1 ] || npx tsx scripts/operator-briefs.ts || true

STARTED=0
for KIND in "${ORDER[@]}"; do
  if [ -n "$FROM" ] && [ "$STARTED" = 0 ]; then
    [ "$KIND" = "$FROM" ] && STARTED=1 || { echo "--- skip $KIND (before --from)"; continue; }
  fi
  echo "=== reel:$KIND ==="
  case "$KIND" in
    verify)         run_verify ;;
    allday)         run_allday ;;
    midday|evening) run_session "$KIND" ;;
    record)         run_record ;;
    verify_midday)  run_verify_midday ;;
  esac
  RC=$?
  echo "EXIT($KIND):$RC"
  if [ "$RC" -ne 0 ]; then
    FAILED=1
    echo "=== $KIND FAILED (exit $RC) — continuing with the next kind (MKT-94). Resume this one with: npm run reel:daily -- --from=$KIND ==="
  fi
done

echo "=== RUN SUMMARY $STAMP ==="
for O in "${OUTCOMES[@]}"; do
  IFS='|' read -r K ST WHY <<<"$O"
  printf '  %-15s %-8s %s\n' "$K" "$ST" "$WHY"
done
# Best-effort: the summary row is what the Admin banner reads. A failure to
# write it never changes the run's result.
[ "$SAMEDAY" = 1 ] || printf '%s\n' "${OUTCOMES[@]}" | npx tsx scripts/reel-run-summary.ts "$STAMP" "${FROM:-verify}" \
  || echo "⚠ run summary not written to app_config (banner will show the previous run)."
if [ -n "${HM26_OUTCOMES_FILE:-}" ]; then printf '%s\n' "${OUTCOMES[@]}" >"$HM26_OUTCOMES_FILE"; fi
if [ -z "${HM26_ASSEMBLE_ONLY:-}" ]; then
# MKT-108: keep the "What members got on {date}" block on /pro/ current. Hold today's Pro
# Brief on this machine, and upload any held brief whose three boards are all
# public by now. Best effort; neither step changes the run's result.
npx tsx scripts/site-pro-brief.ts hold || echo "⚠ today's Pro Brief was not held (the /pro/ block will skip this day)."
# Store it privately for /pro/ only while it is still the morning brief (no draw of
# today stored yet). Best effort: any failure prints a reason and the run goes on.
npx tsx scripts/site-pro-brief.ts store || echo "⚠ morning Pro Brief not stored for the site (the /pro/ block will skip this day)."
# Ledger 2026-12-14: no Pro Brief is uploaded to the public bucket any more (the old
# `release` step is no longer run; the site reads the private store above).
# MKT-107 R3: the search site rebuilds at the end of every reel run. Best effort;
# it never changes the run's result, and the build holds any board not yet released.
npx tsx scripts/request-site-build.ts "reel run" || true
fi
if [ "$FAILED" = 1 ]; then
  echo "=== finished WITH FAILURES — see RUN SUMMARY ==="
  exit 1
fi
echo "=== all kinds done ==="
