#!/bin/sh
# SWEEP-1, list A (Ledger 12/17 7:50 PM): which batch migrations can go ahead of the sitting. On ONE throwaway Postgres, in the batch's order,
# it takes a picture of every public function (name, arguments, what it returns) before and after each file and prints, per file:
#   GONE     a function that was there and is not now (a live caller would be refused)
#   CHANGED  a function whose return columns or type changed (a live caller may miss a column)
#   NEW      a function that was not there
# Never touches the live database. The base is the stand-in schema plus the files already applied; it is not a dump of the live schema.
set -e
R=$(cd "$(dirname "$0")/../.." && pwd); T=supabase/tests; M=supabase/migrations
docker rm -f hm_sqlcheck >/dev/null 2>&1 || true
docker run -d --name hm_sqlcheck -e POSTGRES_PASSWORD=local -e TZ=UTC postgres:16-alpine >/dev/null
trap 'docker rm -f hm_sqlcheck >/dev/null 2>&1' EXIT
for i in $(seq 1 30); do docker exec hm_sqlcheck pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done; sleep 2
P="docker exec -i hm_sqlcheck psql -U postgres -v ON_ERROR_STOP=1 -q"
$P < "$R/scripts/sqlcheck/stubs.sql"; $P < "$R/$M/2026_12_14_mkt107_draw_cutoffs.sql"
for f in $T/pro_week_local_stubs.sql $T/cta2_ladder_local_stubs.sql $T/cta2_invites_local_stubs.sql $T/profile1_local_stubs.sql $T/console2_local_stubs.sql \
  $M/2026_12_17_pro_week_1.sql $M/2026_12_17_web2_s4_played_log.sql $M/2026_12_17_profile1_photo_storage.sql $M/2026_12_17_ops15e_member_requests.sql $M/2026_12_17_profile1_support.sql \
  $T/console2b_local_stubs.sql $T/batch1217_local_stubs.sql $T/ontime1_local_stubs.sql $T/ontime1_local_rule.sql $M/2026_12_17_ops15b_console_today.sql; do $P < "$R/$f" >/dev/null; done
SNAP="SELECT p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' AS f, pg_get_function_result(p.oid) AS r FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public'"
$P -c "CREATE TABLE _snap AS $SNAP;"
for f in "$@"; do
  echo "== $f"; $P < "$R/$M/$f" >/dev/null
  $P -At -c "WITH now AS ($SNAP) SELECT 'GONE     ' || s.f FROM _snap s LEFT JOIN now n USING (f) WHERE n.f IS NULL
     UNION ALL SELECT 'CHANGED  ' || s.f || E'\n           was: ' || s.r || E'\n           now: ' || n.r FROM _snap s JOIN now n USING (f) WHERE n.r IS DISTINCT FROM s.r
     UNION ALL SELECT 'NEW      ' || n.f FROM now n LEFT JOIN _snap s USING (f) WHERE s.f IS NULL ORDER BY 1;"
  $P -c "DROP TABLE _snap; CREATE TABLE _snap AS $SNAP;"
done
