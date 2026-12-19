#!/bin/sh
# PRO7-1: the real files it builds on, in order, then the migration, its checks, and the migration once more. THROWAWAY local Postgres; nothing live, no key.
T=supabase/tests; M=supabase/migrations; P=$M/2026_12_19_pro7.sql
exec sh "$(dirname "$0")/../sqlcheck/run.sh" $T/pro_week_local_stubs.sql $T/cta2_ladder_local_stubs.sql $T/cta2_invites_local_stubs.sql $T/profile1_local_stubs.sql $T/console2_local_stubs.sql \
  $M/2026_12_17_pro_week_1.sql $M/2026_12_17_web2_s4_played_log.sql $M/2026_12_17_profile1_photo_storage.sql $M/2026_12_17_ops15e_member_requests.sql $M/2026_12_17_profile1_support.sql \
  $M/2026_12_17_cta2_ladder.sql $M/2026_12_17_cta2_invites.sql $M/2026_12_17_console2_members.sql $T/console2b_local_stubs.sql $M/2026_12_17_console2b.sql \
  scripts/gift_pro/stub.sql $M/2026_12_17_ops15c_switches.sql $M/2026_12_18_mail_switches.sql $M/2026_12_18_counts_fb.sql $M/2026_12_19_gift_pro.sql \
  scripts/pro7/stub.sql $M/2026_12_19_ops_alerts.sql $P scripts/pro7/checks.sql $P
