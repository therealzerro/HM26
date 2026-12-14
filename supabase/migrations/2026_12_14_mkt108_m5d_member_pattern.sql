-- MKT-108 M5, stage 3b — Pattern Explorer for a signed-in Pro member.
-- STATUS: APPLIED 2026-12-14 as mkt108_m5d_member_pattern (operator's yes).
--
-- ADDITIVE ONLY: one new function. No table, view, policy or grant changes.
--
-- WHAT IT RETURNS for one three-digit entry and one window (Ledger wording rule
-- B6, 2026-12-14: counts and past matches only):
--   from / to          the window actually used
--   draws              how many draws are on record in the window (all streams)
--   drawn              how many of them drew these three digits, in any order
--   orders             each exact order drawn, with its count
--   streams            each stream that drew it: count and latest date
--   appearances        the newest 40 draws of it (date, stream, part of day, digits)
--   board_matches      the times it was on one of our boards and matched, by the
--                      same rule as the record (member_matches: late-board rule
--                      and draw-close rule applied)
--   Nothing else. No "expected" figure, no ratio, no draws-since figure, no score.
--
-- WHO GETS WHAT
--   Pro only (public.is_pro()). Anyone else, or an entry that is not three
--   digits: {"allowed": false}, nothing read.
--   Window: p_days = 30 or 90 (ending today, Eastern); anything else = the full
--   record from member_history_from() (2026-04-09 for Pro).
--   EXECUTE: authenticated only.

CREATE FUNCTION public.member_pattern(p_digits text, p_days integer DEFAULT NULL) RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  v_to   date := (now() AT TIME ZONE 'America/New_York')::date;
  v_from date;
  d      text[];
  v_set  text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_pro() OR p_digits IS NULL OR p_digits !~ '^[0-9]{3}$' THEN
    RETURN json_build_object('allowed', false);
  END IF;
  v_from := CASE WHEN p_days IN (30, 90) THEN GREATEST(v_to - p_days + 1, public.member_history_from())
                 ELSE public.member_history_from() END;
  SELECT array_agg(x ORDER BY x) INTO d FROM unnest(string_to_array(p_digits, NULL)) AS x;
  v_set := '{' || array_to_string(d, ',') || '}';

  RETURN (
    WITH h AS (
      SELECT x.date_et, x.jurisdiction, x.session, x.result_digits, x.comboset_sorted
      FROM public.histories x
      WHERE x.jurisdiction IS NOT NULL AND x.date_et BETWEEN v_from AND v_to
    ), mine AS (SELECT * FROM h WHERE h.comboset_sorted = v_set),
    bm AS (
      SELECT DISTINCT mm.slate_date, mm.scope, mm.posted_order, mm.jurisdiction, mm.session, mm.result_digits, mm.match_type
      FROM generate_series(v_from::timestamp, v_to::timestamp, interval '365 days') g
      CROSS JOIN LATERAL public.member_matches(g::date, LEAST(g::date + 364, v_to)) mm
      WHERE array_to_string(ARRAY(SELECT c FROM unnest(string_to_array(mm.posted_order, NULL)) c ORDER BY c), '') = array_to_string(d, '')
    )
    SELECT json_build_object(
      'allowed', true, 'from', v_from, 'to', v_to,
      'draws', (SELECT count(*) FROM h),
      'drawn', (SELECT count(*) FROM mine),
      'orders', COALESCE((SELECT json_agg(json_build_object('digits', o.result_digits, 'n', o.n) ORDER BY o.n DESC, o.result_digits)
                          FROM (SELECT result_digits, count(*) AS n FROM mine GROUP BY 1) o), '[]'::json),
      'streams', COALESCE((SELECT json_agg(json_build_object('stream', s.jurisdiction, 'n', s.n, 'last', s.last) ORDER BY s.n DESC, s.jurisdiction)
                           FROM (SELECT jurisdiction, count(*) AS n, max(date_et) AS last FROM mine GROUP BY 1) s), '[]'::json),
      'appearances', COALESCE((SELECT json_agg(json_build_object('date', a.date_et, 'stream', a.jurisdiction, 'session', a.session, 'digits', a.result_digits)
                                               ORDER BY a.date_et DESC, a.session DESC, a.jurisdiction)
                               FROM (SELECT * FROM mine ORDER BY date_et DESC, session DESC, jurisdiction LIMIT 40) a), '[]'::json),
      'board_matches', COALESCE((SELECT json_agg(json_build_object('date', b.slate_date, 'scope', b.scope, 'posted', b.posted_order, 'stream', b.jurisdiction,
                                                                   'session', b.session, 'digits', b.result_digits, 'type', b.match_type)
                                                 ORDER BY b.slate_date DESC, b.scope, b.jurisdiction, b.session)
                                 FROM bm b), '[]'::json))
  );
END;
$$;
REVOKE ALL ON FUNCTION public.member_pattern(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_pattern(text, integer) TO authenticated, service_role;

-- ROLLBACK
--   DROP FUNCTION public.member_pattern(text, integer);
