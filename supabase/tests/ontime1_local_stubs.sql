-- Stand-ins for scripts/sqlcheck/ontime1.sh and batch1217.sh ONLY (throwaway local Postgres). Each is made only if not there already.
CREATE TABLE IF NOT EXISTS public.audit_logs (action text, created_at timestamptz DEFAULT now());
DO $do$ BEGIN
  IF to_regprocedure('public.member_history_from()') IS NULL THEN
    CREATE FUNCTION public.member_history_from() RETURNS date LANGUAGE sql STABLE AS $$ SELECT DATE '2026-04-09' $$;
  END IF;
  -- The live shape before ONTIME-1, so the DROP in the draft has something to drop.
  IF to_regprocedure('public.member_board_times()') IS NULL THEN
    CREATE FUNCTION public.member_board_times() RETURNS TABLE (slate_date date, scope text, board_set_at timestamptz, after_results boolean, after_draw boolean, late_draws text[], no_marks boolean)
    LANGUAGE sql STABLE AS $$ SELECT NULL::date, NULL::text, NULL::timestamptz, false, false, '{}'::text[], false WHERE false $$;
  END IF;
END $do$;
