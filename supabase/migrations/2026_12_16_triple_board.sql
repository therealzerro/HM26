-- APPLIED 2026-12-16 on the operator's yes (history row 20261216171429); check file run after it: every value as expected.
-- Triple Board Signal on the member screens: one exact order on all three of a day's boards (the rule of lib/tripleRule.ts
-- findTripleBoard: identical posted order on Midday, Evening and All-Day; a board that is not whole means no triple).
--   member_triple()       signed in. Free: {"n": how many today}, and n is null until the All-Day board is open to Free. Never a number
--                         or a place. Pro: also "rows" with the number and its place on each board.
--   triple_board_days()   anyone. Two counts and two dates through yesterday, worked out on every read; no board row, no number.
-- Until this is applied: Pro works from its own boards, Free sees nothing new, and no line says how often it was posted.

CREATE OR REPLACE FUNCTION public.triple_boards(p_from date, p_to date)
RETURNS TABLE (slate_date date, posted_order text, allday integer, midday integer, evening integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  WITH picks AS (
    SELECT a.slate_date, a.scope, a.rank::int AS rank, a.posted_order FROM public.adaptive_tracking a
    WHERE a.posted_order IS NOT NULL AND a.scope IN ('midday', 'evening', 'allday') AND a.slate_date BETWEEN p_from AND p_to
    GROUP BY a.slate_date, a.scope, a.rank, a.posted_order
  ), whole AS (
    SELECT p.slate_date, p.scope FROM picks p GROUP BY p.slate_date, p.scope
    HAVING count(*) = 6 AND count(DISTINCT p.rank) = 6 AND min(p.rank) = 1 AND max(p.rank) = 6
  ), days AS (SELECT w.slate_date FROM whole w GROUP BY w.slate_date HAVING count(*) = 3),
  triples AS (
    SELECT p.slate_date, p.posted_order,
           min(p.rank) FILTER (WHERE p.scope = 'allday') AS allday, min(p.rank) FILTER (WHERE p.scope = 'midday') AS midday,
           min(p.rank) FILTER (WHERE p.scope = 'evening') AS evening
    FROM picks p JOIN days d USING (slate_date) GROUP BY p.slate_date, p.posted_order HAVING count(DISTINCT p.scope) = 3
  )
  SELECT d.slate_date, t.posted_order, t.allday, t.midday, t.evening FROM days d LEFT JOIN triples t USING (slate_date);
$$;
REVOKE ALL ON FUNCTION public.triple_boards(date, date) FROM PUBLIC, anon, authenticated;   -- it holds numbers: no browser may call it

CREATE OR REPLACE FUNCTION public.member_triple()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE v_today date := (now() AT TIME ZONE 'America/New_York')::date; v_n int; v_rows jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RETURN jsonb_build_object('n', NULL); END IF;
  IF NOT public.is_pro() THEN
    IF NOT public.site_board_released(v_today, 'allday') THEN RETURN jsonb_build_object('n', NULL); END IF;
    SELECT count(t.posted_order) INTO v_n FROM public.triple_boards(v_today, v_today) t;
    RETURN jsonb_build_object('n', v_n);
  END IF;
  SELECT count(*), coalesce(jsonb_agg(jsonb_build_object('digits', t.posted_order,
           'places', jsonb_build_object('allday', t.allday, 'midday', t.midday, 'evening', t.evening)) ORDER BY t.allday), '[]'::jsonb)
    INTO v_n, v_rows FROM public.triple_boards(v_today, v_today) t WHERE t.posted_order IS NOT NULL;
  RETURN jsonb_build_object('n', v_n, 'rows', v_rows);
END $f$;
REVOKE ALL ON FUNCTION public.member_triple() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_triple() TO authenticated;

CREATE OR REPLACE FUNCTION public.triple_board_days()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  WITH y AS (SELECT (now() AT TIME ZONE 'America/New_York')::date - 1 AS d)
  SELECT jsonb_build_object('days', count(DISTINCT t.slate_date) FILTER (WHERE t.posted_order IS NOT NULL), 'of', count(DISTINCT t.slate_date),
                            'from', '2026-04-09', 'through', (SELECT to_char(d, 'YYYY-MM-DD') FROM y))
  FROM public.triple_boards(DATE '2026-04-09', (SELECT d FROM y)) t;
$$;
REVOKE ALL ON FUNCTION public.triple_board_days() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.triple_board_days() TO anon, authenticated;

-- ROLLBACK: DROP FUNCTION public.member_triple(), public.triple_board_days(), public.triple_boards(date, date);
