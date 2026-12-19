#!/usr/bin/env bash
# CONSOLE-REELS-1: run the migration and its checks in a THROWAWAY local database (docker, postgres:16-alpine).
# Touches nothing live: no project, no key, no network. Prints each check's line; read them against checks.sql.
set -euo pipefail
cd "$(dirname "$0")/../.."
N=hm-reels-check
docker rm -f $N >/dev/null 2>&1 || true
docker run -d --name $N -e POSTGRES_PASSWORD=x --tmpfs /var/lib/postgresql/data -m 400m postgres:16-alpine >/dev/null
trap 'docker rm -f $N >/dev/null 2>&1' EXIT
for i in $(seq 1 30); do docker exec $N pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done; sleep 2
M=supabase/migrations
for f in scripts/console-media-check/stub.sql $M/2026_12_18_console_reels.sql scripts/console-media-check/checks.sql $M/2026_12_18_console_reels.sql $M/2026_12_18_reel_runs.sql scripts/console-media-check/run_checks.sql $M/2026_12_18_reel_runs.sql scripts/console-media-check/stub_2.sql $M/2026_12_18_console_reels_2.sql scripts/console-media-check/checks_2.sql $M/2026_12_18_console_reels_2.sql scripts/console-media-check/content_stub.sql $M/2026_12_19_content_ledger.sql scripts/console-media-check/content_checks.sql $M/2026_12_19_content_ledger.sql $M/2026_12_19_routes_1.sql scripts/console-media-check/routes_checks.sql $M/2026_12_19_routes_1.sql scripts/console-media-check/midday_stub.sql $M/2026_12_19_daily_workflow.sql $M/2026_12_19_reel_midday.sql scripts/console-media-check/midday_checks.sql $M/2026_12_19_daily_workflow.sql $M/2026_12_19_reel_midday.sql $M/2026_12_19_l1_delay.sql scripts/console-media-check/delay_checks.sql $M/2026_12_19_l1_delay.sql scripts/console-media-check/open_times_mail_stub.sql $M/2026_12_19_open_times_mail.sql scripts/console-media-check/open_times_mail_checks.sql $M/2026_12_19_open_times_mail.sql scripts/console-media-check/week_stub.sql $M/2026_12_19_groups_and_week.sql scripts/console-media-check/week_checks.sql $M/2026_12_19_groups_and_week.sql; do
  echo "== $f"; out=$(docker exec -i $N psql -U postgres -v ON_ERROR_STOP=1 -q < "$f" 2>&1) || { echo "$out"; echo "FAILED in $f"; exit 1; }
  echo "$out" | grep -v '^$\|NOTICE' || true
done
echo "OK: applied, checked, applied again"
