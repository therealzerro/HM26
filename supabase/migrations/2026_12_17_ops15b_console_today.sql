-- OPS-15 B (Ledger 12/16 9:53 AM, Part 3 B): CONSOLE TODAY, read-only. DRAFT: not applied; the operator applies it.
--
-- One read for the console's TODAY screen: the boards set today with their times, each part of the day's results
-- (rows per state, states with no result yet), grading, sign-in links against 300, claims waiting, roster signed in,
-- and the last five grading faults. The console words each line "done", "not yet" or "check" from these facts.
-- The site and app publishes (time and commit) and failed publish runs are read by console-pro from GitHub,
-- after this function has passed the operator check.
--
-- Reads only. Writes nothing, not even operator_log. Service role only, through console-pro.
-- Parts from migrations that may not be applied yet (sign-in link counts, the roster) are read only when their
-- table is there; otherwise that part is null and the console says "not counted yet".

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
                   -- a result of that part of the day was already in when the board was set
                   'late', b.set_at IS NOT NULL AND EXISTS (SELECT 1 FROM public.histories h WHERE h.date_et = v_today AND h.jurisdiction IS NOT NULL
                             AND (b.scope = 'allday' OR h.session = b.scope) AND h.created_at < b.set_at))
                   ORDER BY array_position(ARRAY['allday', 'midday', 'evening'], b.scope)) FROM board b),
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

-- ROLLBACK: DROP FUNCTION public.console_today(uuid);
