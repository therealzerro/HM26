#!/bin/sh
# MYNUM-MATCH-1: the new member_tracked_list over the real member_tracked_on and play_close_at. THROWAWAY local Postgres; nothing live, no key.
T=scripts/mynum/.joined.sql; trap 'rm -f "$T"' EXIT
fn() { sed -n "/^CREATE.* FUNCTION public\.$1(/,/^[$]f[$];/p" "$2"; }
{ cat scripts/mynum/stub.sql; fn play_close_at supabase/migrations/2026_12_17_web2_s4_played_log.sql; fn member_tracked_on supabase/migrations/2026_12_19_member_states.sql; } > "$T"
M=supabase/migrations/2026_12_19_tracked_matches.sql
sh "$(dirname "$0")/../sqlcheck/run.sh" "$T" $M scripts/mynum/checks.sql $M
