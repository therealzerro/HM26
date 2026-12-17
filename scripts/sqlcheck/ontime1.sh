#!/bin/sh
# ONTIME-1 step 2 on a throwaway Postgres: the live shape (today's console function, the one rule), then the draft and its check.
T=supabase/tests; M=supabase/migrations
exec sh "$(dirname "$0")/run.sh" $T/console_today_local_stubs.sql $T/ontime1_local_stubs.sql $T/ontime1_local_rule.sql $M/2026_12_17_ops15b_console_today.sql $M/2026_12_17_ontime1.sql $T/ontime1_local_check.sql
