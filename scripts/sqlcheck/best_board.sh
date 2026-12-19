#!/bin/sh
# BEST-BOARD-1: the digit-free view, on a throwaway local Postgres. The migration runs twice (it must be safe to run again).
T=supabase/tests M=supabase/migrations
exec sh "$(dirname "$0")/run.sh" $T/best_board_local_stubs.sql $M/2026_12_19_best_board.sql $M/2026_12_19_best_board.sql $T/best_board_local_check.sql
