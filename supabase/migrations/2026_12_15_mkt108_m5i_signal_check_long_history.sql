-- MKT-108 M5 restore, function D — "Check a number", long history (Pro).
-- STATUS: APPLIED 2026-12-15 12:36 PM ET as mkt108_m5i_signal_check_long_history (history version 20261215173628), on Ledger's delegated approval of 12:33 PM ET ("D then C").
--
-- WHAT CHANGES: the body of ONE function, member_signal_check(text). One field is ADDED to its
-- answer; everything it returned before is unchanged (allowed, left, score, readings, on_boards,
-- drawn_30, latest):
--   long   null for a Free member. For a Pro member (public.is_pro()), counted from the draw
--          results on record (public.histories), every stream, from the start of the member
--          record (member_history_from(), 2026-04-09 for Pro) through today, Eastern:
--            from         the first day counted
--            draws        how many draws are on record in that span
--            drawn        how many of them drew these three digits, in any order
--            last         the newest of those draws: date, stream, part of day, digits (null if none)
--            since        how many draws are on record after that newest draw (null if none)
--            pairs        for each of the number's digit pairs (two or three of them):
--                         pair, drawn = draws on record holding both digits, last = date of the newest
-- Counts and past draws only. No score, no ratio, no "expected" figure, no judgement.
--
-- WHY FROM THE RESULTS AND NOT FROM THE ENGINE'S TABLES: the app's Signal Check reads the
-- engine's one-year datasets (datasets_box, datasets_pair). Those stay closed to members (m5b),
-- and a member can check every figure here against the Results screen and the public site.
-- No engine table is read; no engine file or setting is touched.
--
-- WHO GETS WHAT (enforced here, not in the page):
--   signed out, or not three digits  → refused, nothing read (unchanged)
--   Free                             → exactly what they get today; "long" is null
--   Pro                              → the same, plus "long"
--   Boards: still read ONLY through member_boards, so the Free / Pro, release-time and
--   late-board rules are the ones already in force. Nothing about a board is added.
-- Writes nothing. No table, view, policy or grant changes. Same name, same argument, same grants.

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
  v_long   json;
  v_from   date;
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

  -- Function D: the long history, Pro only.
  IF public.is_pro() THEN
    v_from := public.member_history_from();
    WITH h AS (
      SELECT x.date_et, x.jurisdiction, x.session, x.result_digits, x.comboset_sorted,
             ARRAY(SELECT c FROM unnest(string_to_array(x.result_digits, NULL)) c ORDER BY c) AS ds
      FROM public.histories x
      WHERE x.jurisdiction IS NOT NULL AND x.date_et BETWEEN v_from AND v_today AND x.result_digits ~ '^[0-9]{3}$'
    ), mine AS (SELECT * FROM h WHERE h.comboset_sorted = v_set),
    newest AS (SELECT * FROM mine ORDER BY date_et DESC, session DESC, jurisdiction LIMIT 1),
    pr AS (  -- the number's distinct digit pairs, each as two sorted digits
      SELECT DISTINCT p.a, p.b FROM (VALUES (d[1], d[2]), (d[1], d[3]), (d[2], d[3])) AS p(a, b)
    ), pc AS (
      SELECT pr.a || pr.b AS pair, count(h.date_et) AS drawn, max(h.date_et) AS last
      FROM pr LEFT JOIN h ON (CASE WHEN pr.a = pr.b
                                   THEN (SELECT count(*) FROM unnest(h.ds) c WHERE c = pr.a) >= 2
                                   ELSE pr.a = ANY (h.ds) AND pr.b = ANY (h.ds) END)
      GROUP BY pr.a, pr.b
    )
    SELECT json_build_object(
      'from', v_from,
      'draws', (SELECT count(*) FROM h),
      'drawn', (SELECT count(*) FROM mine),
      'last', (SELECT json_build_object('date', n.date_et, 'stream', n.jurisdiction, 'session', n.session, 'digits', n.result_digits) FROM newest n),
      'since', (SELECT count(*) FROM h, newest n
                WHERE h.date_et > n.date_et OR (h.date_et = n.date_et AND h.session = 'evening' AND n.session = 'midday')),
      'pairs', (SELECT json_agg(json_build_object('pair', pc.pair, 'drawn', pc.drawn, 'last', pc.last) ORDER BY pc.pair) FROM pc))
    INTO v_long;
    -- "since" counts nothing when the number has no draw on record: show null, not 0.
    IF (v_long ->> 'drawn')::int = 0 THEN
      v_long := (v_long::jsonb || jsonb_build_object('since', NULL))::json;
    END IF;
  END IF;

  RETURN json_build_object(
    'allowed', true, 'left', NULL,
    'score', CASE WHEN v_e IS NOT NULL THEN LEAST(100, v_e) END,
    'readings', CASE WHEN v_b IS NOT NULL THEN json_build_object('box', v_b, 'pburst', v_p, 'co', v_c, 'dgc', v_g) END,
    'on_boards', COALESCE(to_json(v_boards), '[]'::json),
    'drawn_30', v_n,
    'latest', v_latest,
    'long', v_long);
END;
$$;
REVOKE ALL ON FUNCTION public.member_signal_check(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_signal_check(text) TO authenticated, service_role;

-- ROLLBACK: re-run the function body in 2026_12_14_mkt108_m5h_signal_check_draws_30.sql
-- with CREATE OR REPLACE.
