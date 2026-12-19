-- OPEN-TIMES-1 (Ledger 12/19 5:25 AM ET): ONE CLOCK FOR BOTH TIERS. NOT APPLIED until the operator's yes. Safe to run twice.
-- Pro: all three boards 8:30 AM. Free: All-Day 9:30 AM, Midday 5:00 PM, Evening 9:30 AM the next day. Until then no digit of a board leaves the database for that tier.
-- The same table is constants/openTimes.ts; __tests__/openTimes.test.ts reads the two side by side.
CREATE OR REPLACE FUNCTION public.board_opens_at(p_date date, p_scope text, p_tier text)
RETURNS timestamptz LANGUAGE sql STABLE SET search_path TO '' AS $$
  SELECT CASE p_tier || ' ' || p_scope
    WHEN 'pro allday'   THEN ((p_date     ) + time '08:30') AT TIME ZONE 'America/New_York'
    WHEN 'pro midday'   THEN ((p_date     ) + time '08:30') AT TIME ZONE 'America/New_York'
    WHEN 'pro evening'  THEN ((p_date     ) + time '08:30') AT TIME ZONE 'America/New_York'
    WHEN 'free allday'  THEN ((p_date     ) + time '09:30') AT TIME ZONE 'America/New_York'
    WHEN 'free midday'  THEN ((p_date     ) + time '17:00') AT TIME ZONE 'America/New_York'
    WHEN 'free evening' THEN ((p_date + 1 ) + time '09:30') AT TIME ZONE 'America/New_York'
    ELSE 'infinity'::timestamptz            -- an unknown board or tier never opens
  END;
$$;
REVOKE ALL ON FUNCTION public.board_opens_at(date, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.board_opens_at(date, text, text) TO service_role;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'site_build') THEN GRANT EXECUTE ON FUNCTION public.board_opens_at(date, text, text) TO site_build; END IF; END $$;

CREATE OR REPLACE FUNCTION public.site_board_released(p_date date, p_scope text)
RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT now() >= coalesce(public.board_opens_at(p_date, p_scope, 'free'), 'infinity'::timestamptz); $$;

CREATE OR REPLACE FUNCTION public.member_board_visible(p_date date, p_scope text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT auth.uid() IS NOT NULL
     AND p_scope IN ('allday', 'midday', 'evening')
     AND p_date >= public.member_history_from()
     AND now() >= coalesce(public.board_opens_at(p_date, p_scope, CASE WHEN public.is_pro() THEN 'pro' ELSE 'free' END), 'infinity'::timestamptz);
$$;

-- The three-board number: the same wait for Pro (all three boards are in it, so it opens with the last of them).
CREATE OR REPLACE FUNCTION public.member_triple()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE v_today date := (now() AT TIME ZONE 'America/New_York')::date; v_n int; v_rows jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RETURN jsonb_build_object('n', NULL); END IF;
  IF NOT public.is_pro() THEN
    IF NOT public.site_board_released(v_today, 'allday') THEN RETURN jsonb_build_object('n', NULL); END IF;
    SELECT count(t.posted_order) INTO v_n FROM public.triple_boards(v_today, v_today) t;
    RETURN jsonb_build_object('n', v_n);
  END IF;
  IF now() < greatest(public.board_opens_at(v_today, 'allday', 'pro'), public.board_opens_at(v_today, 'midday', 'pro'), public.board_opens_at(v_today, 'evening', 'pro')) THEN
    RETURN jsonb_build_object('n', NULL);
  END IF;
  SELECT count(*), coalesce(jsonb_agg(jsonb_build_object('digits', t.posted_order,
           'places', jsonb_build_object('allday', t.allday, 'midday', t.midday, 'evening', t.evening)) ORDER BY t.allday), '[]'::jsonb)
    INTO v_n, v_rows FROM public.triple_boards(v_today, v_today) t WHERE t.posted_order IS NOT NULL;
  RETURN jsonb_build_object('n', v_n, 'rows', v_rows);
END $function$;

-- Today's boards that are still closed to the caller: the six ZK6 scores in tile order, and nothing else. No digit, no set, no signal value.
CREATE OR REPLACE FUNCTION public.member_covered_scores()
RETURNS TABLE(slate_date date, scope text, rank integer, energy_score integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  WITH d AS (SELECT (now() AT TIME ZONE 'America/New_York')::date AS today), picks AS (
    SELECT a.slate_date, a.scope, a.rank, max(a.energy_score) AS energy_score, count(DISTINCT a.posted_order) AS orders
    FROM public.adaptive_tracking a, d
    WHERE auth.uid() IS NOT NULL AND a.posted_order IS NOT NULL AND a.slate_date = d.today AND a.scope IN ('allday', 'midday', 'evening')
      AND NOT public.member_board_visible(a.slate_date, a.scope)
    GROUP BY a.slate_date, a.scope, a.rank
  ), whole AS (
    SELECT p.scope FROM picks p GROUP BY p.scope HAVING count(*) = 6 AND min(p.rank) = 1 AND max(p.rank) = 6 AND max(p.orders) = 1
  )
  SELECT p.slate_date, p.scope, p.rank::int, p.energy_score::int FROM picks p JOIN whole w USING (scope) ORDER BY p.scope, p.rank;
$$;
REVOKE ALL ON FUNCTION public.member_covered_scores() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_covered_scores() TO authenticated, service_role;
