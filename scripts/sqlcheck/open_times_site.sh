#!/bin/sh
# OPEN-TIMES-1 part B: yesterday's Pro board reaches the public card only once it has opened to Free and is graded. Throwaway local Postgres; settable clock; migration twice.
set -e
cd "$(dirname "$0")/../.."
T=supabase/tests; A=$T/.ots_a.sql; B=$T/.ots_b.sql; trap 'rm -f "$A" "$B"' EXIT
sed 's/now()/public.t_now()/g' supabase/migrations/2026_12_19_open_times.sql > "$A"; sed 's/now()/public.t_now()/g' supabase/migrations/2026_12_19_open_times_site.sql > "$B"
sh scripts/sqlcheck/run.sh $T/open_times_site_local_stubs.sql "$A" $T/open_times_site_local_views.sql "$B" "$B" $T/open_times_site_local_check.sql
