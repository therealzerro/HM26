#!/bin/sh
# Checks a DRAFT migration on a THROWAWAY local Postgres (docker, postgres:16-alpine) before the operator applies it.
# Never touches the live database: no key, no address, no network beyond the image.
#   sh scripts/sqlcheck/run.sh supabase/migrations/<draft>.sql supabase/tests/<name>_local_check.sql
# Loads scripts/sqlcheck/stubs.sql (stand-in auth, Pro and operator tables) and the real draw_cutoffs migration first.
set -e
R=$(cd "$(dirname "$0")/../.." && pwd)
docker rm -fv hm_sqlcheck >/dev/null 2>&1 || true
docker run -d --name hm_sqlcheck -e POSTGRES_PASSWORD=local -e TZ=UTC postgres:16-alpine >/dev/null
trap 'docker rm -fv hm_sqlcheck >/dev/null 2>&1' EXIT
for i in $(seq 1 30); do docker exec hm_sqlcheck pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done; sleep 2
P="docker exec -i hm_sqlcheck psql -U postgres -v ON_ERROR_STOP=1 -q"
$P < "$R/scripts/sqlcheck/stubs.sql"
$P < "$R/supabase/migrations/2026_12_14_mkt107_draw_cutoffs.sql"
for f in "$@"; do echo "== $f"; $P < "$R/$f"; done
