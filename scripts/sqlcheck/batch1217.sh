#!/bin/sh
# SWEEP-1: tonight's whole batch on ONE throwaway Postgres, in the batch's own order (steps 1 to 7), then the two checks that can share one database (the p4 check file is for the live database: it needs real accounts).
# It proves the order: each file finds what it needs from the ones before it. Parts A and B have their own full checks (console2.sh, console2b.sh),
# whose made-up rows cannot share a database. The base is the stand-in schema plus the already-applied files; it is not a dump of the live schema.
T=supabase/tests; M=supabase/migrations
exec sh "$(dirname "$0")/run.sh" $T/pro_week_local_stubs.sql $T/cta2_ladder_local_stubs.sql $T/cta2_invites_local_stubs.sql $T/profile1_local_stubs.sql $T/console2_local_stubs.sql \
  $M/2026_12_17_pro_week_1.sql $M/2026_12_17_web2_s4_played_log.sql $M/2026_12_17_profile1_photo_storage.sql $M/2026_12_17_ops15e_member_requests.sql $M/2026_12_17_profile1_support.sql \
  $T/console2b_local_stubs.sql $T/batch1217_local_stubs.sql $T/ontime1_local_stubs.sql $T/ontime1_local_rule.sql $M/2026_12_17_ops15b_console_today.sql \
  $M/2026_12_17_cta2_ladder.sql $M/2026_12_17_cta2_invites.sql $M/2026_12_17_console2_members.sql $M/2026_12_17_console2b.sql \
  $M/2026_12_17_cta2_week.sql $M/2026_12_17_ontime1.sql $M/2026_12_16_p4_member_events.sql \
  $T/ontime1_local_check.sql $T/cta2_week_local_check.sql
