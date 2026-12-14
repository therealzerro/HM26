-- MKT-108 M5 — "Check a number" reads the score and readings from the BOARD'S OWN ROW.
-- STATUS: APPLIED 2026-12-14 as mkt108_m5e_signal_check_reads_board_row (operator's yes).
--
-- WHY (operator's word 2026-12-14): number detail shows the score stored with the
-- board (adaptive_tracking, through member_boards). Check a number read
-- daily_intelligence, which on 2026-12-14 held several rows for one number on one
-- board with scores 95–98 against the board row's 98. The two screens could differ
-- by a point or two for the same number. After this they read the same row.
--
-- WHAT CHANGES: the body of ONE function, member_signal_check(text). Same name,
-- same arguments, same answer shape, same grants, same one-a-day count for Free.
-- It no longer reads daily_intelligence at all: everything it returns now comes
-- from member_boards, i.e. only from boards this member may already see.
-- A number on more than one visible board: the score and readings are the
-- All-Day board's, else Midday's, else Evening's (unchanged order); on_boards
-- still lists every visible board it is on.
-- No table, view, policy or grant changes.

CREATE OR REPLACE FUNCTION public.member_signal_check(p_digits text) RETURNS json
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  v_use    json;
  v_today  date := (now() AT TIME ZONE 'America/New_York')::date;
  d        text[];
  v_set    text;
  v_boards text[];
  v_e      integer;
  v_b      real; v_p real; v_c real; v_g real;
BEGIN
  IF auth.uid() IS NULL OR p_digits IS NULL OR p_digits !~ '^[0-9]{3}$' THEN
    RETURN json_build_object('allowed', false, 'left', 0, 'refused', 'input');
  END IF;
  v_use := public.member_signal_check_use();
  IF NOT (v_use ->> 'allowed')::boolean THEN RETURN v_use; END IF;

  SELECT array_agg(x ORDER BY x) INTO d FROM unnest(string_to_array(p_digits, NULL)) AS x;
  v_set := '{' || array_to_string(d, ',') || '}';

  -- Only boards this member may see today; score and readings from the board's own row.
  SELECT array_agg(DISTINCT b.scope) INTO v_boards
  FROM public.member_boards(v_today, v_today) b WHERE b.combo_set = v_set;

  SELECT b.energy_score, b.signal_box, b.signal_pburst, b.signal_co, b.signal_burst INTO v_e, v_b, v_p, v_c, v_g
  FROM public.member_boards(v_today, v_today) b
  WHERE b.combo_set = v_set
  ORDER BY CASE b.scope WHEN 'allday' THEN 1 WHEN 'midday' THEN 2 ELSE 3 END
  LIMIT 1;

  RETURN json_build_object(
    'allowed', true, 'left', v_use -> 'left',
    'score', CASE WHEN v_e IS NOT NULL THEN LEAST(100, v_e) END,
    'readings', CASE WHEN v_b IS NOT NULL THEN json_build_object('box', v_b, 'pburst', v_p, 'co', v_c, 'dgc', v_g) END,
    'on_boards', COALESCE(to_json(v_boards), '[]'::json));
END;
$$;
REVOKE ALL ON FUNCTION public.member_signal_check(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_signal_check(text) TO authenticated, service_role;

-- ROLLBACK: re-run the function body in 2026_12_14_mkt108_m5c_member_signal_check.sql
-- with CREATE OR REPLACE.
