-- MKT-108 M5 — "Check a number": the one-a-day limit is dropped for launch.
-- Ledger's ruling 3 (2026-12-14, on the operator's delegation): the screen is open to
-- every signed-in member as built; the server-side daily counter comes out of the path.
-- STATUS: APPLIED 2026-12-14 ~12:38 PM ET as mkt108_m5g_signal_check_no_limit.
--
-- WHAT CHANGES: the body of ONE function, member_signal_check(text). It no longer calls
-- member_signal_check_use(), so it no longer writes a row to member_signal_checks and
-- never refuses for a used check. Same name, arguments, grants and answer shape
-- ('left' is now always null = no limit). It now only READS (still marked VOLATILE; harmless).
-- What it returns is unchanged: the score and readings from the board's own row, only
-- for boards this member may already see (member_boards).
--
-- LEFT IN PLACE, UNUSED: the table member_signal_checks and the function
-- member_signal_check_use(). Nothing calls them now. They are not dropped because a
-- drop is not needed to remove the limit and cannot be undone by re-running a function body.
-- member_access() still returns signal_checks_left; the member build no longer reads it.

CREATE OR REPLACE FUNCTION public.member_signal_check(p_digits text) RETURNS json
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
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
    'allowed', true, 'left', NULL,
    'score', CASE WHEN v_e IS NOT NULL THEN LEAST(100, v_e) END,
    'readings', CASE WHEN v_b IS NOT NULL THEN json_build_object('box', v_b, 'pburst', v_p, 'co', v_c, 'dgc', v_g) END,
    'on_boards', COALESCE(to_json(v_boards), '[]'::json));
END;
$$;

-- ROLLBACK: re-run the function body in 2026_12_14_mkt108_m5e_signal_check_reads_board_row.sql
-- with CREATE OR REPLACE.
