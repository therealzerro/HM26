-- MKT-108 M5 — "Check a number" always returns something real (Ledger's phone review,
-- 2026-12-14 12:52 PM ET, change 1b, on the operator's delegation).
-- STATUS: APPLIED 2026-12-14 1:12 PM ET as mkt108_m5h_signal_check_draws_30 (operator's yes).
--
-- WHAT CHANGES: the body of ONE function, member_signal_check(text). Two fields are ADDED
-- to its answer; everything it returned before is unchanged:
--   drawn_30  how many draws on record in the last 30 days (today and the 29 days before,
--             Eastern), across every stream, drew these three digits in any order
--   latest    the newest of those draws: date, stream, part of day, digits as drawn
--             (null when there is none)
-- Counts and one past draw only. No score, no ratio, no "expected", no draws-since figure.
-- The same fixed 30-day window for Free and Pro. Draw results are already open in full to
-- every signed-in member (m5f), so this shows nothing a member cannot already read.
-- A signed-out caller or a bad entry still gets the refusal and nothing is read.
-- Still writes nothing. No table, view, policy or grant changes.

CREATE OR REPLACE FUNCTION public.member_signal_check(p_digits text) RETURNS json
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  v_today  date := (now() AT TIME ZONE 'America/New_York')::date;
  d        text[];
  v_set    text;
  v_boards text[];
  v_e      integer;
  v_b      real; v_p real; v_c real; v_g real;
  v_n      integer;
  v_latest json;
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

  -- Draws on record, last 30 days, every stream, any order.
  SELECT count(*) INTO v_n
  FROM public.histories h
  WHERE h.jurisdiction IS NOT NULL AND h.date_et BETWEEN v_today - 29 AND v_today AND h.comboset_sorted = v_set;

  SELECT json_build_object('date', h.date_et, 'stream', h.jurisdiction, 'session', h.session, 'digits', h.result_digits) INTO v_latest
  FROM public.histories h
  WHERE h.jurisdiction IS NOT NULL AND h.date_et BETWEEN v_today - 29 AND v_today AND h.comboset_sorted = v_set
  ORDER BY h.date_et DESC, h.session DESC, h.jurisdiction
  LIMIT 1;

  RETURN json_build_object(
    'allowed', true, 'left', NULL,
    'score', CASE WHEN v_e IS NOT NULL THEN LEAST(100, v_e) END,
    'readings', CASE WHEN v_b IS NOT NULL THEN json_build_object('box', v_b, 'pburst', v_p, 'co', v_c, 'dgc', v_g) END,
    'on_boards', COALESCE(to_json(v_boards), '[]'::json),
    'drawn_30', v_n,
    'latest', v_latest);
END;
$$;

-- ROLLBACK: re-run the function body in 2026_12_14_mkt108_m5g_signal_check_no_limit.sql
-- with CREATE OR REPLACE.
