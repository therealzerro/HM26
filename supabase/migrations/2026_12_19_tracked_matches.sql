-- MYNUM-MATCH-1 (Ledger 12/19 9:45 AM): each tracked number shows both of its counts, Straight and Box, and the list of its matches, since the member began tracking it.
--   straight = the same digits in the same order. box = the same digits in any other order. One drawn number is one or the other, never both. 112 and 211 are a box.
-- Read only: the counts come from the stored draws each time, so a number tracked before today has them at once (nothing to back-fill). One draw is one row, newest 60 rows sent.
-- `draws` (the last 7 days) stays as it was: Home's alert and older copies of the app read it. No table changes; the engine is not touched.
CREATE OR REPLACE FUNCTION public.member_tracked_list() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  WITH t AS MATERIALIZED (SELECT o.*, (SELECT string_agg(c, '' ORDER BY c) FROM regexp_split_to_table(o.digits, '') c) AS mine FROM public.member_tracked_on(auth.uid()) o),
  h AS MATERIALIZED (   -- one pass over the draws since the first number was tracked
    SELECT x.date_et, x.jurisdiction, x.session, x.result_digits, (SELECT string_agg(c, '' ORDER BY c) FROM regexp_split_to_table(x.result_digits, '') c) AS ds
    FROM public.histories x WHERE auth.uid() IS NOT NULL AND x.jurisdiction IS NOT NULL AND x.session IN ('midday', 'evening')
      AND x.date_et >= (SELECT (min(t.created_at) AT TIME ZONE 'America/New_York')::date FROM t WHERE t.active) AND x.result_digits ~ '^[0-9]{3}$'),
  m AS (
    SELECT t.id, h.date_et, h.jurisdiction, h.session, h.result_digits, h.result_digits = t.digits AS same,
           row_number() OVER (PARTITION BY t.id ORDER BY h.date_et DESC, h.session, h.jurisdiction, h.result_digits) AS n
    FROM t JOIN h ON h.ds = t.mine AND (t.states IS NULL OR h.jurisdiction = ANY (t.states))
    WHERE t.active AND public.play_close_at(h.date_et, h.jurisdiction, h.session) > t.created_at),
  s AS (
    SELECT m.id, count(*) FILTER (WHERE m.same) AS straight, count(*) FILTER (WHERE NOT m.same) AS box,
           jsonb_agg(jsonb_build_object('date', m.date_et, 'stream', m.jurisdiction, 'session', m.session, 'digits', m.result_digits) ORDER BY m.n) FILTER (WHERE m.n <= 60) AS matches,
           jsonb_agg(jsonb_build_object('date', m.date_et, 'stream', m.jurisdiction, 'session', m.session, 'digits', m.result_digits) ORDER BY m.n)
             FILTER (WHERE m.date_et > (now() AT TIME ZONE 'America/New_York')::date - 7) AS draws
    FROM m GROUP BY m.id)
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'digits', t.digits, 'mode', t.mode, 'picked', t.picked, 'since', t.created_at, 'active', t.active,
    'jurisdiction', CASE WHEN cardinality(t.states) = 1 THEN t.states[1] END,
    'straight', coalesce(s.straight, 0), 'box', coalesce(s.box, 0), 'matches', coalesce(s.matches, '[]'::jsonb), 'draws', coalesce(s.draws, '[]'::jsonb))
    ORDER BY t.created_at DESC, t.id), '[]'::jsonb) FROM t LEFT JOIN s ON s.id = t.id;
$f$;
NOTIFY pgrst, 'reload schema';
-- ROLLBACK: run member_tracked_list() again as it stands in 2026_12_19_member_states.sql.
