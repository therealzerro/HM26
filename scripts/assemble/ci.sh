#!/usr/bin/env bash
# CONSOLE-REELS-1 part B: every step of .github/workflows/reels-assemble.yml.   bash scripts/assemble/ci.sh <step>
# THE REPO IS PUBLIC, SO THE RUN'S LOG IS PUBLIC. From the line marked (*) on, everything any command prints goes to a private file on the
# runner, which is never uploaded. The only way to the public log is `say`, and `say` takes letters, "_", ":" and spaces: no digit can pass.
set -uo pipefail
cd "$(dirname "$0")/../.."
D="${RUNNER_TEMP:?}/reels"; mkdir -p "$D"; PRIVATE="$D/private.log"; PUBLIC="$D/public.log"; STAGE="$D/stage"; DONE="$D/outcomes"
exec 3>&1 >>"$PRIVATE" 2>&1   # (*)
say() { if [[ "$1" =~ ^[a-z_:\ ]{1,60}$ ]]; then echo "$1" >&3; echo "$1" >>"$PUBLIC"; else echo "a line was held back" >&3; exit 1; fi; }
stage() { echo "$1" >"$STAGE"; say "step $1: start"; }
stop() { say "step $(cat "$STAGE"): failed"; exit 1; }
gate() { curl -sS --max-time 60 -o /dev/null -w '%{http_code}' -X POST -H "apikey: $REEL_RUN_KEY" -H 'content-type: application/json' --data-binary @- "${SUPABASE_URL%/}/functions/v1/reel-gate/run/$1"; }

# The job gives every step the live address. dotenv never replaces a value that is already set, so the publishers would take it in place of the
# gate's address in .env.backtest, and the run's key is refused there (the first real run, 12/19). The steps that run them start without it.
case "${1:-}" in data|server|assemble) unset SUPABASE_URL SUPABASE_ANON_KEY SUPABASE_SERVICE_ROLE_KEY ;; esac

case "${1:-}" in
  setup)
    stage setup
    for V in SUPABASE_URL SUPABASE_ANON_KEY REEL_RUN_KEY; do [ -n "${!V:-}" ] || { echo "the repo secret behind $V is not set"; stop; }; done
    [ "$(echo '{}' | gate begin)" = 200 ] || { echo "the gate refused: is a run open in the console, and is the run key the same in both places?"; stop; }
    bun install --frozen-lockfile && bun add --no-save "playwright@${PLAYWRIGHT_VERSION:?}" || stop
    sudo apt-get update -qq && sudo apt-get install -y -qq ffmpeg && npx playwright install --with-deps chromium || stop
    umask 077
    printf '%s\n' "EXPO_PUBLIC_SUPABASE_URL=$SUPABASE_URL" "EXPO_PUBLIC_SUPABASE_ANON_KEY=$SUPABASE_ANON_KEY" EXPO_PUBLIC_BACKEND=enabled EXPO_PUBLIC_USE_EDGE_ZK6=true EXPO_PUBLIC_USE_EDGE_ZK30=true >.env
    printf '%s\n' "SUPABASE_URL=${SUPABASE_URL%/}/functions/v1/reel-gate" "SUPABASE_SERVICE_ROLE_KEY=$REEL_RUN_KEY" >.env.backtest   # the run's own key, under the name the scripts read
    say "step setup: ok" ;;
  data)
    stage data
    # REEL-MIDDAY-1: the same-day reel has conditions of its own (today's Midday results, graded, a match), so it asks those and not yesterday's.
    if [ "${LANES:-}" = verify_midday ]; then npx tsx scripts/render-verification-reel.ts --kind=verify_midday --check || stop; else npx tsx scripts/reel-preflight.ts || stop; fi
    say "step data: ok" ;;
  server)
    stage server
    nohup npx expo start --port 8081 >"$D/server.log" 2>&1 3>&- &
    for _ in $(seq 1 60); do curl -sf -o /dev/null --max-time 5 http://localhost:8081/ && break; sleep 5; done
    SRC=$(curl -s --max-time 120 'http://localhost:8081/track-record?capture=1' | grep -oE 'src="[^"]*entry\.bundle[^"]*"' | head -1 | sed 's/src="//;s/"$//;s/&amp;/\&/g')
    [ -n "$SRC" ] && curl -sf -o /dev/null --max-time 600 "http://localhost:8081$SRC" || { tail -40 "$D/server.log"; stop; }
    say "step server: ok" ;;
  assemble)
    stage assemble
    # Assembly only: no Pro Brief, no site build, nothing posted, nothing committed.
    HM26_REELS_DETACHED=1 HM26_ASSEMBLE_ONLY=1 HM26_REEL_LANES="${LANES:?}" HM26_OUTCOMES_FILE="$DONE" bash scripts/run-daily-reels.sh; RC=$?
    while IFS='|' read -r K ST _; do say "reel $K: $ST"; done <"$DONE" || stop
    [ "$RC" = 0 ] || stop
    say "step assemble: ok" ;;
  log)   # the last word on what was made public: each line must be one `say` would take
    stage log; grep -qvE '^[a-z_: ]{1,60}$' "$PUBLIC" && stop; say "step log: ok"; echo done >"$STAGE" ;;
  end)   # always runs, also after a failure or a cancel
    touch "$PRIVATE" "$DONE"; S="$(cat "$STAGE" 2>/dev/null || echo setup)"
    R=$(tail -c 6000 "$PRIVATE" | jq -Rs --arg stage "$S" --rawfile outcomes "$DONE" '{stage: $stage, outcomes: $outcomes, said: .}' | gate end)
    rm -f .env .env.backtest
    [ "$R" = 200 ] && say "end: reported" || { say "end: not reported"; exit 1; } ;;
  *) exit 2 ;;
esac
