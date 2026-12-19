#!/bin/sh
# BRIEF-2 addition 1: member_matches sends a covered board's match types and nothing else. Throwaway local Postgres; the migration runs twice.
T=supabase/tests M=supabase/migrations/2026_12_19_covered_matches_type_only.sql
exec sh "$(dirname "$0")/run.sh" $T/covered_type_only_local_stubs.sql $M $M $T/covered_type_only_local_check.sql
