-- ONTIME-1 step 2 (Ledger 12/17 3:55 PM and 4:35 PM, on the operator's words). DRAFT: not applied; the operator applies it.
-- Needs 2026_12_16_late_boards_counted.sql and 2026_12_17_ops15b_console_today.sql (both applied).
--
-- THE DEFINITION (operator, 2026-12-17): a board is on time for a draw when it was visible in the app, to the members entitled
--   to it, before that draw closed. Facebook posting or hand-off time never counts.
--   How the rule meets it: Pro sees a board the moment it is stored, with no flag and no clock gate, so the stored time is the
--   first-visible time. Free's All-Day gate is 8:45 AM Eastern, before the earliest cutoff on file (9:48 AM), so it never makes
--   a board late. Free sees Midday and Evening after their draws by design; for those two "entitled before the draw" means Pro.
--   No past board changes under it, so there is no dividing line at 12/17: one rule covers the whole record.
--
-- 1. The definition is written on the two functions that decide. Their bodies do not change.
-- 2. member_board_times: after_results goes (the older test: a result stored before the board). One test is left.
--    The app from before this file still works: it reads after_draw, which stays.
-- 3. console_today: the "late" mark asks the one rule, and late_draws names the draws that had already closed (stream|session).
-- Reads only. Nothing is graded again, no board is rebuilt, no stored row changes.

COMMENT ON FUNCTION public.board_before_draw(timestamptz, date, text, text) IS 'On time for a draw = the board was visible in the app, to the members entitled to it, before that draw closed (its bet cutoff). Judged draw by draw. Facebook posting or hand-off time never counts. Pro sees a board the moment it is stored; Free sees All-Day from 8:45 AM Eastern, before the earliest cutoff, and Midday and Evening after their draws by design. (Operator, 2026-12-17; ONTIME-1)';
COMMENT ON FUNCTION public.board_after_draw(date, date) IS 'On time for a draw = the board was visible in the app, to the members entitled to it, before that draw closed (its bet cutoff). Judged draw by draw. Facebook posting or hand-off time never counts. Pro sees a board the moment it is stored; Free sees All-Day from 8:45 AM Eastern, before the earliest cutoff, and Midday and Evening after their draws by design. (Operator, 2026-12-17; ONTIME-1) Lists the boards that were late for at least one draw they cover.';

DROP FUNCTION public.member_board_times();
CREATE FUNCTION public.member_board_times()
RETURNS TABLE (slate_date date, scope text, board_set_at timestamptz,
               after_draw boolean, late_draws text[], no_marks boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  WITH picks AS (
    SELECT a.slate_date, a.scope, a.rank, a.posted_order, min(a.created_at) AS first_row_at
    FROM public.adaptive_tracking a
    WHERE auth.uid() IS NOT NULL AND a.posted_order IS NOT NULL AND a.scope IN ('allday', 'midday', 'evening')
      AND a.slate_date >= public.member_history_from() AND a.slate_date <= (now() AT TIME ZONE 'America/New_York')::date
    GROUP BY a.slate_date, a.scope, a.rank, a.posted_order
  ), whole AS (
    SELECT p.slate_date, p.scope, min(p.first_row_at) AS board_set_at FROM picks p GROUP BY p.slate_date, p.scope
    HAVING count(*) = 6 AND count(DISTINCT p.rank) = 6 AND min(p.rank) = 1 AND max(p.rank) = 6
  )
  SELECT w.slate_date, w.scope, w.board_set_at,
         COALESCE(l.after_draw, false), COALESCE(l.late_draws, '{}'), COALESCE(l.no_marks, false)
  FROM whole w
  LEFT JOIN public.board_after_draw(public.member_history_from(), (now() AT TIME ZONE 'America/New_York')::date) l
    ON l.slate_date = w.slate_date AND l.scope = w.scope
  WHERE w.board_set_at > ((w.slate_date + TIME '08:31') AT TIME ZONE 'America/New_York');
$$;
REVOKE ALL ON FUNCTION public.member_board_times() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_board_times() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.console_today(p_operator uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE
  v_today date := (now() AT TIME ZONE 'America/New_York')::date;
  v_sunday boolean := extract(isodow FROM (now() AT TIME ZONE 'America/New_York')::date) = 7;
  v_links jsonb; v_roster jsonb;
BEGIN
  PERFORM public.console_require_operator(p_operator);

  IF to_regclass('public.sign_in_link_hours') IS NOT NULL THEN
    EXECUTE $q$SELECT jsonb_build_object('today', coalesce(sum(h.n), 0), 'cap', 300) FROM public.sign_in_link_hours h
               WHERE (h.hour AT TIME ZONE 'America/New_York')::date = $1$q$ INTO v_links USING v_today;
  END IF;
  IF to_regclass('public.pro_subscribers') IS NOT NULL AND to_regclass('public.pro_claims') IS NOT NULL THEN
    -- the same count the ROSTER tab shows: on the roster and signed in at least once, or already Pro through the roster
    EXECUTE $q$SELECT jsonb_build_object('on_roster', count(*), 'signed_in', count(*) FILTER (WHERE r.came)) FROM (
                 SELECT EXISTS (SELECT 1 FROM auth.users u WHERE lower(trim(u.email)) = lower(trim(s.email)) AND u.last_sign_in_at IS NOT NULL) AS came
                   FROM public.pro_subscribers s WHERE s.status = 'active') r$q$ INTO v_roster;
  END IF;

  RETURN (
    WITH sess AS (SELECT s FROM (VALUES ('midday'), ('evening')) v(s)),
    -- draws expected today: every cutoff on file in that part of the day, less Sunday-dark draws on a Sunday
    want AS (
      SELECT CASE WHEN c.cutoff_et < TIME '16:00' THEN 'midday' ELSE 'evening' END AS session, c.stream, count(*)::int AS draws
        FROM public.draw_cutoffs c WHERE NOT (v_sunday AND c.no_sunday) GROUP BY 1, 2
    ),
    got AS (
      SELECT h.session, h.jurisdiction AS stream, count(*)::int AS n, max(h.created_at) AS last_at
        FROM public.histories h WHERE h.date_et = v_today AND h.jurisdiction IS NOT NULL AND h.session IN ('midday', 'evening')
       GROUP BY 1, 2
    ),
    imp AS (
      SELECT sess.s AS session,
        (SELECT coalesce(sum(g.n), 0) FROM got g WHERE g.session = sess.s) AS rows,
        (SELECT count(*) FROM got g WHERE g.session = sess.s) AS states,
        (SELECT count(*) FROM want w WHERE w.session = sess.s) AS expected,
        (SELECT coalesce(jsonb_agg(w.stream ORDER BY w.stream), '[]'::jsonb) FROM want w
          WHERE w.session = sess.s AND NOT EXISTS (SELECT 1 FROM got g WHERE g.session = sess.s AND g.stream = w.stream)) AS missing,
        (SELECT coalesce(jsonb_agg(jsonb_build_object('stream', g.stream, 'n', g.n, 'draws', w.draws) ORDER BY g.stream), '[]'::jsonb)
           FROM got g JOIN want w ON w.session = g.session AND w.stream = g.stream WHERE g.session = sess.s AND g.n <> w.draws) AS odd,
        (SELECT max(g.last_at) FROM got g WHERE g.session = sess.s) AS last_at
      FROM sess
    ),
    -- a board is set when all six ranks are written; its time is the first row's
    picks AS (
      SELECT a.scope, a.rank, min(a.created_at) AS at FROM public.adaptive_tracking a
       WHERE a.slate_date = v_today AND a.posted_order IS NOT NULL AND a.scope IN ('allday', 'midday', 'evening') GROUP BY 1, 2
    ),
    board AS (
      SELECT sc.scope, (SELECT min(p.at) FROM picks p WHERE p.scope = sc.scope HAVING count(DISTINCT p.rank) = 6) AS set_at
        FROM (VALUES ('allday'), ('midday'), ('evening')) sc(scope)
    ),
    runs AS (SELECT r.run_at, r.error_count FROM public.hit_detection_runs r WHERE r.date = v_today)
    SELECT jsonb_build_object(
      'today', v_today, 'read_at', now(), 'sunday', v_sunday,
      'boards', (SELECT jsonb_agg(jsonb_build_object('scope', b.scope, 'set_at', b.set_at,
                   -- ONTIME-1: the one rule. Late = set after the bet cutoff of at least one draw it covers; late_draws names those draws.
                   'late', l.scope IS NOT NULL, 'after_draw', COALESCE(l.after_draw, false), 'late_draws', COALESCE(to_jsonb(l.late_draws), '[]'::jsonb))
                   ORDER BY array_position(ARRAY['allday', 'midday', 'evening'], b.scope)) FROM board b LEFT JOIN public.board_after_draw(v_today, v_today) l ON l.scope = b.scope),
      'imports', (SELECT jsonb_agg(jsonb_build_object('session', i.session, 'rows', i.rows, 'states', i.states, 'expected', i.expected,
                    'missing', i.missing, 'odd', i.odd, 'last_at', i.last_at,
                    -- grading of this part of the day: the newest run for today, and whether it came after the last result row
                    'graded_at', (SELECT max(r.run_at) FROM runs r),
                    'graded', i.last_at IS NOT NULL AND EXISTS (SELECT 1 FROM runs r WHERE r.run_at >= i.last_at AND r.error_count = 0),
                    'grade_errors', EXISTS (SELECT 1 FROM runs r WHERE r.error_count > 0 AND (i.last_at IS NULL OR r.run_at >= i.last_at)))
                    ORDER BY i.session DESC) FROM imp i),   -- midday, then evening
      'links', v_links,
      'claims', (SELECT count(*) FROM public.pro_claims c WHERE c.status = 'pending' AND NOT public.is_internal_account(c.user_id)),
      'roster', v_roster,
      'faults', coalesce((SELECT jsonb_agg(x ORDER BY x->>'at' DESC) FROM (
                  SELECT jsonb_build_object('at', r.run_at, 'what', 'grading', 'date', r.date, 'errors', r.error_count,
                                            'first', left(coalesce(r.errors[1], ''), 140)) AS x
                    FROM public.hit_detection_runs r WHERE r.error_count > 0 ORDER BY r.run_at DESC LIMIT 5) f), '[]'::jsonb)
    ));
END $f$;
REVOKE ALL ON FUNCTION public.console_today(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.console_today(uuid) TO service_role;

-- ROLLBACK: run member_board_times (DROP first) from 2026_12_16_late_boards_after_draw.sql and console_today from
--   2026_12_17_ops15b_console_today.sql; COMMENT ON FUNCTION ... IS NULL for the two comments.
