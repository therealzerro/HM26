#!/bin/sh
# OPEN-TIMES-1: every board and tier one minute before and after. Throwaway local Postgres; now() becomes a settable clock in a COPY of the migration, which runs twice.
set -e
cd "$(dirname "$0")/../.."
T=supabase/tests; C=supabase/tests/.open_times_copy.sql; trap 'rm -f "$C"' EXIT
sed 's/now()/public.t_now()/g' supabase/migrations/2026_12_19_open_times.sql > "$C"
sh scripts/sqlcheck/run.sh $T/open_times_local_stubs.sql "$C" "$C" $T/open_times_local_check.sql
