-- MKT-108 M5 restore, function C — Pattern Explorer, the Frequency tab (Pro).
-- STATUS: written 2026-12-15; applied on Ledger's delegated approval of 12:33 PM ET ("D then C").
--
-- ADDITIVE ONLY: one new function. No table, view, policy or grant changes.
--
-- WHY: the app's Frequency tab downloads up to 60,000 result rows into the phone and counts
-- there. A member page reads no table, so the server counts and sends the counts.
--
-- WHAT IT RETURNS for one window and one part of the day:
--   from / to     the window actually used
--   session       'midday', 'evening' or null (both)
--   draws         how many draws are on record in it (every stream)
--   sets          for each three-digit set that was drawn: k (digits, sorted), n (times drawn,
--                 any order), last (date of the newest), gap (draws on record after that newest)
--   any           the same four figures for each pair of digits drawn together in any positions
--   front / split / back   the same for the ordered pair in positions 1+2, 1+3, 2+3
--   A set or pair that was never drawn in the window is simply absent; the page shows it as 0.
-- Counts and dates only. The "expected" figure and the ratio on the page are arithmetic the page
-- does from `draws` (draws × the fixed chance of that shape); the server sends no such figure,
-- no score and no judgement.
--
-- WHO GETS WHAT (enforced here, not in the page):
--   Pro only (public.is_pro()). Signed out, or Free: {"allowed": false}, nothing read.
--   Window: p_days = 30 or 90 (ending today, Eastern); anything else = the full member record
--   from member_history_from() (2026-04-09 for Pro). Same rule as member_pattern.
--   p_session: 'midday' or 'evening'; anything else = both.
--   Reads ONLY public.histories (draw results). No board, no engine table, no setting: the
--   Free / Pro board rules and the late-board rule do not come into it.
--   EXECUTE: authenticated only.

CREATE FUNCTION public.member_pattern_frequency(p_days integer DEFAULT NULL, p_session text DEFAULT NULL) RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  v_to   date := (now() AT TIME ZONE 'America/New_York')::date;
  v_from date;
  v_sess text := CASE WHEN p_session IN ('midday', 'evening') THEN p_session END;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_pro() THEN
    RETURN json_build_object('allowed', false);
  END IF;
  v_from := CASE WHEN p_days IN (30, 90) THEN GREATEST(v_to - p_days + 1, public.member_history_from())
                 ELSE public.member_history_from() END;

  RETURN (
    WITH h AS (
      SELECT x.date_et, (x.session = 'evening')::int AS so, x.result_digits AS rd, x.comboset_sorted
      FROM public.histories x
      WHERE x.jurisdiction IS NOT NULL AND x.date_et BETWEEN v_from AND v_to
        AND x.result_digits ~ '^[0-9]{3}$' AND (v_sess IS NULL OR x.session = v_sess)
    ), blk AS (   -- one row per (day, part of day): how many draws are on record after it
      SELECT b.date_et, b.so,
             COALESCE(sum(b.c) OVER (ORDER BY b.date_et DESC, b.so DESC ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0) AS after
      FROM (SELECT date_et, so, count(*) AS c FROM h GROUP BY 1, 2) b
    ), ev AS (    -- one row per (draw, kind of pattern, pattern)
      SELECT 'sets' AS kind, translate(h.comboset_sorted, '{},', '') AS k, h.date_et, h.so FROM h
      UNION ALL SELECT 'front', substr(h.rd, 1, 2), h.date_et, h.so FROM h
      UNION ALL SELECT 'split', substr(h.rd, 1, 1) || substr(h.rd, 3, 1), h.date_et, h.so FROM h
      UNION ALL SELECT 'back',  substr(h.rd, 2, 2), h.date_et, h.so FROM h
      UNION ALL SELECT 'any', p.k, h.date_et, h.so
                FROM h CROSS JOIN LATERAL (
                  SELECT DISTINCT LEAST(v.a, v.b) || GREATEST(v.a, v.b) AS k
                  FROM (VALUES (substr(h.rd, 1, 1), substr(h.rd, 2, 1)), (substr(h.rd, 1, 1), substr(h.rd, 3, 1)), (substr(h.rd, 2, 1), substr(h.rd, 3, 1))) AS v(a, b)
                ) p
    ), agg AS (
      SELECT e.kind, e.k, count(*) AS n, max(e.date_et) AS last, max((e.date_et - DATE '2000-01-01') * 2 + e.so) AS lk
      FROM ev e GROUP BY 1, 2
    ), rows AS (
      SELECT a.kind, json_agg(json_build_object('k', a.k, 'n', a.n, 'last', a.last, 'gap', b.after) ORDER BY a.k) AS j
      FROM agg a JOIN blk b ON (b.date_et - DATE '2000-01-01') * 2 + b.so = a.lk
      GROUP BY a.kind
    )
    SELECT json_build_object(
      'allowed', true, 'from', v_from, 'to', v_to, 'session', v_sess,
      'draws', (SELECT count(*) FROM h),
      'sets',  COALESCE((SELECT j FROM rows WHERE kind = 'sets'),  '[]'::json),
      'any',   COALESCE((SELECT j FROM rows WHERE kind = 'any'),   '[]'::json),
      'front', COALESCE((SELECT j FROM rows WHERE kind = 'front'), '[]'::json),
      'split', COALESCE((SELECT j FROM rows WHERE kind = 'split'), '[]'::json),
      'back',  COALESCE((SELECT j FROM rows WHERE kind = 'back'),  '[]'::json))
  );
END;
$$;
REVOKE ALL ON FUNCTION public.member_pattern_frequency(integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_pattern_frequency(integer, text) TO authenticated, service_role;

-- ROLLBACK
--   DROP FUNCTION public.member_pattern_frequency(integer, text);
