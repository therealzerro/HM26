#!/bin/sh
# WEBAPP-UI-3: the states list, on a throwaway local Postgres. The migration runs twice (it must be safe to run again).
T=supabase/tests M=supabase/migrations
exec sh "$(dirname "$0")/run.sh" $T/pro_week_local_stubs.sql $T/cta2_ladder_local_stubs.sql $M/2026_12_17_pro_week_1.sql $M/2026_12_17_web2_s4_played_log.sql \
  $M/2026_12_17_cta2_ladder.sql $M/2026_12_17_cta2_week.sql $M/2026_12_16_p4_member_events.sql $T/member_states_local_before.sql \
  $M/2026_12_19_member_states.sql $M/2026_12_19_member_states.sql $T/member_states_local_check.sql
