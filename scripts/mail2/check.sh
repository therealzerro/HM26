#!/usr/bin/env bash
# MAIL-2: run the list-mail migration and its behaviour checks in a THROWAWAY local database (docker, postgres:16-alpine).
# Touches nothing live: no project, no key, no network. Prints each check's line; read them against checks.sql.
set -euo pipefail
cd "$(dirname "$0")/../.."
N=hm-mail2-check
docker rm -f $N >/dev/null 2>&1 || true
docker run -d --name $N -e POSTGRES_PASSWORD=x --tmpfs /var/lib/postgresql/data -m 400m postgres:16-alpine >/dev/null
trap 'docker rm -f $N >/dev/null 2>&1' EXIT
for i in $(seq 1 30); do docker exec $N pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done; sleep 2
M=supabase/migrations
for f in scripts/mail2/stub.sql $M/2026_12_15_mkt109_web_leads.sql $M/2026_12_15_mkt110_c1_lead_unsubscribe.sql $M/2026_12_18_mail2_list_mail.sql scripts/mail2/checks.sql $M/2026_12_18_mail2_list_mail.sql \
  scripts/mail2/roster_stub.sql $M/2026_12_18_roster_mail.sql scripts/mail2/roster_checks.sql $M/2026_12_18_roster_mail.sql \
  scripts/mail2/tiles_stub.sql $M/2026_12_18_mail_design1_tiles.sql scripts/mail2/tiles_checks.sql $M/2026_12_18_mail_design1_tiles.sql \
  scripts/mail2/switch_stub.sql $M/2026_12_17_ops15c_switches.sql $M/2026_12_18_mail_switches.sql scripts/mail2/switch_checks.sql $M/2026_12_18_mail_switches.sql \
  $M/2026_12_18_l1_ruling.sql scripts/mail2/ruling_checks.sql $M/2026_12_18_l1_ruling.sql \
  scripts/mail2/p1_stub.sql $M/2026_12_19_l1_delay.sql $M/2026_12_19_open_times_mail.sql $M/2026_12_19_p1_mail.sql scripts/mail2/p1_checks.sql $M/2026_12_19_open_times_mail.sql $M/2026_12_19_p1_mail.sql; do
  echo "== $f"; out=$(docker exec -i $N psql -U postgres -v ON_ERROR_STOP=1 -q < "$f" 2>&1) || { echo "$out"; echo "FAILED in $f"; exit 1; }
  echo "$out" | grep -v '^$\|NOTICE' || true
done
echo "OK: applied, checked, applied again"
