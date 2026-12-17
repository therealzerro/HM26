#!/bin/sh
# CONSOLE-2 part B on a throwaway Postgres: part A's files in order, then part B's and its check.
T=supabase/tests; M=supabase/migrations
exec sh "$(dirname "$0")/run.sh" $T/pro_week_local_stubs.sql $T/cta2_ladder_local_stubs.sql $T/cta2_invites_local_stubs.sql $T/profile1_local_stubs.sql $T/console2_local_stubs.sql \
  $M/2026_12_17_pro_week_1.sql $M/2026_12_17_web2_s4_played_log.sql $M/2026_12_17_profile1_photo_storage.sql $M/2026_12_17_ops15e_member_requests.sql $M/2026_12_17_profile1_support.sql \
  $M/2026_12_17_cta2_ladder.sql $M/2026_12_17_cta2_invites.sql $M/2026_12_17_console2_members.sql $T/console2b_local_stubs.sql $M/2026_12_17_console2b.sql $T/console2b_local_check.sql
